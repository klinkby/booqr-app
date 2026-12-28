# Reusable Components (`src/lib/components/`)

Import all from `'#lib'`. To add: create `.svelte` in `src/lib/components/` and add
`export { default as Name } from './components/Name.svelte';` to `src/lib/index.js`.

**Exception — `Calendar` and `ListCalendar`** are NOT exported from the `#lib` barrel.
They pull the heavy `@event-calendar/core` dependency (whose CSS side-effect import
defeats tree-shaking across the barrel), so they're lazy-loaded by direct path to keep
them out of the shared bundle:

```js
let Calendar = $state(null);
onMount(async () => {
	Calendar = (await import('#lib/components/Calendar.svelte')).default;
});
```

Render behind `{#if Calendar}` with a `role="status"` fallback. See `/admin/plan`, `/profile` and
`/admin/contacts/[id]/bookings` pages.

### DataTable (`src/lib/components/DataTable.svelte`)

Generic accessible table with optional row actions and pagination. Renders inside a `card` token; header
`bg-gray-50`, divided rows; the paging bar is a `bg-gray-50` footer inside the card with `buttonSecondary` buttons.
Row actions live in a right-aligned "⋮" overflow menu (docs/design.md › Overflow menu): `rowActions`, then Edit, then a
red Delete. Delete opens a `ConfirmDialog` ("Delete {name}?") owned by the table; it awaits `ondelete(row)` with a
spinner and, if the promise rejects, keeps the dialog open showing `apiError(err)`.

| Prop                              | Type                                   | Default      | Description                                                                  |
| --------------------------------- | -------------------------------------- | ------------ | ---------------------------------------------------------------------------- |
| `columns`                         | `Array<{ key, label, hideOnMobile? }>` | required     | `key` maps to row property; `hideOnMobile` hides below `md` breakpoint       |
| `rows`                            | `Array<object>`                        | required     | Data rows                                                                    |
| `hasPreviousPage` / `hasNextPage` | `boolean`                              | `false`      | Enable paging buttons                                                        |
| `onedit`                          | `(row) => void`                        | `undefined`  | Edit menu item; Actions column hidden if no `onedit`/`ondelete`/`rowActions` |
| `ondelete`                        | `(row) => Promise \| void`             | `undefined`  | Called after the user confirms; return the mutation promise                  |
| `rowActions`                      | `snippet(row)`                         | `undefined`  | Extra menu items before Edit: `role="menuitem"` + `menuItem` token           |
| `rowName`                         | `(row) => string`                      | `row.name`   | Name shown in the delete confirmation title                                  |
| `canDelete`                       | `(row) => boolean`                     | `() => true` | Hides the Delete item for rows it returns false for                          |
| `onnextpage` / `onpreviouspage`   | `() => void`                           | `undefined`  | Paging callbacks; nav hidden if both omitted                                 |
| `cellContent`                     | `snippet(column, row)`                 | `undefined`  | Custom cell renderer; falls back to `row[column.key]` when omitted           |
| `caption`                         | `string`                               | `undefined`  | sr-only `<caption>`; pass the page title                                     |

### PaginatedTable (`src/lib/components/PaginatedTable.svelte`)

Wraps `DataTable` with loading, error, and empty states. Loading and empty messages sit in a `card` + `cardSection`
block (`text-sm text-gray-500`); the error uses the `alert` token — render it (not `DataTable` directly) for query-backed
lists. Forwards `columns`, `rows`, `cellContent`, `rowActions`, `rowName`, `canDelete`, `caption`, the paging props, and `onedit`/`ondelete` straight through to
`DataTable`; adds the two state props below. Pairs with `usePagedResourceQuery` (see the root `AGENTS.md`
data-loading section).

| Prop                                   | Type                   | Default     | Description                                                    |
| -------------------------------------- | ---------------------- | ----------- | -------------------------------------------------------------- |
| `columns` / `rows`                     | —                      | `rows=[]`   | Forwarded to `DataTable`                                       |
| `isLoading`                            | `boolean`              | `false`     | Shows a `role="status"` "Loading" message instead of the table |
| `error`                                | `string \| null`       | `null`      | Shows a `role="alert"` error message instead of the table      |
| `hasPreviousPage` / `hasNextPage`      | `boolean`              | `false`     | Forwarded to `DataTable`                                       |
| `onnextpage` / `onpreviouspage`        | `() => void`           | `undefined` | Forwarded to `DataTable`                                       |
| `onedit` / `ondelete`                  | `(row) => void`        | `undefined` | Forwarded to `DataTable`                                       |
| `cellContent`                          | `snippet(column, row)` | `undefined` | Forwarded to `DataTable`                                       |
| `rowActions` / `rowName` / `canDelete` | —                      | —           | Forwarded to `DataTable`                                       |
| `caption`                              | `string`               | `undefined` | sr-only `<caption>`; pass the page title                       |

When not loading and not errored, an empty `rows` renders a "No items found" message; otherwise it renders `DataTable`.

### Form (`src/lib/components/Form.svelte`)

Accessible form wrapper handling submission, errors, and loading state. Children are injected as the fieldset body.

| Prop                    | Type               | Default     | Description                                                                      |
| ----------------------- | ------------------ | ----------- | -------------------------------------------------------------------------------- |
| `legend`                | `string`           | required    | Fieldset label (`sr-only`)                                                       |
| `error`                 | `string \| object` | `null`      | Message or `apiError()` result, via `ErrorMessage` (kept in DOM for `aria-live`) |
| `loading`               | `boolean`          | `false`     | Disables fieldset; shows "Please wait…" on submit button                         |
| `card`                  | `boolean`          | `false`     | Design-manual card: children are `cardSection` divs, `Form` divides them         |
| `submitLabel`           | `string \| null`   | `'Submit'`  | Submit button label; `null` hides it (view-only forms)                           |
| `deleteLabel`           | `string`           | `undefined` | Delete button label; hidden if omitted                                           |
| `onsubmit`              | `(event) => void`  | required    | `preventDefault` called automatically                                            |
| `oncancel` / `ondelete` | `() => void`       | `undefined` | Buttons hidden if omitted; order Cancel, Delete, submit                          |
| `children`              | snippet            | required    | Form fields                                                                      |

### ErrorMessage (`src/lib/components/ErrorMessage.svelte`)

Inline error text for alerts. `error` is a plain string or `apiError(err)`'s `{ message, detail, helpUrl }`. With a
`detail` (the ProblemDetails `detail`), the message (its `title`) renders as `<strong class="font-semibold">` and the
detail as a `block` span on the line below; output stays phrasing content so it fits in a `<p>`. A `helpUrl` (the
ProblemDetails `type`) adds a question-mark-circle (help) icon link, floated right on the last line of text, that opens the problem page in a new tab. The
icon inherits the alert's red text colour; the link's sr-only name is "Error details (opens in a new tab)". Wrap it in
the alert element yourself — `Form`, `PasswordReset` and `PaginatedTable` already do.

### ConfirmDialog (`src/lib/components/ConfirmDialog.svelte`)

Native `<dialog>` confirmation, opened with `showModal()` while `open` is true. Presentational: the parent owns
`open` and runs the action. Escape and Cancel call `oncancel`; Escape is swallowed so `Form`'s document-level Escape
(navigate away) does not fire. Renders a `card` with a `cardSection` heading and message, then a `cardActions` bar.

| Prop           | Type         | Default  | Description                                                     |
| -------------- | ------------ | -------- | --------------------------------------------------------------- |
| `open`         | `boolean`    | required | Shows (`showModal`) or closes the dialog                        |
| `title`        | `string`     | required | Heading; names the dialog (`aria-labelledby`)                   |
| `message`      | `string`     | required | Body text; describes the dialog (`aria-describedby`)            |
| `confirmLabel` | `string`     | required | Confirm button label                                            |
| `loading`      | `boolean`    | `false`  | Disables both buttons; confirm shows "Please wait…"             |
| `danger`       | `boolean`    | `false`  | Confirm button uses `buttonDanger` instead of `buttonPrimary`   |
| `onconfirm`    | `() => void` | required | Confirm button click                                            |
| `oncancel`     | `() => void` | required | Cancel button, or Escape (ignored while `loading`)              |
| `children`     | snippet      | —        | Optional extra content below the message (e.g. a summary table) |

Capped at the viewport height: the heading, message and buttons stay in view and `children` scrolls (`dialogScroll`
token). Focus starts on Cancel.

### RequiredInput (`src/lib/components/RequiredInput.svelte`)

Required text input with the design-manual asterisk. Spreads all props onto the `<input>` (`id`, `name`, `type`,
`autocomplete`…), always sets `required`, and supports `bind:value`. Pair it with a `<label for>`.

### RequiredMark (`src/lib/components/RequiredMark.svelte`)

The `aria-hidden` asterisk span (`text-indigo-400`, absolute right edge). Place it inside a `relative` wrapper beside
an input; `RequiredInput` and `PhoneInput` render it.

### Calendar (`src/lib/components/Calendar.svelte`)

Presentational weekly time grid powered by `@event-calendar/core`. Data in via props, interactions out via callbacks.

| Prop                  | Description                                                           |
| --------------------- | --------------------------------------------------------------------- |
| `events`              | Array of event objects (see format below)                             |
| `date`                | Date to show (ISO string); the view moves when it changes             |
| `onDatesChange(info)` | Week navigation; `{start, end, startStr, endStr, view}`               |
| `onDateClick(info)`   | Slot click; `{date, dateStr, allDay, resource, jsEvent, view}`        |
| `onEventClick(info)`  | Event click; `{event, jsEvent, view}`                                 |
| `onEventResize(info)` | Resize (event needs `durationEditable: true`)                         |
| `onEventDrop(info)`   | Drag (event needs `startEditable: true`)                              |
| `selectedId`          | Id of the event a details panel is open for; ringed (`eventSelected`) |

`selectedEventElement()` (via `bind:this`) returns that event's rendered element, or `null` when it is not in view.

Event shape: `{ id, start, end, title, startEditable?, durationEditable?, backgroundColor?, textColor?, extendedProps? }`.
`start`/`end` accept ISO8601 strings or Date objects.

**Timezone handling**: `@event-calendar/core` ignores `Z`/offsets and treats times as-is. Always convert UTC API
strings to local timezone-free ISO strings before passing to the calendar:

```js
import { DateUtils } from './dateUtils.js';
DateUtils.utcToLocalIso('2026-02-09T08:00:00Z'); // → "2026-02-09T10:00" (local, CET+2)
DateUtils.toLocalDate(new Date()); // → "2026-02-09"
DateUtils.toLocalTime(new Date()); // → "10:00"
```

- **API → Calendar**: `DateUtils.utcToLocalIso()`
- **Calendar → API**: `new Date(localString).toISOString()`
- **Never** `.toISOString().slice()` for form date/time extraction — gives UTC, not local

Config: 6 AM–6 PM default (expandable to midnight), 40px per 30-minute slot, Monday week start, no all-day slot, `p`/`n`/`t` keyboard
shortcuts. On touch screens, swiping left/right on the grid navigates like the ‹ › buttons (`use:swipe` action from `#lib/swipe.js`
calling `cal.next()`/`cal.prev()`, so one week in the week view, one day in the phone day view): a gesture needs ≥50px horizontal
movement dominating the vertical one (`swipeDirection`), swipes starting on an event, the toolbar, or a control are ignored, and a
recognized swipe suppresses the trailing click so `dateClick` doesn't fire. The toolbar is « ‹ › » Today, the arrows one joined group (`buttonGroupJoined`, via `calendarTheme`); the toolbar
wraps whole sections, so on phones the title moves below. « » are our own buttons (rendered through the library's
`customButtonPrevSkip` / `customButtonNextSkip` snippets, since its `customButtons` get no accessible name) that jump
28 days in the week view ("4 weeks back/forward") and 7 days in the phone day view ("1 week back/forward"), via
`DateUtils.addDays`. Event colours come from the `ui.js` event tokens passed as `classNames` (docs/design.md › Calendar). An event with
`extendedProps.hasNotes` gets a `sky-600` (i) icon in its top-right corner (title and sr-only text `m.notes()`); it is
not a separate control, so clicking the event reaches `onEventClick`.

### VacancyForm (`src/lib/components/VacancyForm.svelte`)

Side-panel form for creating and viewing vacancies. Uses `$bindable` props (Svelte 5 two-way binding).
Renders a section heading above a `<Form card>`; the parent sets the panel width.

| Prop                        | Type                       | Default        | Description                                             |
| --------------------------- | -------------------------- | -------------- | ------------------------------------------------------- |
| `mode`                      | `string`                   | `'create'`     | `'create'` or `'view'` (read-only, all fields disabled) |
| `date`                      | `string`                   | `''`           | `YYYY-MM-DD`; displayed as formatted read-only text     |
| `startTime` / `endTime`     | `string` (bindable)        | `''`           | `HH:mm`, 5-minute step                                  |
| `locationId` / `employeeId` | `string` (bindable)        | `''`           | Selected IDs                                            |
| `locations`                 | `Array<{id, name}>`        | `[]`           | —                                                       |
| `employees`                 | `Array<{id, name, email}>` | `[]`           | —                                                       |
| `error` / `loading`         | —                          | `null`/`false` | Error message; loading state                            |
| `onsubmit` / `oncancel`     | callbacks                  | required       | Submit (not called in view mode) / cancel               |
| `ondelete`                  | `() => void`               | `undefined`    | Shown only in view mode                                 |

In view mode the action bar is Cancel, then Delete; there is no submit button. Validates end > start. Panel: `lg:sticky lg:top-20` (clears the sticky header); below `lg` the parent shows it in a bottom sheet (`sidePanel`).

### BookingDetails (`src/lib/components/BookingDetails.svelte`)

Read-only side panel for a booking (an appointment on the plan calendar), written as text, not form controls: a
`<section>` named by its "Appointment details" heading, then a `card` with `divide-y` sections. First: the long date
(`text-sm text-gray-900`), the time range (`pageHeading`, `tabular-nums`, two `<time>` elements) with the
`BookingMenu` beside it (opens below, right-aligned; its actions are about the slot), then "service · duration" and the
customer's name linking to `/admin/contacts/{customerId}` (`UserName`), followed by a phone-icon `tel:` link (`telHref`;
accessible name and title "Phone +45 12345678") when there is a phone number. Second, only with notes: a `<dl>` "Notes"
term and the notes (`whitespace-pre-line`). Third: "location · employee" in `text-sm text-gray-500`. The email and the
number itself are not shown; they are on the contact page. Close (labelled Close, not Cancel, so it can't be mistaken
for Cancel booking; Escape does the same): from `lg` up a button on the left of the action bar (`cardActionsStart`);
below `lg`, where the panel is a bottom sheet, an X icon button (`iconButtonGhost`, accessible name "Close") right of the
heading, and the action bar is hidden. Only one is displayed at a time. Parent sets the panel width; like `VacancyForm` it is sticky only from `lg` up.

| Prop                                               | Type               | Default        | Description                                                  |
| -------------------------------------------------- | ------------------ | -------------- | ------------------------------------------------------------ |
| `id`                                               | `string \| number` | required       | Booking id; names the menu                                   |
| `date` / `startTime` / `endTime`                   | `string`           | `''`           | `YYYY-MM-DD` / `HH:mm` local                                 |
| `serviceName` / `notes`                            | `string`           | `''`           | Shown as-is; the notes section is omitted when empty         |
| `duration`                                         | `string`           | `''`           | Formatted (`DateUtils.formatMinutes`), after the service     |
| `customerPhone`                                    | `string`           | `''`           | API value; adds the `tel:` icon link after the name          |
| `customerId` / `customerName`                      | `string`           | `''`           | Name links to the contact; plain text without an id          |
| `locationName` / `employeeName`                    | `string`           | `''`           | Muted bottom line; missing parts are dropped                 |
| `error` / `loading`                                | —                  | `null`/`false` | `apiError()` result in a `cardAlert`; loading hides the menu |
| `onclose`                                          | `() => void`       | required       | Close button or Escape                                       |
| `onduplicate` / `onreschedule` / `oncancelbooking` | `() => void`       | `undefined`    | Forwarded to `BookingMenu`                                   |

### BookingMenu (`src/lib/components/BookingMenu.svelte`)

The booking "⋮" overflow menu (docs/design.md › Overflow menu): Duplicate, then Reschedule and a red Cancel booking when
`manageable`. Owns its open state; opening one closes any other (capture-phase outside click). Escape closes it and
returns focus to the trigger without reaching document-level Escape handlers. Used by `ListCalendar` rows and
`BookingDetails`.

| Prop                                               | Type                 | Default   | Description                                   |
| -------------------------------------------------- | -------------------- | --------- | --------------------------------------------- |
| `id`                                               | `string \| number`   | required  | Unique per page; popup id `booking-menu-{id}` |
| `manageable`                                       | `boolean`            | `true`    | `false` leaves only Duplicate                 |
| `placement`                                        | `'below' \| 'above'` | `'below'` | Popup side relative to the trigger            |
| `align`                                            | `'right' \| 'left'`  | `'right'` | Popup edge aligned with the trigger's edge    |
| `onduplicate` / `onreschedule` / `oncancelbooking` | `() => void`         | —         | Item callbacks; the menu closes first         |

Build the wizard URLs for Duplicate/Reschedule with `duplicateBookingPath` / `rescheduleBookingPath` from
`#lib/bookingWizard.js` (the latter stores the one-time rebook nonce).

### ListCalendar (`src/lib/components/ListCalendar.svelte`)

Year list of bookings (`listYear`), lazy-loaded (see the barrel exception above). Each row is
"**time service** (employee) @ location" plus a `BookingMenu`; the toolbar has year prev/next (capped to years that
hold bookings) and a primary Book button. Build `events` with `toBookingEvents` (`#lib/bookingEvents.js`) and
`useBookingLookups()`; the caller decides `extendedProps.manageable`. Used by `/profile` and
`/admin/contacts/[id]/bookings`.

| Prop                                                 | Type              | Default          | Description                                       |
| ---------------------------------------------------- | ----------------- | ---------------- | ------------------------------------------------- |
| `events`                                             | `Array`           | `[]`             | `toBookingEvents()` output                        |
| `emptyMessage`                                       | `string`          | `m.noBookings()` | Empty-state text; read once at construction       |
| `onBookNew`                                          | `() => void`      | `undefined`      | Toolbar Book button                               |
| `onDuplicateEvent` / `onMoveEvent` / `onCancelEvent` | `(event) => void` | `undefined`      | Row menu: Duplicate / Reschedule / Cancel booking |
| `onEventClick`                                       | `(info) => void`  | `undefined`      | Only if set do rows become clickable              |
| `eventHref`                                          | `(event) => url`  | `undefined`      | Links each row's time + service (resolved URL)    |
| `onDatesChange`                                      | `(info) => void`  | `undefined`      | Library `datesSet` callback                       |

### Customer booking wizard components

Presentational, no API imports; route pages own each step's `<h1>` and focus management. Selection buttons use
`onclick`/callback props, not `<a href>` — the app is SPA-only (`ssr = false`), so progressive enhancement doesn't
apply.

| Component        | Props                                                                                                                         | Notes                                                                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ServiceList`    | `services: Array<{id,name,duration,description}>`, `onselect`                                                                 | Duration via `DateUtils.formatDuration()` — never raw seconds                                                                                                                                                                                |
| `ChoiceList`     | `options: Array<{id,primary,secondary?}>`, `onselect`, `emptyMessage?`                                                        | Shared by "Where?" and "With whom?" steps                                                                                                                                                                                                    |
| `MonthPicker`    | `days: Array<{date,dayOfMonth,inMonth,available,isPast,level}>`, `selectedDate` (`YYYY-MM-DD`, default `null`), `onSelectDay` | `<table>` grid; unavailable/past days are real `<button disabled>`; `level` (`low`/`high`) picks the traffic-light colour; the `selectedDate` button gets `aria-pressed="true"` and a thick indigo ring; `low` adds sr-only "Few times left" |
| `TimeSlotList`   | `slots: Array<{vacancyId,startTime,endTime,...}>`, `onSelectSlot`                                                             | `startTime`/`endTime` are local `Date` objects; "No available times" when empty                                                                                                                                                              |
| `BookingSummary` | `items: string[]`                                                                                                             | Breadcrumb, pre-formatted segments joined with " · "                                                                                                                                                                                         |

`ServiceList` and `ChoiceList` render one `card` holding a `divide-y` list of `choiceRow` buttons.

### NavBar (`src/lib/components/NavBar.svelte`)

Responsive sticky header with brand, nav links, hamburger on mobile, and optional Sign out button. The brand link shows the app icon (`#lib/assets/favicon.svg`, decorative `alt=""`) before the tenant name. The page title is
rendered by the root layout (`<h1>` in `<main>`), not by the header.

| Prop            | Type                                   | Default     |
| --------------- | -------------------------------------- | ----------- |
| `links`         | `Array<{ name, href, icon?, count? }>` | `[]`        |
| `settingsLinks` | `Array<{ name, href }>`                | `[]`        |
| `brandName`     | `string`                               | `'App'`     |
| `onlogout`      | `() => void`                           | `undefined` |
| `helpUrl`       | `string`                               | `undefined` |

`settingsLinks` (the root layout passes the admin-only pages) adds a gear disclosure button after the links; below `md`
they are a flat group in the hamburger menu, between dividers, with no visible heading (named via `aria-label`). Nothing is drawn when empty.

`helpUrl` (the root layout passes `guideUrl(page.url, …)`) adds a question-mark-circle help link at the right of the bar, shown at every width (rightmost from `md` up; below `md` the menu button, or the lone Sign in link, sits to its right), opening the user guide section in a new tab.

A link may set an optional `icon` key (currently `'signIn'`, an `Icon` name); NavBar draws it before the label. A link may also set an optional `count` (number): above zero it shows a badge plus sr-only "N new today" text, and the phone menu button gets a dot. The
header has `id="site-header"`, which `bottomSheet` measures.

### Icon (`src/lib/components/Icon.svelte`)

The app's inline Heroicons (outline, 24×24), always `aria-hidden`: the surrounding control carries the accessible name.
Props: `name` (key of its `PATHS` map: `signIn`, `signOut`, `help`, `info`, `menu`, `close`, `phone`,
`settings`, `download`, `chevronDoubleLeft`, `chevronDoubleRight`), `class` (size, default `size-4`), `strokeWidth` (default 1.5). Add a
path there instead of pasting another `<svg>`.

### Bottom sheet (`src/lib/bottomSheet.js`)

`use:bottomSheet={{ key, target }}` on a `sidePanel` element (with `tabindex="-1"`). Below `lg`, where the token makes it
a bottom sheet, opening it focuses it, pads the page by its height, and centres `target()` between `#site-header` and the
sheet, re-centring as the sheet grows until the user scrolls. A new `key` starts over. Used by `/admin/plan` with
`Calendar.selectedEventElement`.

With a single link and no `onlogout` (signed out: just Sign in), mobile shows that link as a `buttonSecondary`
instead of the hamburger.

Active link: exact match for `/`, `startsWith` for all other routes. Typical usage:

```svelte
let links = $derived([
  { name: 'Home', href: '/' },
  ...(auth.isEmployee ? [{ name: 'Calendar', href: '/admin/calendar' }] : []),
  ...(auth.isLoggedIn ? [{ name: 'My Profile', href: '/profile' }] : [{ name: 'Login', href: '/login' }]),
]);
<NavBar brandName="Booqr" {links} onlogout={auth.isLoggedIn ? handleLogout : undefined} />
```

### PasswordReset (`src/lib/components/PasswordReset.svelte`)

Presentational password reset email request form, rendered as a `card`. Parent owns all state and API logic.

| Prop                | Type             | Default  |
| ------------------- | ---------------- | -------- |
| `email` (bindable)  | `string`         | `''`     |
| `error` / `message` | `string \| null` | `null`   |
| `loading`           | `boolean`        | `false`  |
| `onsubmit`          | `() => void`     | required |

Error/success kept in DOM with `class:hidden` for reliable `aria-live` announcements.

### PhoneInput (`src/lib/components/PhoneInput.svelte`)

Presentational phone-number field: a calling-code `<select>` (Nordics, Benelux, Germany, Poland, Baltics; flag + code options; country
name on hover via `Intl.DisplayNames`) plus a digits-only `type="tel"` input. The API stores one numeric string, so the
component decodes `value` into code + number and encodes it back (`src/lib/phone.js`, unit-tested). A value with an
unrecognised prefix is shown under the default code (+45) and left untouched until the user edits it. Used by `ContactFields`.
The field is always required: the number input carries `required` and the `RequiredMark` asterisk, so `value` is never
blank on submit and callers send it to the API as-is.

| Prop               | Type     | Default | Description                                               |
| ------------------ | -------- | ------- | --------------------------------------------------------- |
| `value` (bindable) | `string` | `''`    | Calling code + number, e.g. `4512345678`; `''` when blank |

Renders `id="phone"`/`name="phone"` (number) and `id="phoneCountry"` — render at most one per page.

### ContactFields (`src/lib/components/ContactFields.svelte`)

Presentational required contact fields: name (`RequiredInput`, `id="name"`), then `children` (the form's email field),
then `PhoneInput`. Field order everywhere: name, email, phone. No
wrapper styling — place it inside the form's `space-y-4` section. No API calls; parents own loading and saving. Used by
the profile form, the admin contact form (create and edit) and `SignUpForm`. Render at most one per
page (fixed `id`s).

| Prop               | Type     | Default | Description                                              |
| ------------------ | -------- | ------- | -------------------------------------------------------- |
| `name` (bindable)  | `string` | `''`    | Contact name                                             |
| `phone` (bindable) | `string` | `''`    | Calling code + number (see above)                        |
| `children`         | snippet  | —       | Rendered between name and phone (the form's email field) |

### SignUpForm (`src/lib/components/SignUpForm.svelte`)

Presentational sign-up card (email, `ContactFields` name + phone, accept-terms checkbox). Props: `email`, `name`, `phone`
(all bindable), `error`, `loading`, `onsubmit`.
Shared by `/login` and the booking confirm auth gate; parents own the API call.

### Password Validation

```js
/^(?=(.*[0-9]))(?=.*[!@#$%^&*()\[\]{}\-_+=~`|:;"'<>,./?])(?=.*[a-z])(?=(.*[A-Z])).{8,}$/;
```

Min 8 chars, one uppercase, one lowercase, one digit, one special character.
