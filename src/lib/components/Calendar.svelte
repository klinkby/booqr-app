<script>
	import { Calendar, Interaction, TimeGrid } from '@event-calendar/core';
	import { untrack } from 'svelte';
	import './calendar.css';
	import { m } from '#lib/paraglide/messages.js';
	import { buttonSecondary, calendarTheme, eventSelected } from '#lib/ui.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { DateUtils } from '#lib/dateUtils.js';
	import { swipe } from '#lib/swipe.js';
	import Icon from './Icon.svelte';

	let {
		events = [],
		date = undefined, // shown date (ISO); the view moves when it changes, defaults to today
		selectedId = null, // id of the event a details panel is open for: ringed (eventSelected)
		onDatesChange = undefined,
		onDateClick = undefined,
		onEventClick = undefined,
		onEventResize = undefined,
		onEventDrop = undefined,
	} = $props();

	let cal;
	let rootEl;
	let slotMaxTime = $state('18:00:00');

	// Read once at init: switching language reloads the SPA (see AGENTS.md), so
	// the locale never changes within a component instance's lifetime.
	const locale = getLocale();
	// Danish uses 24-hour time; English uses 12-hour.
	const hour12 = locale !== 'da';

	// Below Tailwind's `sm` breakpoint (640px) the week grid is unreadable, so show a
	// single day and swap the week-based button labels for day-based ones.
	const narrowQuery = window.matchMedia('(max-width: 639.98px)');
	// Phones get a single day; a 7-column week is unreadable below `sm`.
	const viewFor = (narrow) => (narrow ? 'timeGridDay' : 'timeGridWeek');
	// « » skip four weeks in the week view, one week in the phone day view.
	let narrow = $state(narrowQuery.matches);
	const skipStep = $derived(
		narrow
			? { days: 7, back: m.calendarBack1Week(), forward: m.calendarForward1Week() }
			: { days: 28, back: m.calendarBack4Weeks(), forward: m.calendarForward4Weeks() },
	);

	function skip(direction) {
		if (cal) cal.setOption('date', DateUtils.addDays(cal.getOption('date'), direction * skipStep.days));
	}

	const isSelected = (event) => selectedId != null && String(event.id) === String(selectedId);

	/** The rendered element of the `selectedId` event, if it is in view (e.g. to scroll it clear of a sheet). */
	export function selectedEventElement() {
		return rootEl?.querySelector('[data-selected]')?.closest('.ec-event') ?? null;
	}

	const buttonTextFor = (narrow) => ({
		prev: narrow ? m.previous() : m.calendarPreviousWeek(),
		next: narrow ? m.next() : m.calendarNextWeek(),
		today: m.calendarToday(),
	});

	$effect(() => {
		if (cal)
			cal.setOption(
				'events',
				events.map((e) => (isSelected(e) ? { ...e, classNames: `${e.classNames ?? ''} ${eventSelected}` } : e)),
			);
	});

	$effect(() => {
		if (cal && date) cal.setOption('date', new Date(date));
	});

	$effect(() => {
		const onChange = (e) => {
			narrow = e.matches;
			if (!cal) return;
			cal.setOption('view', viewFor(e.matches));
			cal.setOption('buttonText', buttonTextFor(e.matches));
		};
		narrowQuery.addEventListener('change', onChange);
		return () => narrowQuery.removeEventListener('change', onChange);
	});

	$effect(() => {
		if (cal) cal.setOption('slotMaxTime', slotMaxTime);
	});

	function expandCalendar() {
		const currentHour = parseInt(slotMaxTime.split(':')[0]);
		const newHour = currentHour + 6;
		if (newHour < 24) {
			slotMaxTime = `${newHour.toString().padStart(2, '0')}:00:00`;
		} else if (currentHour < 24) {
			slotMaxTime = '24:00:00';
		}
	}

	function handleKeydown(e) {
		if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const key = e.key.toLowerCase();
		if (key === 'p') cal?.prev();
		if (key === 'n') cal?.next();
		if (key === 't') cal?.setOption('date', new Date());
	}

	// Swipe left/right on the grid navigates like the ‹ › toolbar buttons (and p/n).
	function handleSwipe(direction) {
		if (direction < 0) cal?.next();
		else cal?.prev();
	}

	const options = {
		// Opens on `date` (the effect above only moves it later), so a first
		// `datesSet` for today never races a deep-linked week.
		...untrack(() => date && { date: new Date(date) }),
		view: viewFor(narrowQuery.matches),
		theme: calendarTheme,
		firstDay: 1,
		allDaySlot: false,
		nowIndicator: true,
		slotMinTime: '06:00:00',
		slotMaxTime: '18:00:00',
		// 40px per 30-minute slot (library default 24px): a 45-minute event fits
		// its time plus two lines of title, and a 15-minute one a single line.
		slotHeight: 40,
		// Localizes day headers and the title; 24h vs 12h drives the axis hour
		// labels (slotLabelFormat) and event times (eventTimeFormat).
		locale,
		slotLabelFormat: { hour: '2-digit', minute: '2-digit', hour12 },
		eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12 },
		headerToolbar: {
			start: 'prevSkip,prev,next,nextSkip today',
			center: 'title',
			end: '',
		},
		buttonText: buttonTextFor(narrowQuery.matches),
		datesSet: (info) => onDatesChange?.(info),
		dateClick: (info) => onDateClick?.(info),
		eventClick: (info) => onEventClick?.(info),
		eventResize: (info) => onEventResize?.(info),
		eventDrop: (info) => onEventDrop?.(info),
	};
</script>

<svelte:window onkeydown={handleKeydown} />

<div bind:this={rootEl} use:swipe={handleSwipe}>
	<Calendar
		bind:this={cal}
		{options}
		plugins={[TimeGrid, Interaction]}
		{eventContent}
		customButtonPrevSkip={skipButtonPrev}
		customButtonNextSkip={skipButtonNext}
	/>

	<!-- « » toolbar buttons. The library's own customButtons render without an
     accessible name, so these are our buttons, rendered via its snippet slots. -->
	{#snippet skipButtonPrev()}
		{@render skipButton(-1, skipStep.back, 'chevronDoubleLeft')}
	{/snippet}

	{#snippet skipButtonNext()}
		{@render skipButton(1, skipStep.forward, 'chevronDoubleRight')}
	{/snippet}

	{#snippet skipButton(direction, label, icon)}
		<button
			type="button"
			class="ec-button {buttonSecondary} flex h-full items-center"
			aria-label={label}
			title={label}
			onclick={() => skip(direction)}
		>
			<Icon name={icon} class="block size-4" strokeWidth={2} />
		</button>
	{/snippet}

	{#snippet eventContent(info)}
		<!-- Mirrors the library's default time + title, plus a notes indicator when
	     extendedProps.hasNotes. The whole event is the library's role="button"
	     (eventClick), so the icon is not a nested control: clicking anywhere on
	     the event reaches onEventClick. The title attribute gives the hover hint. -->
		{#if info.event.extendedProps?.hasNotes}
			<span title={m.notes()} class="absolute top-0.5 right-0.5 text-sky-600">
				<Icon name="info" />
				<span class="sr-only">{m.notes()}</span>
			</span>
		{/if}
		<!-- pr-4 keeps the time clear of the icon in the top-right corner. -->
		{#if info.timeText}<time class="ec-event-time" class:pr-4={info.event.extendedProps?.hasNotes}>
				{info.timeText}
			</time>{/if}
		<!-- data-selected lets selectedEventElement() find the selected event's element. -->
		<h4 class="ec-event-title" data-selected={isSelected(info.event) || undefined}>{info.event.title}</h4>
	{/snippet}

	{#if slotMaxTime !== '24:00:00'}
		<div class="mt-4 flex justify-end">
			<button type="button" onclick={expandCalendar} class={buttonSecondary}>
				{m.calendarExtendHours()}
			</button>
		</div>
	{/if}
</div>
