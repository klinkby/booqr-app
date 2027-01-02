/**
 * Central registry of svelte-query keys — the single source of truth so a
 * query and its invalidation can never silently drift via a typo (the #1
 * scaling hazard once this pattern is copied across routes).
 *
 * One entry per resource. Convention:
 *   - `all`: the resource prefix array; pass to `invalidateQueries` to match
 *     every cached variant of the resource by prefix (coarse invalidation).
 *   - factory fns (e.g. `range`, `detail`): extend `all` with parameters so
 *     each variant caches separately while still sharing the `all` prefix.
 *
 * Template: when adding a new query-backed resource, add its block here first,
 * then reference these keys from the route-local `use<Resource>` hook.
 */
export const queryKeys = {
	statistics: {
		// StatisticsService.getTodayStatistics → /api/statistics/today (staff only):
		// the NavBar counters.
		all: ['statistics'],
		today: (expiresAt) => [...queryKeys.statistics.all, expiresAt],
		// StatisticsService.getOverviewStatistics → /api/statistics/overview (admin only):
		// the admin overview page. Fetched fresh on every page open (staleTime: 0).
		overview: ['statistics', 'overview'],
	},
	settings: {
		// SettingsService.getSettings → /api/settings: one object, not a collection. Read by the
		// booking flow and the Advanced page (see settings.svelte.js); saving invalidates it.
		all: ['settings'],
	},
	tenant: {
		// fetchTenantBranding → /api/my-tenant; fetched imperatively by the boot
		// kickoff (src/routes/bootstrap.js, fetchQuery) for retry/backoff, then copied into the
		// `tenant` singleton, which stays the source of truth.
		all: ['tenant'],
	},
	vacancies: {
		all: ['vacancies'],
		range: (from, to) => [...queryKeys.vacancies.all, from, to],
		// Anchor month ('YYYY-MM') for the customer booking wizard's availability
		// hook. The hook fetches a wider horizon around the anchor (see
		// bookingData.svelte.js) but keys the cache on the anchor alone, so
		// paging the month grid one step at a time doesn't refetch the whole
		// overlapping window twice.
		month: (serviceId, anchorMonth) => [...queryKeys.vacancies.all, 'month', serviceId, anchorMonth],
	},
	bookings: {
		all: ['bookings'],
		// A user's full my-bookings set (fetched without query params; filtered
		// and paged client-side by the profile calendar).
		byUser: (userId) => [...queryKeys.bookings.all, userId],
		// A user's my-bookings scoped to a week range (admin plan overlay).
		userRange: (userId, from, to) => [...queryKeys.bookings.all, userId, from, to],
		// A user's upcoming bookings (from now), all pages — staff contact view.
		upcomingByUser: (userId) => [...queryKeys.bookings.all, userId, 'upcoming'],
	},
	locations: {
		all: ['locations'],
		paged: ['locations', 'paged'],
	},
	services: {
		all: ['services'],
	},
	employees: {
		// EmployeeService.getEmployees() → /api/employees — distinct endpoint and
		// id-space from UserService; used only for booking-calendar display on `/`.
		// NOT invalidated by user mutations (separate resource).
		all: ['employees'],
	},
	activities: {
		// ActivityService.getActivities → /api/activities (admin only); keyed on
		// the FromTime ISO string so each picked date caches separately.
		all: ['activities'],
		paged: (fromTime) => [...queryKeys.activities.all, 'paged', fromTime],
	},
	users: {
		// Every UserService.getUsers / getUserById-derived view lives under this
		// prefix so a single coarse invalidate(`users.all`) refreshes them all:
		// the contacts list, the employee-filtered roster, and the profile.
		all: ['users'],
		detail: (id) => [...queryKeys.users.all, id],
		// `k` (name) and `roles` (array) vary per contacts-filter state; each
		// combination caches separately while still sharing the `all` prefix.
		paged: (k, roles) => [...queryKeys.users.all, 'paged', k ?? null, roles ?? null],
		// Batch lookup via /api/users?Id=1&Id=2. Callers pass a sorted, de-duplicated
		// id list so the same set always maps to the same cache entry.
		byIds: (ids) => [...queryKeys.users.all, 'byIds', ids],
		// UserService.getUsers(role='Employee') → /api/users?Role=Employee.
		// IDs match user IDs stored in services.employees / vacancy.employeeId.
		employees: ['users', 'employees'],
	},
};
