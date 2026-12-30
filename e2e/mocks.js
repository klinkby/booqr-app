/**
 * Shared Playwright API mocks for tests that don't hit a real backend.
 * Call setupApiMocks(page) in beforeEach for offline/unit-style tests.
 * Call setupAuthToken(page) to inject a fake Employee JWT via initScript (setupAdminToken for Admin,
 * setupCustomerToken for Customer).
 */

// Unsigned fake JWT; the app reads only sub, role and exp. Same user (sub "1") for every role.
const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const fakeJwt = (role) => `${b64({ alg: 'none' })}.${b64({ sub: '1', role, exp: 2770479280 })}.fake`;

export const FAKE_TOKEN = fakeJwt('Employee');
export const ADMIN_TOKEN = fakeJwt('Admin');
export const CUSTOMER_TOKEN = fakeJwt('Customer');

export const LOCATIONS = [
	{ id: 1, name: 'Location A', address1: '1 Main Street', city: 'Springfield' },
	{ id: 2, name: 'Location B', address1: '2 Side Street', city: 'Springfield' },
];

export const EMPLOYEES = [
	{ id: 'emp1', name: 'Employee One', email: 'emp1@example.com', role: 'Employee' },
	{ id: 'emp2', name: 'Employee Two', email: 'emp2@example.com', role: 'Employee' },
];

// Single-employee service: the customer booking wizard's "With whom?" step
// (step 3) is skipped by default, while "Where?" (step 2) still shows since
// LOCATIONS above has more than one entry — exercising both the shown and
// skipped variants of the same skip-logic in the same default mock setup.
export const SERVICES = [
	{ id: 'svc1', name: 'Haircut', duration: '00:30:00', description: 'A classic haircut.', employees: ['emp1'] },
];

/** Returns ISO strings for vacancies that fall in the current calendar week. */
function currentWeekVacancies() {
	const today = new Date();
	const day = today.getDay(); // 0=Sun … 6=Sat
	const daysFromMonday = day === 0 ? 6 : day - 1;

	const monday = new Date(today);
	monday.setDate(today.getDate() - daysFromMonday);

	// Use local setHours so DateUtils.utcToLocalIso round-trips to the same time
	function makeTime(daysOffset, hours) {
		const d = new Date(monday);
		d.setDate(monday.getDate() + daysOffset);
		d.setHours(hours, 0, 0, 0);
		return d.toISOString();
	}

	return [
		{
			id: '1',
			startTime: makeTime(1, 10),
			endTime: makeTime(1, 11),
			employeeId: 'emp1',
			locationId: 1,
			bookingId: null,
		},
		{
			id: '2',
			startTime: makeTime(2, 14),
			endTime: makeTime(2, 15),
			employeeId: 'emp2',
			locationId: 2,
			bookingId: 'booking123',
		},
	];
}

/**
 * Returns MyBooking objects for profile page display, dated relative to now so
 * the profile page's 24-hour management cutoff is exercised deterministically:
 *   - two bookings comfortably in the future (>24h) — each shows its overflow
 *     menu, giving two manageable rows (the earlier one anchors the Danish
 *     "onsdag" / "10.00" checks and sits above the other for the z-index test);
 *   - one booking ~2 hours from now (<24h) — its overflow menu is hidden.
 * All fall in the current year so the listYear view renders them.
 */
function currentMonthBookings() {
	const now = new Date();

	// First manageable booking: next Wednesday (≥3 days out, always >24h) at 10:00.
	const future1 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0, 0);
	future1.setDate(future1.getDate() + 3);
	while (future1.getDay() !== 3 /* Wednesday */) {
		future1.setDate(future1.getDate() + 1);
	}
	// The profile list is a year-scoped `listYear` view, so both future bookings
	// must stay in `now`'s year — otherwise they vanish from the initial view and
	// the row-count / kebab-index assertions break. Near year-end the forward
	// Wednesday rolls into January, so step the pair back one whole week at a time
	// (preserving the Wednesday weekday) until the *second* booking is still
	// in-year and both remain comfortably >24h out. (Dec 30–31 is the one
	// irreducible gap — year-end leaves no room for two in-year >24h bookings;
	// the booking-menu row-count tests can't hold on those two days.)
	while (true) {
		const f2 = new Date(future1.getTime());
		f2.setDate(f2.getDate() + 1);
		const inYear = f2.getFullYear() === now.getFullYear();
		const over24h = future1.getTime() - now.getTime() >= 24 * 60 * 60 * 1000;
		if (inYear && over24h) break;
		if (!over24h) break; // can't go earlier without dropping under the cutoff
		future1.setDate(future1.getDate() - 7); // shift back a week, stay on Wednesday
	}
	// Second manageable booking: the following day at 14:00 (still >24h, same year).
	const future2 = new Date(future1.getTime());
	future2.setDate(future2.getDate() + 1);
	future2.setHours(14, 0, 0, 0);

	const half = 30 * 60 * 1000;

	// Non-manageable booking: inside the 24-hour cutoff. Normally ~2 hours out,
	// but clamped so its 30-minute span never crosses midnight — @event-calendar
	// splits a midnight-spanning event into two list rows, which would add a
	// phantom next-day row and throw off the row-count / kebab-index assertions.
	// When ~2h from now would spill past 23:30, anchor it a few minutes ahead of
	// now instead (still in the future, still <24h, still the earliest row).
	const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 30, 0, 0);
	let soonStart = now.getTime() + 2 * 60 * 60 * 1000;
	if (soonStart + half > endOfDay.getTime()) {
		soonStart = Math.min(now.getTime() + 5 * 60 * 1000, endOfDay.getTime() - half);
	}
	const soon = new Date(soonStart);
	const booking = (id, start) => ({
		id,
		startTime: start.toISOString(),
		endTime: new Date(start.getTime() + half).toISOString(),
		serviceId: 'svc1',
		locationId: 1,
		employeeId: 'emp1',
		hasNotes: false,
	});

	return [booking('booking-e2e-1', future1), booking('booking-e2e-2', future2), booking('booking-e2e-soon', soon)];
}

/**
 * Registers route mocks for all API endpoints used by the app's layout and
 * admin calendar page. Safe to call multiple times; later registrations win.
 */
export async function setupApiMocks(page) {
	// Tenant resolution runs on every page load (localhost is a tenant
	// candidate). Without a 200 here the app would sit on the resolving
	// interstitial forever, so mock a known tenant by default.
	await page.route('**/api/my-tenant*', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ displayName: 'Test Salon', slug: 'test-salon' }),
		}),
	);
	await page.route('**/api/vacancies*', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ items: currentWeekVacancies() }),
		}),
	);
	await page.route('**/api/locations*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: LOCATIONS }) }),
	);
	await page.route('**/api/services*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: SERVICES }) }),
	);
	await page.route('**/api/employees*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: EMPLOYEES }) }),
	);
	const TEST_CUSTOMER = { id: '1', name: 'Test Customer', email: 'test@example.com', phone: '4512345678' };
	// Playwright matches routes in REVERSE registration order (last wins), so
	// register from least- to most-specific: the generic users collection
	// first, then my-bookings, then the single-user detail last.
	// Method-aware: GET lists users (e.g. the admin roster); POST is the
	// customer sign-up call (`UserService.addUser`) and must not silently 200
	// off the GET fallback, or the sign-up e2e test would prove nothing.
	await page.route('**/api/users*', (route) => {
		const request = route.request();
		if (request.method() === 'POST') {
			return route.fulfill({ status: 204 });
		}
		// Batch lookup (`?Id=1&Id=2`, e.g. plan-calendar customer names): return
		// only the requested users, drawn from the roster plus the test customer.
		const ids = new URL(request.url()).searchParams.getAll('Id');
		const items = ids.length ? [...EMPLOYEES, TEST_CUSTOMER].filter((u) => ids.includes(String(u.id))) : EMPLOYEES;
		return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items }) });
	});
	// Bookings list for the profile page: return current month bookings.
	await page.route('**/api/users/*/my-bookings*', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ items: currentMonthBookings() }),
		}),
	);
	// Activity log on the Advanced page: empty, so unrelated tests never see it fail.
	await page.route('**/api/activities*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }),
	);
	// NavBar counters for staff: zero, so no badge shows up in unrelated tests.
	await page.route('**/api/statistics/today', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ bookings: 0, contacts: 0 }) }),
	);
	// Admin overview page: empty state (zeros and empty lists), so unrelated tests never see it fail.
	await page.route('**/api/statistics/overview', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({
				today: { appointments: 0, bookedMinutes: 0, remainingFreeMinutes: 0 },
				bookedTime: [],
				weeks: Array.from({ length: 12 }, (_, i) => {
					const d = new Date();
					d.setDate(d.getDate() - (11 - i) * 7);
					return {
						weekStart: d.toISOString(),
						appointments: 0,
						upcoming: 0,
						bookedMinutes: 0,
						freeMinutes: 0,
					};
				}),
				nextAvailable: [],
				freedSlots: [],
				cancellations: { total: 0, cancelled: 0 },
				newCustomers: { signUps: 0, withBooking: 0 },
			}),
		}),
	);
	// Single-user detail (GET /api/users/1) — registered last so it wins over
	// the generic collection route; populates the profile form.
	await page.route('**/api/users/1', (route) => {
		if (route.request().method() === 'GET') {
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify(TEST_CUSTOMER),
			});
		}
		return route.fallback();
	});
}

/**
 * Injects a fake JWT into sessionStorage before the page loads, bypassing the
 * login flow for tests that need an authenticated session. Defaults to an
 * Employee token; pass another token (e.g. ADMIN_TOKEN) to change the role.
 */
export async function setupAuthToken(page, token = FAKE_TOKEN) {
	await page.addInitScript((value) => {
		sessionStorage.setItem('access_token', value);
	}, token);
}

/** Injects an Admin JWT (see ADMIN_TOKEN). */
export function setupAdminToken(page) {
	return setupAuthToken(page, ADMIN_TOKEN);
}

/** Injects a Customer JWT (see CUSTOMER_TOKEN). */
export function setupCustomerToken(page) {
	return setupAuthToken(page, CUSTOMER_TOKEN);
}

/**
 * Captures a full-page screenshot under e2e/screenshots/ with the shared
 * format/quality so individual tests only name the shot. `name` is the base
 * filename without extension (e.g. 'admin-services-edit').
 */
export async function pageScreenshot(page, name, { expand = false, fullPage = true } = {}) {
	// `expand` grows the viewport to the page height first. After Playwright has
	// scrolled to reach a below-the-fold control, a full-page capture paints the
	// sticky header and side panels at their scrolled positions (mid-page); with
	// the whole page in view the scroll resets to the top. Opt-in only: scrolling
	// closes some popups (DataTable's menu), so call it with such a popup closed
	// or in a component that ignores scroll (BookingMenu). `fullPage: false` captures just the
	// viewport, as a user sees it: needed for fixed overlays such as the plan's bottom sheet.
	if (expand) {
		const height = await page.evaluate(() => document.documentElement.scrollHeight);
		await page.setViewportSize({ width: page.viewportSize().width, height });
	}
	return page.screenshot({ path: `e2e/screenshots/${name}.webp`, type: 'webp', quality: 80, fullPage });
}
