<script>
	import { useOverviewData } from './overviewData.svelte.js';
	import WeeklyChart from './WeeklyChart.svelte';
	import { DateUtils } from '#lib/dateUtils.js';
	import { ErrorMessage, apiError } from '#lib';
	import { alert, card, cardSection, link, sectionHeading } from '#lib/ui.js';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	const overview = useOverviewData();
	const locale = getLocale();

	const data = $derived(overview.data);
	const error = $derived(overview.error ? apiError(overview.error) : null);

	const hours = (minutes) => DateUtils.formatHours(minutes, locale);
	const bookedOfOpened = (booked, opened) => m.overviewBookedOfOpened({ booked: hours(booked), opened: hours(opened) });
	const dateTime = (iso) => `${DateUtils.formatMediumDate(iso, locale)} ${DateUtils.toLocalTime(new Date(iso))}`;
	const share = (booked, opened) => (opened > 0 ? (booked / opened) * 100 : 0);
</script>

{#snippet widget(id, title, body)}
	<section class="{card} {cardSection}" aria-labelledby={id}>
		<h2 {id} class={sectionHeading}>{title}</h2>
		{@render body()}
	</section>
{/snippet}

{#if overview.isLoading}
	<p role="status" class="text-sm text-gray-500">{m.loading()}</p>
{:else if error}
	<p role="alert" class={alert}><ErrorMessage {error} /></p>
{:else if data}
	{@const totalBookedMinutes = data.bookedTime.reduce((sum, r) => sum + r.bookedMinutes, 0)}
	{@const totalOpenedMinutes = data.bookedTime.reduce((sum, r) => sum + r.openedMinutes, 0)}

	{#snippet today()}
		<p class="mt-2 text-2xl font-bold text-gray-900">{data.today.appointments}</p>
		<p class="mt-2 text-sm text-gray-600">
			{m.overviewStillFree({ time: DateUtils.formatMinutes(data.today.remainingFreeMinutes) })}
		</p>
	{/snippet}

	{#snippet bookedNext7Days()}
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
					<p class="text-sm font-semibold text-gray-900">{bookedOfOpened(totalBookedMinutes, totalOpenedMinutes)}</p>
				{/if}
				<ul class="space-y-2">
					{#each data.bookedTime as row (row.employeeId)}
						<li class="text-sm">
							<div class="flex items-baseline justify-between gap-2">
								<span class="min-w-0 truncate text-gray-700">{overview.employeeName(row.employeeId)}</span>
								<span class="shrink-0 text-gray-900 tabular-nums">
									{bookedOfOpened(row.bookedMinutes, row.openedMinutes)}
								</span>
							</div>
							<div class="mt-1 h-1 overflow-hidden rounded-full bg-indigo-200" aria-hidden="true">
								<div class="h-full bg-indigo-600" style:width="{share(row.bookedMinutes, row.openedMinutes)}%"></div>
							</div>
						</li>
					{/each}
				</ul>
			</div>
		</div>
	{/snippet}

	{#snippet cancelled()}
		<p class="mt-2 text-sm font-semibold text-gray-900">
			{m.overviewCancelledOfTotal({ cancelled: data.cancellations.cancelled, total: data.cancellations.total })}
		</p>
	{/snippet}

	{#snippet newCustomers()}
		<p class="mt-2 text-sm font-semibold text-gray-900">
			{m.overviewSignUps({ count: data.newCustomers.signUps })}
		</p>
		<p class="mt-2 text-sm text-gray-600">
			{m.overviewWithBooking({ count: data.newCustomers.withBooking })}
		</p>
	{/snippet}

	{#snippet nextAvailable()}
		<ul class="mt-2 space-y-2">
			{#each data.nextAvailable as row (row.serviceId)}
				<li class="flex items-baseline justify-between gap-2 text-sm">
					<a class={link} href={resolve(`/admin/services/${row.serviceId}`)}>{overview.serviceName(row.serviceId)}</a>
					{#if row.nextStart}
						<span class="text-gray-700">{dateTime(row.nextStart)}</span>
					{:else}
						<span class="text-amber-700">{m.noAvailableTimes()}</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/snippet}

	{#snippet freedSlots()}
		<ul class="mt-2 space-y-2">
			{#each data.freedSlots as slot (`${slot.startTime}|${slot.endTime}|${slot.employeeId}`)}
				{@const range = DateUtils.weekRange(slot.startTime)}
				<li class="text-sm">
					<a
						class={link}
						href={resolve(`/admin/plan?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`)}
					>
						{dateTime(slot.startTime)}
					</a>
					<span class="text-gray-600">
						— {overview.employeeName(slot.employeeId)} · {overview.serviceName(slot.serviceId)}
					</span>
				</li>
			{/each}
		</ul>
	{/snippet}

	<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
		{@render widget('ov-today', m.overviewToday(), today)}
		{#if data.bookedTime.length > 0}
			{@render widget('ov-booked', m.overviewBookedNext7Days(), bookedNext7Days)}
		{/if}
		{@render widget('ov-cancelled', m.overviewCancelledLast30Days(), cancelled)}
		{@render widget('ov-newcustomers', m.overviewNewCustomersLast30Days(), newCustomers)}
		{@render widget('ov-nextavailable', m.overviewNextAvailable(), nextAvailable)}
		{#if data.freedSlots.length > 0}
			{@render widget('ov-freed', m.overviewFreedSlotsNext30Days(), freedSlots)}
		{/if}
	</div>

	<WeeklyChart weeks={data.weeks} />
{/if}
