<script>
	import { auth, BookingDetails, VacancyForm, apiError, ErrorMessage } from '#lib';
	import { duplicateBookingPath, rescheduleBookingPath } from '#lib/bookingWizard.js';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import { DateUtils } from '#lib/dateUtils.js';
	import { usePlanData } from './planData.svelte.js';
	import { m } from '#lib/paraglide/messages.js';
	import { alert, success, eventBooked, eventFree, eventPending, input, sidePanel } from '#lib/ui.js';
	import { bottomSheet } from '#lib/bottomSheet.js';

	// Lazy-load the calendar (and its heavy `@event-calendar/core` dependency) so it
	// splits into its own chunk instead of the shared bundle. Import the component's
	// own module directly — not the `#lib` barrel — or the bundler can't split it out.
	let Calendar = $state(null);
	onMount(async () => {
		Calendar = (await import('#lib/components/Calendar.svelte')).default;
	});

	// Vacancy/location/employee data + mutations owned by the svelte-query hook.
	// The range is read live from the URL inside the thunk so week navigation refetches.
	// The selectedEmployeeId is passed as a second thunk to control the appointments overlay.
	// Default to the logged-in employee; reconciled against the loaded roster below.
	let selectedEmployeeId = $state(auth.userId || '');

	const bookingId = $derived(page.params.bookingId);
	const from = $derived(page.url.searchParams.get('from'));
	const to = $derived(page.url.searchParams.get('to'));

	const plan = usePlanData(
		() => ({ from, to }),
		() => selectedEmployeeId,
	);

	// Once the employee roster loads, keep the <select> and selectedEmployeeId in
	// sync: if the current value isn't an option (e.g. auth.userId isn't in the
	// roster), fall back to the first employee so the bound value always matches a
	// rendered <option> — mirrors the locations[0] default used for the vacancy form.
	$effect(() => {
		const employees = plan.employees;
		if (employees.length > 0 && !employees.some((e) => e.id === selectedEmployeeId)) {
			selectedEmployeeId = employees[0].id;
		}
	});

	// Form state
	let showForm = $state(false);
	let formMode = $state('create');
	let selectedVacancyId = $state(null);
	let formData = $state({
		date: '',
		startTime: '',
		endTime: '',
		employeeId: '',
		locationId: '',
	});
	let formLoading = $state(false);
	let formError = $state(null);

	// Live preview event shown on calendar while create-form is open
	const previewEvent = $derived.by(() => {
		if (!showForm || formMode !== 'create' || !formData.date || !formData.startTime || !formData.endTime) return null;
		return {
			id: 'preview',
			start: formData.date + 'T' + formData.startTime,
			end: formData.date + 'T' + formData.endTime,
			title: m.newVacancy(),
			startEditable: true,
			durationEditable: true,
			classNames: eventPending,
		};
	});

	// Transform API vacancies to event calendar format, reactively derived from loaded data
	const calendarEvents = $derived.by(() => {
		const vacancyEvents = plan.vacancies.map((vacancy) => ({
			id: vacancy.id,
			start: DateUtils.utcToLocalIso(vacancy.startTime),
			end: DateUtils.utcToLocalIso(vacancy.endTime),
			title: vacancy.bookingId
				? m.booked()
				: [
						plan.employees.find((e) => e.id === vacancy.employeeId)?.name,
						plan.locations.find((l) => l.id === vacancy.locationId)?.name,
					]
						.filter(Boolean)
						.join(' @ ') || m.available(),
			startEditable: false,
			durationEditable: false,
			classNames: vacancy.bookingId ? eventBooked : eventFree,
			extendedProps: {
				eventType: 'vacancy',
				employeeId: vacancy.employeeId,
				locationId: vacancy.locationId,
				bookingId: vacancy.bookingId,
			},
		}));
		const events = [...vacancyEvents, ...plan.appointmentEvents];
		return previewEvent ? [...events, previewEvent] : events;
	});

	// In-page navigation between /admin/plan and /admin/plan/{bookingId}: same
	// component instance, so keep the scroll position and the focused event
	// (`reset: false`; SvelteKit 3 ignores the old noScroll/keepFocus options).
	function navigate(id, search, { replace = false } = {}) {
		goto(resolve(`/admin/plan${id ? `/${id}` : ''}${search}`), { replace, reset: false });
	}

	// A bare /admin/plan carries no range: the Plan nav link href drops ?from=&to=
	// when clicked on the page, and the queries are gated on both params. The
	// Calendar instance survives the same-route navigation, so datesSet never
	// re-fires to restore them and the calendar would stay blank. Replace the URL
	// with the current week — the same range a fresh load settles on.
	$effect(() => {
		if (from && to) return;
		const week = DateUtils.weekRange(DateUtils.nowUtcIso());
		navigate(bookingId, `?from=${week.from}&to=${week.to}`, { replace: true });
	});

	// The event the open panel is about: ringed on the calendar and, below `lg`
	// where the panel is a bottom sheet, kept in view above it (bottomSheet).
	// Appointment event ids are `appt-{bookingId}` (planData.appointmentEvents).
	let calendarRef = $state(null);
	const appointmentId = $derived(appointment?.id);
	const selectedEventId = $derived(
		appointmentId != null
			? `appt-${appointmentId}`
			: showForm
				? formMode === 'view'
					? selectedVacancyId
					: 'preview'
				: null,
	);
	const sheet = $derived({ key: selectedEventId, target: () => calendarRef?.selectedEventElement() });

	// Week navigation: update URL params so the queries refetch for the new range.
	// The appointment panel stays open while its booking is still in view (or
	// still resolving, on a cold deep link); otherwise the route drops back to
	// /admin/plan.
	function handleDatesChange(info) {
		const range = { from: info.start.toISOString(), to: info.end.toISOString() };
		if (range.from === from && range.to === to) return;
		const keep = !booking || DateUtils.isInRange(booking.startTime, range.from, range.to);
		navigate(keep && bookingId, `?from=${range.from}&to=${range.to}`, { replace: true });
	}

	const LOCATION_KEY = 'vacancy-location';

	// Most recently used location if it still exists, else the first one.
	function defaultLocationId() {
		let stored = null;
		try {
			stored = localStorage.getItem(LOCATION_KEY);
		} catch {
			// localStorage unavailable — fall back to the first location
		}
		const known = plan.locations.find((l) => String(l.id) === stored);
		return String((known ?? plan.locations[0])?.id ?? '');
	}

	function handleDateClick(info) {
		const startDate = new Date(info.date);
		const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);

		formMode = 'create';
		selectedVacancyId = null;
		formData = {
			date: DateUtils.toLocalDate(startDate),
			startTime: DateUtils.toLocalTime(startDate),
			endTime: DateUtils.toLocalTime(endDate),
			employeeId: auth.userId || '',
			locationId: defaultLocationId(),
		};
		formError = null;
		appointmentMessage = null;
		leaveAppointment();
		showForm = true;
	}

	// Appointment details panel, driven by the route: /admin/plan/{bookingId}
	// opens it. `booking` is the MyBooking (from the cached overlay, or fetched for
	// a cold deep link); `details` (notes, contact) are fetched fresh each time.
	let booking = $state(null);
	let details = $state(null);
	let appointmentLoading = $state(false);
	let appointmentError = $state(null);
	let appointmentMessage = $state(null);
	let appointmentRequest = 0; // ignores a slow response once another appointment was opened

	const appointment = $derived.by(() => {
		if (!booking) return null;
		const start = new Date(booking.startTime);
		const end = new Date(booking.endTime);
		const employee = plan.employees.find((e) => e.id === booking.employeeId);
		return {
			id: booking.id,
			serviceId: booking.serviceId,
			employeeId: booking.employeeId,
			locationId: booking.locationId,
			customerId: booking.customerId,
			locationName: plan.locations.find((l) => l.id === booking.locationId)?.name ?? '',
			employeeName: employee?.name || employee?.email || '',
			date: DateUtils.toLocalDate(start),
			startTime: DateUtils.toLocalTime(start),
			endTime: DateUtils.toLocalTime(end),
			serviceName: plan.serviceName(booking.serviceId),
			duration: DateUtils.formatMinutes(Math.round((end - start) / 60000)),
			customerName: details?.customer?.name || plan.customerName(booking.customerId),
			customerPhone: details?.customer?.phone ?? '',
			notes: details?.notes ?? '',
		};
	});

	// Show the deep-linked booking's day; else the week in the URL (today if none).
	const calendarDate = $derived(booking?.startTime ?? from);

	$effect(() => {
		const id = bookingId;
		untrack(() => openAppointment(id));
	});

	// Opens the panel for `id`, or just clears it when the route has no id (which
	// keeps a "Booking cancelled." status).
	async function openAppointment(id) {
		const request = ++appointmentRequest;
		booking = null;
		details = null;
		appointmentError = null;
		appointmentLoading = false;
		if (!id) return;
		showForm = false;
		appointmentMessage = null;
		appointmentLoading = true;
		try {
			const b = await plan.findBooking(id);
			if (request !== appointmentRequest) return;
			booking = b;
			// Show the booking on the calendar: its employee's overlay, its week.
			selectedEmployeeId = b.employeeId;
			if (!DateUtils.isInRange(b.startTime, from, to)) {
				const week = DateUtils.weekRange(b.startTime);
				navigate(id, `?from=${week.from}&to=${week.to}`, { replace: true });
			}
			const fetched = await plan.getBookingDetails(b.id, b.customerId);
			if (request !== appointmentRequest) return;
			if (fetched.customerError) appointmentError = apiError(fetched.customerError);
			details = fetched;
		} catch (err) {
			if (request === appointmentRequest) appointmentError = apiError(err);
		} finally {
			if (request === appointmentRequest) appointmentLoading = false;
		}
	}

	// Close button, Escape, cancelling, or opening a vacancy panel: back to /admin/plan.
	function leaveAppointment() {
		if (bookingId) navigate(null, page.url.search);
	}

	function handleDuplicateAppointment() {
		goto(resolve(duplicateBookingPath(appointment)));
	}

	function handleRescheduleAppointment() {
		goto(resolve(rescheduleBookingPath(appointment)));
	}

	async function handleCancelAppointment() {
		if (!appointment || appointmentLoading) return;
		// Calendar clicks stay live while the DELETE runs; if another panel was
		// opened (or this one closed) meanwhile, leave that panel alone.
		const request = appointmentRequest;
		appointmentError = null;
		appointmentLoading = true;
		try {
			await plan.cancelBooking(appointment.id);
			if (request !== appointmentRequest) return;
			leaveAppointment();
			appointmentMessage = m.bookingCancelled();
		} catch (err) {
			if (request === appointmentRequest) appointmentError = apiError(err);
		} finally {
			if (request === appointmentRequest) appointmentLoading = false;
		}
	}

	async function handleEventClick(info) {
		if (info.event.id === 'preview') return;
		if (info.event.extendedProps?.eventType === 'appointment') {
			navigate(info.event.extendedProps.bookingId, page.url.search);
			return;
		}

		appointmentMessage = null;
		leaveAppointment();
		formMode = 'view';
		selectedVacancyId = info.event.id;
		formError = null;
		formLoading = true;
		showForm = true;

		try {
			const vacancy = await plan.getVacancy(info.event.id);
			const startDate = new Date(vacancy.startTime);
			const endDate = new Date(vacancy.endTime);

			formData = {
				date: DateUtils.toLocalDate(startDate),
				startTime: DateUtils.toLocalTime(startDate),
				endTime: DateUtils.toLocalTime(endDate),
				employeeId: vacancy.employeeId?.toString() || '',
				locationId: vacancy.locationId?.toString() || '',
			};
		} catch (err) {
			formError = apiError(err);
		} finally {
			formLoading = false;
		}
	}

	async function handleFormSubmit() {
		formError = null;
		formLoading = true;

		try {
			await plan.addVacancy({
				employeeId: formData.employeeId || null,
				locationId: Number(formData.locationId),
				startTime: new Date(formData.date + 'T' + formData.startTime).toISOString(),
				endTime: new Date(formData.date + 'T' + formData.endTime).toISOString(),
			});
			try {
				localStorage.setItem(LOCATION_KEY, String(formData.locationId));
			} catch {
				// localStorage unavailable — preference just isn't remembered
			}
			showForm = false;
		} catch (err) {
			formError = apiError(err);
		} finally {
			formLoading = false;
		}
	}

	function handleFormCancel() {
		showForm = false;
		formError = null;
	}

	function handleEventResize(info) {
		if (info.event.id === 'preview') {
			formData.endTime = DateUtils.toLocalTime(info.event.end);
		}
	}

	function handleEventDrop(info) {
		if (info.event.id === 'preview') {
			formData.date = DateUtils.toLocalDate(info.event.start);
			formData.startTime = DateUtils.toLocalTime(info.event.start);
			formData.endTime = DateUtils.toLocalTime(info.event.end);
		}
	}

	async function handleDelete() {
		if (!selectedVacancyId) return;

		formError = null;
		formLoading = true;

		try {
			await plan.deleteVacancy(selectedVacancyId);
			showForm = false;
		} catch (err) {
			formError = apiError(err);
		} finally {
			formLoading = false;
		}
	}
</script>

<div class="container mx-auto max-w-7xl">
	{#if plan.error}
		<div role="alert" class="{alert} mb-4">
			<ErrorMessage error={apiError(plan.error, m.errorLoadVacancies())} />
		</div>
	{/if}
	{#if appointmentError && !appointment}
		<!-- A deep-linked booking that couldn't be found: there is no panel to show it in. -->
		<div role="alert" class="{alert} mb-4"><ErrorMessage error={appointmentError} /></div>
	{/if}
	{#if appointmentMessage}
		<div role="status" aria-live="polite" class="{success} mb-4">{appointmentMessage}</div>
	{/if}

	<div class="flex flex-col gap-6 lg:flex-row">
		<div class="flex-1 min-w-0 relative" aria-busy={plan.isLoading}>
			<!-- Employee selector: from `sm` up it overlays the top-right of the calendar's toolbar
			     row, vertically centred against the < > today buttons, and the toolbar reserves right
			     padding (sm:pr-48) so its centred title can't slide under it. On phones it sits above
			     the calendar, full width. -->
			<div
				class="mb-4 flex items-center sm:absolute sm:top-0 sm:right-0 sm:z-10 sm:mb-0 sm:min-h-[2.375rem] sm:max-w-[11rem]"
			>
				<label for="plan-employee-select" class="sr-only">{m.selectEmployeeToView()}</label>
				<select id="plan-employee-select" bind:value={selectedEmployeeId} class="{input} truncate pr-8">
					{#each plan.employees as e (e.id)}
						<option value={e.id}>{e.name}</option>
					{/each}
				</select>
			</div>
			<div class="sm:[&_.ec-toolbar]:pr-48">
				{#if Calendar}
					<Calendar
						bind:this={calendarRef}
						date={calendarDate}
						selectedId={selectedEventId}
						events={calendarEvents}
						onDatesChange={handleDatesChange}
						onDateClick={handleDateClick}
						onEventClick={handleEventClick}
						onEventResize={handleEventResize}
						onEventDrop={handleEventDrop}
					/>
				{:else}
					<p role="status" class="p-4 text-sm text-gray-500">{m.loading()}</p>
				{/if}
			</div>
		</div>

		{#if showForm}
			<div class={sidePanel} tabindex="-1" use:bottomSheet={sheet}>
				<VacancyForm
					mode={formMode}
					date={formData.date}
					bind:startTime={formData.startTime}
					bind:endTime={formData.endTime}
					bind:locationId={formData.locationId}
					bind:employeeId={formData.employeeId}
					locations={plan.locations}
					employees={plan.employees}
					error={formError}
					loading={formLoading}
					onsubmit={handleFormSubmit}
					oncancel={handleFormCancel}
					ondelete={formMode === 'view' ? handleDelete : undefined}
				/>
			</div>
		{:else if appointment}
			<div class={sidePanel} tabindex="-1" use:bottomSheet={sheet}>
				<BookingDetails
					{...appointment}
					error={appointmentError}
					loading={appointmentLoading}
					onclose={leaveAppointment}
					onduplicate={handleDuplicateAppointment}
					onreschedule={handleRescheduleAppointment}
					oncancelbooking={handleCancelAppointment}
				/>
			</div>
		{/if}
	</div>
</div>
