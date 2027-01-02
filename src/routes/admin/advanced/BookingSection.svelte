<script>
	import { Form, ErrorMessage, apiError } from '#lib';
	import { DateUtils } from '#lib/dateUtils.js';
	import { m } from '#lib/paraglide/messages.js';
	import { useSettings } from '#lib/settings.svelte.js';
	import { alert, card, cardSection, cardSuccess, input, label, sectionHeading } from '#lib/ui.js';
	import { useAdvancedData } from './advancedData.svelte.js';

	// The only steps the API accepts. The API checks them too; this list just fills the dropdown.
	const STEPS = [15, 30, 45, 60, 75, 90, 105, 120];

	const settings = useSettings();
	const advanced = useAdvancedData();

	// The dropdown shows the saved step until the admin picks another one.
	let chosen = $state(null);
	const shown = $derived(chosen ?? settings.data?.bookingStepMinutes);

	let saving = $state(false);
	let saveError = $state(null);
	let saved = $state(false);

	function handleChange(event) {
		chosen = Number(event.currentTarget.value);
		// The last save's outcome is not about the value now shown.
		saved = false;
		saveError = null;
	}

	async function handleSubmit() {
		saving = true;
		saveError = null;
		saved = false;
		try {
			await advanced.updateBookingStep({ bookingStepMinutes: shown });
			saved = true;
		} catch (err) {
			saveError = apiError(err);
		} finally {
			saving = false;
		}
	}
</script>

<!-- Booking: the interval between the start times customers can pick. Applies to new bookings only. -->
<section aria-labelledby="booking-heading">
	<h2 id="booking-heading" class="{sectionHeading} mb-4">{m.bookingHeading()}</h2>
	{#if settings.isLoading}
		<div class={card}>
			<p role="status" aria-live="polite" class="{cardSection} text-sm text-gray-500">{m.loading()}</p>
		</div>
	{:else if settings.data}
		<Form
			card
			legend={m.bookingHeading()}
			error={saveError}
			loading={saving}
			submitLabel={m.update()}
			onsubmit={handleSubmit}
		>
			<div class={cardSection}>
				<label for="booking-step" class={label}>{m.bookingStepLabel()}</label>
				<select id="booking-step" name="bookingStepMinutes" class={input} value={shown} onchange={handleChange}>
					{#each STEPS as minutes (minutes)}
						<option value={minutes}>{DateUtils.formatMinutes(minutes)}</option>
					{/each}
				</select>
			</div>
			{#if saved}
				<div role="status" aria-live="polite" class={cardSuccess}>{m.bookingStepSaved()}</div>
			{/if}
		</Form>
	{:else if settings.error}
		<div role="alert" aria-live="assertive" class={alert}><ErrorMessage error={apiError(settings.error)} /></div>
	{/if}
</section>
