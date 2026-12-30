<script>
	import { useBookingLookups } from '#lib/bookingLookups.svelte.js';
	import { DateUtils } from '#lib/dateUtils.js';
	import { isoWeekNumber } from '#lib/weekNumber.js';
	import { link, card, cardSection, sectionHeading, alert } from '#lib/ui.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { resolve } from '$app/paths';
	import { useOverviewData } from './overviewData.svelte.js';

	const overview = useOverviewData();
	const lookups = useBookingLookups();
	const locale = $derived(getLocale());

	const data = $derived(overview.data);

	// --- Widget 1: Appointments today ---
	const todayAppointments = $derived(data?.today?.appointments ?? 0);
	const todayRemainingFreeMinutes = $derived(data?.today?.remainingFreeMinutes ?? 0);

	// --- Widget 2: Booked time, next 7 days ---
	const bookedTime = $derived(data?.bookedTime ?? []);
	const totalBookedMinutes = $derived(bookedTime.reduce((sum, e) => sum + Number(e.bookedMinutes), 0));
	const totalOpenedMinutes = $derived(bookedTime.reduce((sum, e) => sum + Number(e.openedMinutes), 0));

	function employeeName(id) {
		return lookups.employees.find((e) => e.id === id)?.name ?? '';
	}

	// --- Widget 3: Booked and free time per week ---
	const weeks = $derived(data?.weeks ?? []);
	const maxWeekMinutes = $derived(
		weeks.reduce((max, w) => Math.max(max, Number(w.bookedMinutes) + Number(w.freeMinutes)), 0),
	);
	const averageBookedMinutes = $derived(
		weeks.length > 0 ? weeks.reduce((sum, w) => sum + Number(w.bookedMinutes), 0) / weeks.length : 0,
	);
	const hasBookedHours = $derived(weeks.some((w) => Number(w.bookedMinutes) > 0));
	const averageBookedHours = $derived(Math.round((averageBookedMinutes / 60) * 10) / 10);
	const averageLinePercent = $derived(maxWeekMinutes > 0 ? (averageBookedMinutes / maxWeekMinutes) * 100 : 0);

	// The running week is the last one in the response (the API returns 12 weeks ending with the current one).
	const runningWeekStart = $derived(weeks.length > 0 ? weeks[weeks.length - 1].weekStart : null);

	function weekLabel(weekStart) {
		const d = new Date(weekStart);
		return `${m.week()} ${isoWeekNumber(d)}`;
	}

	function isRunningWeek(weekStart) {
		return weekStart === runningWeekStart;
	}

	function barHeight(minutes) {
		if (maxWeekMinutes === 0) return 0;
		return (Number(minutes) / maxWeekMinutes) * 100;
	}

	// --- Widget 4: Next available time ---
	const nextAvailable = $derived(data?.nextAvailable ?? []);

	function serviceName(id) {
		return lookups.services.find((s) => s.id === id)?.name ?? '';
	}

	function formatNextStart(iso) {
		if (!iso) return null;
		return DateUtils.formatMediumDate(iso, locale);
	}

	// --- Widget 5: Reopened times, next 30 days ---
	const freedSlots = $derived(data?.freedSlots ?? []);

	function freedSlotLabel(slot) {
		const date = DateUtils.formatMediumDate(slot.startTime, locale);
		const time = DateUtils.formatHmm(
			`${String(new Date(slot.startTime).getHours()).padStart(2, '0')}:${String(new Date(slot.startTime).getMinutes()).padStart(2, '0')}:00`,
		);
		return `${date} ${time}`;
	}

	function planRangeForSlot(slot) {
		return DateUtils.weekRange(slot.startTime);
	}

	// --- Widget 6: Cancelled, last 30 days ---
	const cancellations = $derived(data?.cancellations ?? { total: 0, cancelled: 0 });

	// --- Widget 7: New customers, last 30 days ---
	const newCustomers = $derived(data?.newCustomers ?? { signUps: 0, withBooking: 0 });
</script>

{#if overview.isLoading}
	<p role="status" class="text-sm text-gray-500">{m.loading()}</p>
{:else if overview.error}
	<p role="alert" class={alert}>{m.errorLoading()}</p>
{:else if data}
	<div class="flex flex-col gap-6">
		<!-- Row 1: Today + Booked next 7 days + Cancellations + New customers -->
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
			<!-- Widget 1: Appointments today -->
			<section class="{card} {cardSection}">
				<h2 class={sectionHeading}>{m.overviewAppointmentsToday()}</h2>
				<p class="mt-2 text-3xl font-bold text-gray-900">{todayAppointments}</p>
				<p class="mt-1 text-sm text-gray-500">
					{m.overviewStillFree({ time: DateUtils.formatMinutes(todayRemainingFreeMinutes) })}
				</p>
			</section>

			<!-- Widget 2: Booked time, next 7 days -->
			{#if bookedTime.length > 0}
				<section class="{card} {cardSection}">
					<h2 class={sectionHeading}>{m.overviewBookedNext7Days()}</h2>
					<p class="mt-2 text-sm text-gray-900">
						{m.overviewBookedOfOpened({
							booked: DateUtils.formatMinutes(totalBookedMinutes),
							opened: DateUtils.formatMinutes(totalOpenedMinutes),
						})}
					</p>
					<ul class="mt-2 space-y-1">
						{#each bookedTime as entry (entry.employeeId)}
							<li class="text-sm text-gray-600">
								{employeeName(entry.employeeId)}: {m.overviewBookedOfOpened({
									booked: DateUtils.formatMinutes(Number(entry.bookedMinutes)),
									opened: DateUtils.formatMinutes(Number(entry.openedMinutes)),
								})}
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			<!-- Widget 6: Cancelled, last 30 days -->
			<section class="{card} {cardSection}">
				<h2 class={sectionHeading}>{m.overviewCancelledLast30Days()}</h2>
				<p class="mt-2 text-sm text-gray-900">
					{m.overviewCancelledOfTotal({
						cancelled: cancellations.cancelled,
						total: cancellations.total,
					})}
				</p>
			</section>

			<!-- Widget 7: New customers, last 30 days -->
			<section class="{card} {cardSection}">
				<h2 class={sectionHeading}>{m.overviewNewCustomersLast30Days()}</h2>
				<p class="mt-2 text-sm text-gray-900">
					{m.overviewSignUps({ count: newCustomers.signUps })}
				</p>
				<p class="mt-1 text-sm text-gray-500">
					{m.overviewWithBooking({ count: newCustomers.withBooking })}
				</p>
			</section>
		</div>

		<!-- Widget 3: Booked and free time per week -->
		<section class="{card} {cardSection}">
			<h2 class={sectionHeading}>{m.overviewBookedAndFreePerWeek()}</h2>

			<!-- Legend -->
			<div class="mt-4 flex items-center gap-4 text-sm text-gray-600">
				<span class="flex items-center gap-1.5">
					<span class="inline-block size-3 rounded-sm bg-indigo-600" aria-hidden="true"></span>
					{m.overviewBooked()}
				</span>
				<span class="flex items-center gap-1.5">
					<span class="inline-block size-3 rounded-sm bg-indigo-200" aria-hidden="true"></span>
					{m.overviewFree()}
				</span>
			</div>

			<!-- Chart -->
			<div class="relative mt-4 flex h-48 items-end gap-1" role="img" aria-label={m.overviewBookedAndFreePerWeek()}>
				{#each weeks as week (week.weekStart)}
					{@const booked = Number(week.bookedMinutes)}
					{@const free = Number(week.freeMinutes)}
					{@const bookedPct = barHeight(booked)}
					{@const freePct = barHeight(free)}
					<div class="flex flex-1 flex-col items-center justify-end gap-0.5">
						<div class="flex w-full flex-col justify-end" style:height="100%">
							<div class="w-full rounded-t-sm bg-indigo-200" style:height="{freePct}%" aria-hidden="true"></div>
							<div
								class="w-full bg-indigo-600"
								class:rounded-b-sm={freePct === 0}
								style:height="{bookedPct}%"
								aria-hidden="true"
							></div>
						</div>
						<span
							class="mt-1 text-center text-xs text-gray-500"
							class:font-bold={isRunningWeek(week.weekStart)}
							class:text-gray-900={isRunningWeek(week.weekStart)}
						>
							{weekLabel(week.weekStart)}
						</span>
					</div>
				{/each}

				<!-- Average booked line -->
				{#if hasBookedHours && averageLinePercent > 0}
					<div
						class="pointer-events-none absolute right-0 left-0 border-t-2 border-dashed border-gray-400"
						style:bottom="calc({averageLinePercent}% + 1.5rem)"
						aria-hidden="true"
					></div>
					<div
						class="pointer-events-none absolute right-0 text-xs text-gray-500"
						style:bottom="calc({averageLinePercent}% + 1.5rem + 2px)"
					>
						{m.overviewAverageBooked({ hours: averageBookedHours })}
					</div>
				{/if}
			</div>

			{#if isRunningWeek(runningWeekStart) && weeks.length > 0}
				{@const runningWeek = weeks[weeks.length - 1]}
				<p class="mt-2 text-sm text-gray-500">
					{m.overviewStillToCome({ count: runningWeek.upcoming })}
				</p>
			{/if}

			<!-- Screen-reader table -->
			<table class="sr-only">
				<caption>{m.overviewBookedAndFreePerWeek()}</caption>
				<thead>
					<tr>
						<th scope="col">{m.overviewWeek()}</th>
						<th scope="col">{m.overviewAppointments()}</th>
						<th scope="col">{m.overviewBooked()}</th>
						<th scope="col">{m.overviewFree()}</th>
					</tr>
				</thead>
				<tbody>
					{#each weeks as week (week.weekStart)}
						<tr>
							<th scope="row">{weekLabel(week.weekStart)}</th>
							<td>{week.appointments}</td>
							<td>{DateUtils.formatMinutes(Number(week.bookedMinutes))}</td>
							<td>{DateUtils.formatMinutes(Number(week.freeMinutes))}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>

		<!-- Row 2: Next available + Reopened times -->
		<div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
			<!-- Widget 4: Next available time -->
			<section class="{card} {cardSection}">
				<h2 class={sectionHeading}>{m.overviewNextAvailableTime()}</h2>
				<ul class="mt-2 divide-y divide-gray-100">
					{#each nextAvailable as item (item.serviceId)}
						<li class="flex items-center justify-between py-2">
							<a href={resolve(`admin/services/${item.serviceId}`)} class={link}>
								{serviceName(item.serviceId)}
							</a>
							{#if item.nextStart}
								<span class="text-sm text-gray-600">{formatNextStart(item.nextStart)}</span>
							{:else}
								<span class="text-sm text-gray-400">{m.noAvailableTimes()}</span>
							{/if}
						</li>
					{/each}
				</ul>
			</section>

			<!-- Widget 5: Reopened times, next 30 days -->
			{#if freedSlots.length > 0}
				<section class="{card} {cardSection}">
					<h2 class={sectionHeading}>{m.overviewReopenedTimes()}</h2>
					<ul class="mt-2 divide-y divide-gray-100">
						{#each freedSlots as slot (slot.startTime + slot.employeeId)}
							{@const range = planRangeForSlot(slot)}
							<li class="py-2">
								<a
									href={resolve(
										`/admin/plan?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`,
									)}
									class={link}
								>
									{freedSlotLabel(slot)}
								</a>
								<span class="ml-2 text-sm text-gray-500">
									{employeeName(slot.employeeId)} · {serviceName(slot.serviceId)}
								</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		</div>
	</div>
{/if}
