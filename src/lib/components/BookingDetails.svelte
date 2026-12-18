<script>
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { DateUtils } from '#lib/dateUtils.js';
	import { formatPhone, telHref } from '#lib/phone.js';
	import {
		buttonSecondary,
		card,
		cardActionsStart,
		cardAlert,
		cardSection,
		iconButtonGhost,
		link,
		pageHeading,
		sectionHeading,
	} from '#lib/ui.js';
	import BookingMenu from './BookingMenu.svelte';
	import ErrorMessage from './ErrorMessage.svelte';
	import UserName from './UserName.svelte';
	import Icon from './Icon.svelte';

	let {
		id, // booking id, names the actions menu
		date = '', // YYYY-MM-DD
		startTime = '', // HH:mm
		endTime = '',
		serviceName = '',
		duration = '', // formatted, e.g. "45 min"; shown after the service
		customerId = '', // links the customer name to /admin/contacts/{id}
		customerName = '',
		customerPhone = '', // API value, e.g. "4512345678"; adds a call link after the name
		notes = '',
		locationName = '',
		employeeName = '',
		error = null,
		loading = false,
		onclose,
		onduplicate = undefined,
		onreschedule = undefined,
		oncancelbooking = undefined,
	} = $props();

	const formattedDate = $derived(DateUtils.formatLongDate(date, getLocale()));
	const phoneLabel = $derived(customerPhone ? `${m.labelPhone()} ${formatPhone(customerPhone)}` : '');
	const serviceLine = $derived([serviceName, duration].filter(Boolean).join(' · '));
	const where = $derived([locationName, employeeName].filter(Boolean).join(' · '));

	// Escape closes the panel, like the Close button. The actions menu swallows its
	// own Escape (closing just the menu) before it reaches the document.
	$effect(() => {
		function handleEscape(e) {
			if (e.key === 'Escape' && !loading) {
				e.preventDefault();
				onclose();
			}
		}
		document.addEventListener('keydown', handleEscape);
		return () => document.removeEventListener('keydown', handleEscape);
	});
</script>

<section class="lg:sticky lg:top-20" aria-labelledby="appointment-details-heading">
	<!-- Below lg (the bottom sheet) Close is an X beside the heading instead of a
	     full-width button at the foot of the card; from lg up it is the action bar.
	     Only one is ever displayed, so there is a single "Close" button at a time. -->
	<div class="mb-4 flex items-center justify-between gap-4">
		<h2 id="appointment-details-heading" class={sectionHeading}>{m.appointmentDetails()}</h2>
		<button
			type="button"
			class="{iconButtonGhost} lg:hidden"
			aria-label={m.close()}
			title={m.close()}
			onclick={onclose}
		>
			<Icon name="close" class="size-5" />
		</button>
	</div>

	<div class={card} aria-busy={loading}>
		<div aria-live="polite" class={cardAlert} class:hidden={!error} role="alert">
			<p><ErrorMessage {error} /></p>
		</div>

		<div class="divide-y divide-gray-900/10">
			<!-- Time first, with the ⋮ beside it: its actions (duplicate, reschedule,
			     cancel) are about this slot. The popup opens below, right-aligned, into
			     the sections underneath, so the card's overflow-hidden doesn't clip it. -->
			<div class="{cardSection} space-y-2">
				{#if formattedDate}
					<p class="text-sm text-gray-900">{formattedDate}</p>
				{/if}
				<div class="flex items-start justify-between gap-4">
					<p class="{pageHeading} tabular-nums">
						<time datetime={startTime}>{startTime}</time>–<time datetime={endTime}>{endTime}</time>
					</p>
					{#if !loading}
						<BookingMenu {id} placement="below" align="right" {onduplicate} {onreschedule} {oncancelbooking} />
					{/if}
				</div>
				{#if serviceLine}
					<p class="text-sm text-gray-700">{serviceLine}</p>
				{/if}
				{#if customerName}
					<p class="flex items-center gap-1 text-sm">
						{#if customerId}
							<UserName id={customerId} name={customerName} />
						{:else}
							<span class="font-semibold text-gray-900">{customerName}</span>
						{/if}
						{#if customerPhone}
							<!-- p-1 makes the 16px icon a 24px target (WCAG 2.5.8). -->
							<!-- eslint-disable svelte/no-navigation-without-resolve -- tel: URI, not app navigation -->
							<a
								href={telHref(customerPhone)}
								class="{link} rounded p-1 focus-visible:outline-2 focus-visible:outline-indigo-600"
								aria-label={phoneLabel}
								title={phoneLabel}
							>
								<Icon name="phone" class="size-4" />
							</a>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{/if}
					</p>
				{/if}
			</div>

			{#if notes}
				<dl class={cardSection}>
					<dt class="text-sm font-semibold text-gray-900">{m.notes()}</dt>
					<dd class="mt-2 text-sm whitespace-pre-line text-gray-700">{notes}</dd>
				</dl>
			{/if}

			{#if where}
				<p class="{cardSection} text-sm text-gray-500">{where}</p>
			{/if}
		</div>

		<div class="{cardActionsStart} max-lg:hidden">
			<button type="button" class={buttonSecondary} onclick={onclose}>{m.close()}</button>
		</div>
	</div>
</section>
