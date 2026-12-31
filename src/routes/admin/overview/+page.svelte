<script>
	import { useOverviewData } from './overviewData.svelte.js';
	import { useBookingLookups } from '#lib/bookingLookups.svelte.js';
	import { isoWeekNumber } from '#lib/weekNumber.js';
	import { DateUtils } from '#lib/dateUtils.js';
	import { ErrorMessage, apiError } from '#lib';
	import { alert, card, cardSection, link, sectionHeading } from '#lib/ui.js';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	const query = useOverviewData();
	const lookups = useBookingLookups();
	const locale = getLocale();

	let data = $derived(query.data);
	let error = $derived(query.error ? apiError(query.error) : null);

	const employeeName = (id) => lookups.employees.find((e) => String(e.id) === String(id))?.name ?? `#${id}`;
	const serviceName = (id) => lookups.services.find((s) => String(s.id) === String(id))?.name ?? `#${id}`;

	const hours = (minutes) => (minutes / 60).toLocaleString(locale, { maximumFractionDigits: 1 });
	const dateTime = (iso) => `${DateUtils.formatMediumDate(iso, locale)} ${DateUtils.toLocalTime(new Date(iso))}`;
	const share = (booked, opened) => (opened > 0 ? (booked / opened) * 100 : 0);

	const weekNumber = (isoDate) => isoWeekNumber(new Date(`${isoDate}T00:00`));
	const weekLabel = (isoDate) => `${m.overviewWeek()} ${weekNumber(isoDate)}`;
	const weekTitle = (week) =>
		[
			weekLabel(week.weekStart),
			`${m.overviewAppointments()}: ${week.appointments}`,
			`${m.overviewBooked()}: ${hours(week.bookedMinutes)}`,
			`${m.overviewFree()}: ${hours(week.freeMinutes)}`,
		].join('\n');

	const totalBookedMinutes = $derived(data ? data.bookedTime.reduce((sum, r) => sum + r.bookedMinutes, 0) : 0);
	const totalOpenedMinutes = $derived(data ? data.bookedTime.reduce((sum, r) => sum + r.openedMinutes, 0) : 0);

	// The API returns the running week last.
	const lastWeek = $derived(data?.weeks.at(-1));
	const maxWeekMinutes = $derived(data ? Math.max(...data.weeks.map((w) => w.bookedMinutes + w.freeMinutes), 1) : 1);
	const avgBookedMinutes = $derived(
		data && data.weeks.length > 0 ? data.weeks.reduce((sum, w) => sum + w.bookedMinutes, 0) / data.weeks.length : 0,
	);
	const avgBookedPercent = $derived((avgBookedMinutes / maxWeekMinutes) * 100);
</script>

{#if query.isLoading}
	<p role="status" class="text-sm text-gray-500">{m.loading()}</p>
{:else if error}
	<p role="alert" class={alert}><ErrorMessage {error} /></p>
{:else if data}
	<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
		<!-- Widget 1: Appointments today -->
		<section class="{card} {cardSection}" aria-labelledby="ov-today">
			<h2 id="ov-today" class={sectionHeading}>{m.overviewToday()}</h2>
			<p class="mt-2 text-2xl font-bold text-gray-900">{data.today.appointments}</p>
			<p class="mt-2 text-sm text-gray-600">
				{m.overviewStillFree({ time: DateUtils.formatMinutes(data.today.remainingFreeMinutes) })}
			</p>
		</section>

		<!-- Widget 2: Booked time, next 7 days -->
		{#if data.bookedTime.length > 0}
			<section class="{card} {cardSection}" aria-labelledby="ov-booked">
				<h2 id="ov-booked" class={sectionHeading}>{m.overviewBookedNext7Days()}</h2>
				<div class="mt-2 flex items-start gap-4">
					{#if data.bookedTime.length > 1}
						<svg viewBox="0 0 36 36" class="size-12 shrink-0 -rotate-90" aria-hidden="true">
							<circle cx="18" cy="18" r="15" fill="none" stroke-width="6" class="stroke-indigo-200" />
							<circle
								cx="18"
								cy="18"
								r="15"
								fill="none"
								stroke-width="6"
								class="stroke-indigo-600"
								pathLength="100"
								stroke-dasharray="{share(totalBookedMinutes, totalOpenedMinutes)} 100"
							/>
						</svg>
					{/if}
					<div class="min-w-0 flex-1 space-y-2">
						{#if data.bookedTime.length > 1}
							<p class="text-sm font-semibold text-gray-900">
								{m.overviewBookedOfOpened({
									booked: hours(totalBookedMinutes),
									opened: hours(totalOpenedMinutes),
								})}
							</p>
						{/if}
						<ul class="space-y-2">
							{#each data.bookedTime as row (row.employeeId)}
								<li class="text-sm">
									<div class="flex items-baseline justify-between gap-2">
										<span class="min-w-0 truncate text-gray-700">{employeeName(row.employeeId)}</span>
										<span class="shrink-0 text-gray-900 tabular-nums">
											{m.overviewBookedOfOpened({
												booked: hours(row.bookedMinutes),
												opened: hours(row.openedMinutes),
											})}
										</span>
									</div>
									<div class="mt-1 h-1 overflow-hidden rounded-full bg-indigo-200" aria-hidden="true">
										<div
											class="h-full bg-indigo-600"
											style:width="{share(row.bookedMinutes, row.openedMinutes)}%"
										></div>
									</div>
								</li>
							{/each}
						</ul>
					</div>
				</div>
			</section>
		{/if}

		<!-- Widget 6: Cancelled, last 30 days -->
		<section class="{card} {cardSection}" aria-labelledby="ov-cancelled">
			<h2 id="ov-cancelled" class={sectionHeading}>{m.overviewCancelledLast30Days()}</h2>
			<p class="mt-2 text-sm font-semibold text-gray-900">
				{m.overviewCancelledOfTotal({ cancelled: data.cancellations.cancelled, total: data.cancellations.total })}
			</p>
		</section>

		<!-- Widget 7: New customers, last 30 days -->
		<section class="{card} {cardSection}" aria-labelledby="ov-newcustomers">
			<h2 id="ov-newcustomers" class={sectionHeading}>{m.overviewNewCustomersLast30Days()}</h2>
			<p class="mt-2 text-sm font-semibold text-gray-900">
				{m.overviewSignUps({ count: data.newCustomers.signUps })}
			</p>
			<p class="mt-2 text-sm text-gray-600">
				{m.overviewWithBooking({ count: data.newCustomers.withBooking })}
			</p>
		</section>

		<!-- Widget 4: Next available time -->
		<section class="{card} {cardSection}" aria-labelledby="ov-nextavailable">
			<h2 id="ov-nextavailable" class={sectionHeading}>{m.overviewNextAvailable()}</h2>
			<ul class="mt-2 space-y-2">
				{#each data.nextAvailable as row (row.serviceId)}
					<li class="flex items-baseline justify-between gap-2 text-sm">
						<a class={link} href={resolve(`/admin/services/${row.serviceId}`)}>{serviceName(row.serviceId)}</a>
						{#if row.nextStart}
							<span class="text-gray-700">{dateTime(row.nextStart)}</span>
						{:else}
							<span class="text-amber-700">{m.noAvailableTimes()}</span>
						{/if}
					</li>
				{/each}
			</ul>
		</section>

		<!-- Widget 5: Reopened times, next 30 days -->
		{#if data.freedSlots.length > 0}
			<section class="{card} {cardSection}" aria-labelledby="ov-freed">
				<h2 id="ov-freed" class={sectionHeading}>{m.overviewFreedSlotsNext30Days()}</h2>
				<ul class="mt-2 space-y-2">
					{#each data.freedSlots as slot (slot.startTime + slot.employeeId)}
						{@const range = DateUtils.weekRange(slot.startTime)}
						<li class="text-sm">
							<a
								class={link}
								href={resolve(`/admin/plan?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`)}
							>
								{dateTime(slot.startTime)}
							</a>
							<span class="text-gray-600">
								— {employeeName(slot.employeeId)} · {serviceName(slot.serviceId)}
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>

	<!-- Widget 3: Booked and free time per week -->
	<section class="mt-6 {card} {cardSection}" aria-labelledby="ov-weeks">
		<h2 id="ov-weeks" class={sectionHeading}>{m.overviewBookedFreePerWeek()}</h2>

		<div class="mt-4 flex flex-wrap items-center gap-4 text-xs text-gray-600">
			<span class="flex items-center gap-1.5">
				<span class="inline-block size-3 rounded-sm bg-indigo-600"></span>{m.overviewBooked()}
			</span>
			<span class="flex items-center gap-1.5">
				<span class="inline-block size-3 rounded-sm bg-indigo-200"></span>{m.overviewFree()}
			</span>
			{#if avgBookedMinutes > 0}
				<span class="flex items-center gap-1.5">
					<span class="inline-block h-0 w-4 border-t-2 border-dashed border-gray-900"></span>
					{m.overviewAverageBooked({ hours: hours(avgBookedMinutes) })}
				</span>
			{/if}
		</div>

		<!-- Visual only: the same numbers are in the screen-reader table below. -->
		<div class="mt-4" aria-hidden="true">
			<div class="relative flex h-48 items-end gap-1">
				{#if avgBookedMinutes > 0}
					<div
						class="pointer-events-none absolute inset-x-0 h-0 border-t-2 border-dashed border-gray-900"
						style:bottom="{avgBookedPercent}%"
					></div>
				{/if}
				{#each data.weeks as week (week.weekStart)}
					{@const bookedPct = (week.bookedMinutes / maxWeekMinutes) * 100}
					{@const freePct = (week.freeMinutes / maxWeekMinutes) * 100}
					<div class="flex h-full flex-1 flex-col justify-end" title={weekTitle(week)}>
						{#if freePct > 0}
							<div class="w-full bg-indigo-200" style:height="{freePct}%"></div>
						{/if}
						{#if bookedPct > 0}
							<div class="w-full bg-indigo-600" style:height="{bookedPct}%"></div>
						{/if}
					</div>
				{/each}
			</div>
			<div class="mt-2 flex gap-1 text-xs">
				{#each data.weeks as week, i (week.weekStart)}
					{@const current = i === data.weeks.length - 1}
					<span class="flex-1 text-center {current ? 'font-bold text-gray-900' : 'text-gray-500'}">
						<span class="hidden md:inline">{m.overviewWeek()}</span>
						{weekNumber(week.weekStart)}
					</span>
				{/each}
			</div>
		</div>

		{#if lastWeek}
			<p class="mt-4 text-sm text-gray-500">{m.overviewStillToCome({ count: lastWeek.upcoming })}</p>
		{/if}

		<div class="relative">
			<table class="sr-only">
				<caption>{m.overviewBookedFreePerWeek()}</caption>
				<thead>
					<tr>
						<th scope="col">{m.overviewWeek()}</th>
						<th scope="col">{m.overviewAppointments()}</th>
						<th scope="col">{m.overviewBooked()}</th>
						<th scope="col">{m.overviewFree()}</th>
					</tr>
				</thead>
				<tbody>
					{#each data.weeks as week (week.weekStart)}
						<tr>
							<th scope="row">{weekLabel(week.weekStart)}</th>
							<td>{week.appointments}</td>
							<td>{hours(week.bookedMinutes)}</td>
							<td>{hours(week.freeMinutes)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}
