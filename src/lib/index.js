// place files you want to import through the `#lib` alias in this folder.
export { auth } from './auth.svelte.js';
export { apiError, apiErrorDetail, apiErrorHelpUrl, apiErrorMessage } from './apiErrorMessage.js';
export { default as ErrorMessage } from './components/ErrorMessage.svelte';
export { default as DataTable } from './components/DataTable.svelte';
export { default as PaginatedTable } from './components/PaginatedTable.svelte';
export { default as Form } from './components/Form.svelte';
export { default as LimitedTextarea } from './components/LimitedTextarea.svelte';
export { default as ContactFields } from './components/ContactFields.svelte';
export { default as PhoneInput } from './components/PhoneInput.svelte';
export { default as ConfirmDialog } from './components/ConfirmDialog.svelte';
// Calendar and ListCalendar are intentionally NOT re-exported here: they pull the
// heavy `@event-calendar/core` dependency (with a CSS side-effect import that defeats
// tree-shaking across this barrel). Import them lazily by direct path instead —
// `await import('#lib/components/Calendar.svelte')` — so they split into their own
// chunk and stay out of the shared bundle. See /admin/plan and /profile pages.
export { default as VacancyForm } from './components/VacancyForm.svelte';
export { default as BookingDetails } from './components/BookingDetails.svelte';
export { default as BookingMenu } from './components/BookingMenu.svelte';
export { default as PasswordReset } from './components/PasswordReset.svelte';
export { default as NavBar } from './components/NavBar.svelte';
export { default as UserName } from './components/UserName.svelte';
export { default as Icon } from './components/Icon.svelte';
export { default as ServiceList } from './components/ServiceList.svelte';
export { default as ChoiceList } from './components/ChoiceList.svelte';
export { default as MonthPicker } from './components/MonthPicker.svelte';
export { default as TimeSlotList } from './components/TimeSlotList.svelte';
export { default as BookingSummary } from './components/BookingSummary.svelte';
export { default as RequiredInput } from './components/RequiredInput.svelte';
export { default as RequiredMark } from './components/RequiredMark.svelte';
export { default as LanguageToggle } from './components/LanguageToggle.svelte';
export { locale } from './locale.svelte.js';
export { tenant, hostCategory, MARKETING_URL } from './tenant.svelte.js';
export { guideUrl } from './guideUrl.js';
export { default as SignUpForm } from './components/SignUpForm.svelte';
