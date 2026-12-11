<script>
	import { Calendar, Interaction, TimeGrid } from '@event-calendar/core';
	import { untrack } from 'svelte';
	import './calendar.css';
	import { m } from '#lib/paraglide/messages.js';
	import { buttonSecondary, calendarTheme } from '#lib/ui.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	let {
		events = [],
		date = undefined, // shown date (ISO); the view moves when it changes, defaults to today
		onDatesChange = undefined,
		onDateClick = undefined,
		onEventClick = undefined,
		onEventResize = undefined,
		onEventDrop = undefined,
	} = $props();

	let cal;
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
	const buttonTextFor = (narrow) => ({
		prev: narrow ? m.previous() : m.calendarPreviousWeek(),
		next: narrow ? m.next() : m.calendarNextWeek(),
		today: m.calendarToday(),
	});

	$effect(() => {
		if (cal) cal.setOption('events', events);
	});

	$effect(() => {
		if (cal && date) cal.setOption('date', new Date(date));
	});

	$effect(() => {
		const onChange = (e) => {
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
			start: 'prev,next today',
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

<Calendar bind:this={cal} {options} plugins={[TimeGrid, Interaction]} {eventContent} />

{#snippet eventContent(info)}
	<!-- Mirrors the library's default time + title, plus a notes indicator when
	     extendedProps.hasNotes. The whole event is the library's role="button"
	     (eventClick), so the icon is not a nested control: clicking anywhere on
	     the event reaches onEventClick. The title attribute gives the hover hint. -->
	{#if info.event.extendedProps?.hasNotes}
		<span title={m.notes()} class="absolute top-0.5 right-0.5 text-sky-600">
			<svg
				class="size-4"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				viewBox="0 0 24 24"
				aria-hidden="true"
			>
				<path
					d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z"
				/>
			</svg>
			<span class="sr-only">{m.notes()}</span>
		</span>
	{/if}
	<!-- pr-4 keeps the time clear of the icon in the top-right corner. -->
	{#if info.timeText}<time class="ec-event-time" class:pr-4={info.event.extendedProps?.hasNotes}>
			{info.timeText}
		</time>{/if}
	<h4 class="ec-event-title">{info.event.title}</h4>
{/snippet}

{#if slotMaxTime !== '24:00:00'}
	<div class="mt-4 flex justify-end">
		<button type="button" onclick={expandCalendar} class={buttonSecondary}>
			{m.calendarExtendHours()}
		</button>
	</div>
{/if}
