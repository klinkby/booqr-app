<script>
	import { DateUtils } from '#lib/dateUtils.js';
	import { card, cardSection, sectionHeading } from '#lib/ui.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	/** @type {{ weeks: Array<{ weekStart: string, appointments: number, upcoming: number, bookedMinutes: number, freeMinutes: number }> }} */
	let { weeks } = $props();

	const locale = getLocale();

	const hours = (minutes) => DateUtils.formatHours(minutes, locale);
	const weekLabel = (isoDate) => `${m.overviewWeek()} ${DateUtils.isoWeek(isoDate)}`;
	const weekTitle = (week) =>
		[
			weekLabel(week.weekStart),
			`${m.overviewAppointments()}: ${week.appointments}`,
			`${m.overviewBooked()}: ${hours(week.bookedMinutes)}`,
			`${m.overviewFree()}: ${hours(week.freeMinutes)}`,
		].join('\n');

	// Found by date, not position: the API returns weeks on both sides of the running one.
	const today = DateUtils.toLocalDate(new Date());
	const startedWeeks = $derived(weeks.filter((w) => w.weekStart <= today));
	const currentWeek = $derived(startedWeeks.at(-1));
	const maxWeekMinutes = $derived(Math.max(...weeks.map((w) => w.bookedMinutes + w.freeMinutes), 1));
	// Finished weeks only: the running and coming weeks are not fully booked yet.
	const pastWeeks = $derived(startedWeeks.slice(0, -1));
	const avgBookedMinutes = $derived(pastWeeks.reduce((sum, w) => sum + w.bookedMinutes, 0) / (pastWeeks.length || 1));
	const avgBookedPercent = $derived((avgBookedMinutes / maxWeekMinutes) * 100);
</script>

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
			{#each weeks as week (week.weekStart)}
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
			{#each weeks as week (week.weekStart)}
				{@const current = week.weekStart === currentWeek?.weekStart}
				<span class="flex-1 text-center {current ? 'font-bold text-gray-900' : 'text-gray-500'}">
					<span class="hidden md:inline">{m.overviewWeek()}</span>
					{DateUtils.isoWeek(week.weekStart)}
				</span>
			{/each}
		</div>
	</div>

	{#if currentWeek}
		<p class="mt-4 text-sm text-gray-500">{m.overviewStillToCome({ count: currentWeek.upcoming })}</p>
	{/if}

	<div class="sr-only">
		<table>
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
				{#each weeks as week (week.weekStart)}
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
