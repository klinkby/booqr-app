// Shared Tailwind class strings from docs/design.md. Reuse these instead of copying class lists into pages.

const labelBase = 'text-sm/6 font-semibold text-gray-900';
export const label = `mb-2 block ${labelBase}`;
// Label beside its control (no bottom margin), e.g. a date input in an inline row.
export const labelInline = labelBase;
export const input =
	'block w-full rounded-lg border-gray-300 px-3 py-1.5 text-base text-gray-900 shadow-xs placeholder:text-gray-400 focus:border-indigo-600 focus:ring-indigo-600 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500 sm:text-sm/6';
export const groupHeading = 'text-xl font-normal tracking-tight text-gray-500';
export const radio = 'size-4 border-gray-300 text-indigo-600 focus:ring-indigo-600';
export const checkbox = `${radio} rounded`;
export const choiceLabel = 'text-sm text-gray-900';
export const link = 'font-semibold text-indigo-600 hover:text-indigo-500';
export const alert = 'rounded-lg bg-red-50 px-4 py-4 text-sm text-red-800';
export const success = 'rounded-lg bg-green-50 px-4 py-4 text-sm text-green-800';
export const sectionHeading = 'text-base font-bold text-gray-900';
export const pageHeading = 'text-xl font-bold tracking-tight text-gray-900';
// Full-width option button inside a divide-y card list (booking flow choice lists).
export const choiceRow =
	'flex w-full items-center gap-4 px-4 py-4 text-left hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600 sm:px-6';
// Overflow ("⋮") menu: trigger button, popup panel (caller adds positioning), and its items.
// Trigger is ≥24×24px (WCAG 2.5.8) and gray-600 so the glyph keeps 4.5:1 on its gray-100 hover.
const ghost =
	'rounded-lg text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600';
export const menuTrigger = `${ghost} px-2 py-1 text-lg leading-none`;
// Icon-only ghost button, e.g. the bottom sheet's close (X). p-1 around a size-5 icon: a 28px target.
export const iconButtonGhost = `${ghost} p-1`;
export const menuPanel = 'z-20 min-w-40 rounded-xl bg-white py-1 shadow-lg ring-1 ring-gray-900/5';
const menuItemBase =
	'block w-full px-3 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600';
export const menuItem = `${menuItemBase} text-gray-900 hover:bg-gray-50`;
export const menuItemCurrent = `${menuItemBase} bg-indigo-50 text-indigo-700`;
export const menuItemDanger = `${menuItemBase} text-red-700 hover:bg-red-50`;
const cardActionsBase = 'flex items-center gap-3 border-t border-gray-900/10 bg-gray-50 px-4 py-4 sm:px-6';
export const cardActions = `${cardActionsBase} justify-end`;
// Left-aligned variant: a read-only panel whose only button is Close (BookingDetails).
export const cardActionsStart = cardActionsBase;
// Full-width message bars inside a card (no rounding; the card clips them).
export const cardAlert = 'bg-red-50 px-4 py-4 text-sm text-red-800 sm:px-6';
export const cardSuccess = 'bg-green-50 px-4 py-4 text-sm text-green-800 sm:px-6';
// Scrolling body of a viewport-capped <dialog> (ConfirmDialog). Chrome makes scrollers keyboard-focusable,
// so it gets the standard focus ring; the stable gutter stops the text reflowing when the scrollbar appears.
export const dialogScroll =
	'min-h-0 overflow-y-auto [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600';
export const card = 'overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-gray-900/5';
export const cardSection = 'px-4 py-4 sm:px-6';
// Plan page detail panel: below `lg` a bottom sheet over the calendar (fixed, at most 60% of the
// viewport, scrolls itself, under the z-50 header); from `lg` up a w-80 column beside it. Focused
// programmatically when it opens (tabindex="-1"), so it draws no focus outline.
export const sidePanel =
	'outline-none lg:w-80 lg:shrink-0 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:max-h-[60dvh] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:rounded-t-2xl max-lg:bg-gray-50 max-lg:px-4 max-lg:pt-4 max-lg:pb-6 max-lg:shadow-[0_-8px_24px_-4px_rgb(0_0_0/0.15)] max-lg:ring-1 max-lg:ring-gray-900/10';
// Calendar event colours (docs/design.md › Calendar).
export const eventBooked = 'bg-indigo-600 text-white';
export const eventFree = 'border-l-4 border-emerald-500 bg-emerald-50 text-emerald-800';
export const eventAppointment = 'border-l-4 border-sky-500 bg-sky-50 text-sky-800';
export const eventPending = 'border border-dashed border-gray-400 bg-gray-100 text-gray-700';
// Added to the event whose details panel is open (the "Selected" colour role).
export const eventSelected = 'ring-2 ring-indigo-600 ring-offset-1';

const button =
	'inline-flex justify-center rounded-lg text-sm font-bold shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryColours =
	'bg-white text-gray-900 ring-1 ring-gray-300 ring-inset hover:bg-gray-50 focus-visible:outline-indigo-600';
export const buttonPrimary = `${button} px-3.5 py-2 bg-indigo-600 text-white hover:bg-indigo-500 focus-visible:outline-indigo-600`;
export const buttonSecondary = `${button} px-3.5 py-2 ${secondaryColours}`;
export const buttonDanger = `${button} px-3.5 py-2 bg-white text-red-700 ring-1 ring-gray-300 ring-inset hover:bg-red-50 focus-visible:outline-red-600`;
// Narrow padding so four time slots fit across a phone screen.
export const buttonSecondaryCompact = `${button} px-2 py-2 ${secondaryColours}`;
export const iconButtonSecondary = `${button} p-2 ${secondaryColours}`;
// Native file picker: the browse button mirrors buttonSecondary (written out with `file:`, as Tailwind can't prefix a
// shared string), the chosen file name follows in body text.
export const fileInput =
	'block w-full text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3.5 file:py-2 file:text-sm file:font-bold file:text-gray-900 file:shadow-xs file:ring-1 file:ring-gray-300 file:ring-inset hover:file:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50';

// `theme` option for @event-calendar/core: adds tokens to the library's own classes.
// Joined button group (e.g. the calendar's « ‹ › »): one rounded outline, shared 1px dividers,
// narrower padding. Children may be buttons or wrappers around one (library custom-button snippets).
export const buttonGroupJoined =
	'isolate [&_button]:rounded-none [&_button]:px-2.5 [&_button]:focus-visible:z-10 [&>:first-child]:rounded-l-lg [&>:first-child_button]:rounded-l-lg [&>:last-child]:rounded-r-lg [&>:last-child_button]:rounded-r-lg [&>:not(:first-child)]:-ml-px';

export const calendarTheme = (theme) => ({
	...theme,
	button: `${theme.button} ${buttonSecondary}`,
	buttonGroup: `${theme.buttonGroup} ${buttonGroupJoined}`,
	// Wrap whole sections, never inside one: on phones the plan's title drops below « ‹ › » Today.
	toolbar: `${theme.toolbar} flex-wrap gap-y-2 [&>*]:shrink-0`,
	title: `${theme.title} ${sectionHeading}`,
	main: `${theme.main} ${card}`,
});
