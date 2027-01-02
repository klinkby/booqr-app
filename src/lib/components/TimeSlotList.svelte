<script>
	import { DateUtils } from '#lib/dateUtils.js';
	import { m } from '#lib/paraglide/messages.js';
	import { buttonSecondaryCompact, card } from '#lib/ui.js';

	let { slots = [], stepMinutes, onSelectSlot } = $props();

	// Steps of 30 minutes or less: each hour starts a new row, so one hour's times stay together.
	// Longer steps leave few times per hour, so the buttons simply flow across the grid.
	const rowPerHour = $derived(stepMinutes <= 30);
</script>

{#if slots.length === 0}
	<p class="text-sm text-gray-500">{m.noAvailableTimes()}</p>
{:else}
	<ul class="{card} grid list-none grid-cols-4 gap-2 p-4 sm:p-6 md:grid-cols-6">
		{#each slots as slot, i (slot.vacancyId + '-' + slot.startTime.getTime())}
			<li class:col-start-1={rowPerHour && i > 0 && slot.startTime.getHours() !== slots[i - 1].startTime.getHours()}>
				<button
					type="button"
					onclick={() => onSelectSlot(slot)}
					aria-label={m.timeSlotLabel({
						start: DateUtils.toLocalTime(slot.startTime),
						end: DateUtils.toLocalTime(slot.endTime),
					})}
					class="{buttonSecondaryCompact} w-full tabular-nums"
				>
					{DateUtils.toLocalTime(slot.startTime)}
				</button>
			</li>
		{/each}
	</ul>
{/if}
