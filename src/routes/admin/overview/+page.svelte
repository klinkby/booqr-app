<script>
	import { useOverviewData } from './overviewData.svelte.js';
	import { useBookingLookups } from '#lib/bookingLookups.svelte.js';
	import { isoWeekNumber } from '#lib/weekNumber.js';
	import { DateUtils } from '#lib/dateUtils.js';
	import { apiError } from '#lib';
	import { link } from '#lib/ui.js';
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

	const formatDuration = (minutes) => {
		const h = Math.floor(minutes / 60);
		const min = minutes % 60;
		if (h > 0 && min === 0) return `${h} ${locale === 'da' ? 't.' : 'h'}`;
		if (h > 0) return `${h} ${locale === 'da' ? 't.' : 'h'} ${min} ${locale === 'da' ? 'min.' : 'min'}`;
		return `${min} ${locale === 'da' ? 'min.' : 'min'}`;
	};

	const weekLabel = (isoDate) => `${m.overviewWeek()} ${isoWeekNumber(new Date(`${isoDate}T00:00`))}`;

	const isRunningWeek = (isoDate) => {
		const today = DateUtils.toLocalDate(new Date());
		const weekEnd = new Date(new Date(`${isoDate}T00:00`).getTime() + 6 * 86400000);
		return today >= isoDate && today <= DateUtils.toLocalDate(weekEnd);
	};

	const maxWeekMinutes = $derived(data ? Math.max(...data.weeks.map((w) => w.bookedMinutes + w.freeMinutes), 1) : 1);

	const avgBookedMinutes = $derived(
		data && data.weeks.length > 0 ? data.weeks.reduce((sum, w) => sum + w.bookedMinutes, 0) / data.weeks.length : 0,
	);

	const avgBookedPercent = $derived(maxWeekMinutes > 0 ? (avgBookedMinutes / maxWeekMinutes) * 100 : 0);

	const planWeekEnd = (isoDate) =>
		DateUtils.toLocalDate(new Date(new Date(`${isoDate}T00:00`).getTime() + 6 * 86400000));

	const cardClass = 'rounded-xl border border-gray-200 bg-white p-4 shadow-xs sm:p-6';
	const headingClass = 'text-sm font-bold text-gray-900';
</script>

{#if error}
	<p role="alert" class="rounded-lg bg-red-50 px-4 py-4 text-sm text-red-800">{error}</p>
{:else if data}
	<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
		<!-- Widget 1: Appointments today -->
		<section class={cardClass} aria-labelledby="ov-today">
			<h2 id="ov-today" class={headingClass}>{m.overviewToday()}</h2>
			<p class="mt-2 text-2xl font-bold text-gray-900">{data.today.appointments}</p>
			<p class="mt-1 text-sm text-gray-600">
				{m.overviewStillFree({ time: formatDuration(data.today.remainingFreeMinutes) })}
			</p>
		</section>

		<!-- Widget 2: Booked time, next 7 days -->
		{#if data.bookedTime.length > 0}
			<section class={cardClass} aria-labelledby="ov-booked">
				<h2 id="ov-booked" class={headingClass}>{m.overviewBookedNext7Days()}</h2>
				<ul class="mt-2 space-y-1">
					{#each data.bookedTime as row (row.employeeId)}
						<li class="flex items-baseline justify-between gap-2 text-sm">
							<span class="text-gray-700">{employeeName(row.employeeId)}</span>
							<span class="font-semibold text-gray-900 tabular-nums">
								{m.overviewBookedOfOpened({
									booked: hours(row.bookedMinutes),
									opened: hours(row.openedMinutes),
								})}
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<!-- Widget 6: Cancelled, last 30 days -->
		<section class={cardClass} aria-labelledby="ov-cancelled">
			<h2 id="ov-cancelled" class={headingClass}>{m.overviewCancelledLast30Days()}</h2>
			<p class="mt-2 text-sm font-semibold text-gray-900">
				{m.overviewCancelledOfTotal({ cancelled: data.cancellations.cancelled, total: data.cancellations.total })}
			</p>
		</section>

		<!-- Widget 7: New customers, last 30 days -->
		<section class={cardClass} aria-labelledby="ov-newcustomers">
			<h2 id="ov-newcustomers" class={headingClass}>{m.overviewNewCustomersLast30Days()}</h2>
			<p class="mt-2 text-sm font-semibold text-gray-900">
				{m.overviewSignUps({ count: data.newCustomers.signUps })}
			</p>
			<p class="text-sm text-gray-600">
				{data.newCustomers.withBooking} / {data.newCustomers.signUps}
			</p>
		</section>

		<!-- Widget 4: Next available time -->
		<section class={cardClass} aria-labelledby="ov-nextavailable">
			<h2 id="ov-nextavailable" class={headingClass}>{m.overviewNextAvailable()}</h2>
			<ul class="mt-2 space-y-1">
				{#each data.nextAvailable as row (row.serviceId)}
					<li class="flex items-baseline justify-between gap-2 text-sm">
						<a class={link} href={resolve(`/admin/services/${row.serviceId}`)}>{serviceName(row.serviceId)}</a>
						{#if row.nextStart}
							<span class="text-gray-700">{DateUtils.formatDateTime(row.nextStart, locale)}</span>
						{:else}
							<span class="text-amber-700">{m.overviewNoAvailableTimes()}</span>
						{/if}
					</li>
				{/each}
			</ul>
		</section>

		<!-- Widget 5: Reopened times, next 30 days -->
		{#if data.freedSlots.length > 0}
			<section class={cardClass} aria-labelledby="ov-freed">
				<h2 id="ov-freed" class={headingClass}>{m.overviewFreedSlotsNext30Days()}</h2>
				<ul class="mt-2 space-y-1">
					{#each data.freedSlots as slot (slot.startTime + slot.employeeId)}
						<li class="text-sm">
							<a
								class={link}
								href={resolve(
									`/admin/plan?from=${DateUtils.toLocalDate(new Date(slot.startTime))}&to=${planWeekEnd(DateUtils.toLocalDate(new Date(slot.startTime)))}`,
								)}
							>
								{DateUtils.formatDateTime(slot.startTime, locale)}
							</a>
							<span class="text-gray-600"> — {employeeName(slot.employeeId)}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>

	<!-- Widget 3: Booked and free time per week -->
	<section class="mt-6 rounded-xl border border-gray-200 bg-white p-4 shadow-xs sm:p-6" aria-labelledby="ov-weeks">
		<h2 id="ov-weeks" class="text-sm font-bold text-gray-900">{m.overviewBookedFreePerWeek()}</h2>

		<div class="mt-4 flex flex-wrap items-center gap-4 text-xs text-gray-600">
			<span class="flex items-center gap-1.5">
				<span class="inline-block size-3 rounded-sm bg-indigo-600"></span>{m.overviewBooked()}
			</span>
			<span class="flex items-center gap-1.5">
				<span class="inline-block size-3 rounded-sm bg-indigo-200"></span>{m.overviewFree()}
			</span>
			{#if avgBookedMinutes > 0}
				<span class="flex items-center gap-1.5">
					<span class="inline-block h-0.5 w-4 bg-gray-900"></span>
					{m.overviewAverageBooked({ hours: hours(avgBookedMinutes) })}
				</span>
			{/if}
		</div>

		<div class="relative mt-4" role="img" aria-label={m.overviewBookedFreePerWeek()}>
			{#if avgBookedMinutes > 0}
				<div
					class="pointer-events-none absolute inset-y-0 left-0 right-0 border-t-2 border-dashed border-gray-900"
					style:top="{100 - avgBookedPercent}%"
				></div>
			{/if}
			<div class="flex h-48 items-end gap-1">
				{#each data.weeks as week (week.weekStart)}
					{@const bookedPct = maxWeekMinutes > 0 ? (week.bookedMinutes / maxWeekMinutes) * 100 : 0}
					{@const freePct = maxWeekMinutes > 0 ? (week.freeMinutes / maxWeekMinutes) * 100 : 0}
					<div class="flex h-full flex-1 flex-col justify-end" title={weekLabel(week.weekStart)}>
						{#if freePct > 0}
							<div class="w-full bg-indigo-200" style:height="{freePct}%"></div>
						{/if}
						{#if bookedPct > 0}
							<div class="w-full bg-indigo-600" style:height="{bookedPct}%"></div>
						{/if}
					</div>
				{/each}
			</div>
			<div class="mt-1 flex gap-1 text-[10px] text-gray-500">
				{#each data.weeks as week (week.weekStart)}
					<span class="flex-1 truncate text-center" class:font-bold={isRunningWeek(week.weekStart)}>
						{weekLabel(week.weekStart)}
					</span>
				{/each}
			</div>
		</div>

		<div class="mt-4 overflow-x-auto">
			<table class="w-full text-left text-sm">
				<caption class="sr-only">{m.overviewBookedFreePerWeek()}</caption>
				<thead>
					<tr class="border-b border-gray-200 text-xs text-gray-500">
						<th scope="col" class="py-1 pr-2">{m.overviewWeek()}</th>
						<th scope="col" class="py-1 pr-2">{m.overviewAppointments()}</th>
						<th scope="col" class="py-1 pr-2">{m.overviewBooked()}</th>
						<th scope="col" class="py-1">{m.overviewFree()}</th>
					</tr>
				</thead>
				<tbody>
					{#each data.weeks as week (week.weekStart)}
						<tr class="border-b border-gray-100">
							<td class="py-1 pr-2" class:font-bold={isRunningWeek(week.weekStart)}>
								{weekLabel(week.weekStart)}
								{#if isRunningWeek(week.weekStart) && week.upcoming > 0}
									<span class="block text-xs text-gray-500">
										{m.overviewStillToCome({ count: week.upcoming })}
									</span>
								{/if}
							</td>
							<td class="py-1 pr-2 tabular-nums">{week.appointments}</td>
							<td class="py-1 pr-2 tabular-nums">{hours(week.bookedMinutes)}</td>
							<td class="py-1 tabular-nums">{hours(week.freeMinutes)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}
