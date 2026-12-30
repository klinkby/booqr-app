import { expect, test } from './fixtures.js';
import { pageScreenshot, setupAdminToken, setupApiMocks, setupAuthToken, setupCustomerToken } from './mocks.js';

// The 24h cutoff applies to customers only, so these run as a Customer.
// Skip on Dec 30–31 (year-end edge case where booking mock can't generate valid data).
test.describe('My Bookings overflow menu', () => {
	test.beforeEach(async ({ page, context }) => {
		const now = new Date();
		test.skip(now.getMonth() === 11 && now.getDate() >= 30, 'Year-end booking mock limitation');
		await setupApiMocks(page);
		await setupCustomerToken(page);
		await context.clearCookies();
		await page.goto('/profile');
	});

	test('booking rows are not interactive buttons — only the kebab is', async ({ page }) => {
		// The profile page passes no onEventClick, so the calendar must not mark the
		// booking rows as role="button" (which also nested the kebab button inside a
		// button). The only buttons in a row are the kebab overflow triggers.
		await expect(page.getByRole('button', { name: /haircut/i })).toHaveCount(0);
	});

	test('offers a kebab on every row, but only Duplicate within 24 hours', async ({ page }) => {
		// The mock returns three bookings: two comfortably in the future and one
		// ~2h out. Every booking can be duplicated, so the kebab is now visible and
		// operable on all three rows.
		await expect(page.locator('main').getByRole('listitem')).toHaveCount(3);
		const kebabs = page.getByRole('button', { name: 'Booking actions', exact: true });
		await expect(kebabs).toHaveCount(3);
		for (let i = 0; i < 3; i++) {
			await expect(kebabs.nth(i)).toBeVisible();
		}

		// The within-24h row is the earliest, so it renders first. Its menu offers
		// only Duplicate — Reschedule and Cancel are gated to bookings >=24h out.
		await kebabs.first().click();
		await expect(page.getByRole('menuitem', { name: /duplicate/i })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /reschedule/i })).toHaveCount(0);
		await expect(page.getByRole('menuitem', { name: /cancel booking/i })).toHaveCount(0);
	});

	test('opens an accessible menu and stacks above the rows below it', async ({ page }) => {
		// The kebab (⋮) on a manageable (>=24h) row — the ~2h row is earliest, so the
		// second kebab is the first future booking. Exact name targets the button.
		const kebab = page.getByRole('button', { name: 'Booking actions', exact: true }).nth(1);
		await expect(kebab).toBeVisible();
		await expect(kebab).toHaveAttribute('aria-haspopup', 'menu');
		await expect(kebab).toHaveAttribute('aria-expanded', 'false');

		await kebab.click();
		await expect(kebab).toHaveAttribute('aria-expanded', 'true');

		// All three actions are exposed as real menu items for a manageable booking.
		const menu = page.getByRole('menu', { name: /booking actions/i });
		await expect(menu).toBeVisible();
		const reschedule = page.getByRole('menuitem', { name: /reschedule/i });
		const cancel = page.getByRole('menuitem', { name: /cancel booking/i });
		const duplicate = page.getByRole('menuitem', { name: /duplicate/i });
		await expect(reschedule).toBeVisible();
		await expect(cancel).toBeVisible();
		await expect(duplicate).toBeVisible();

		// z-index regression guard: the popup must render ABOVE the day-header and
		// booking row beneath it, not behind them. Probe the document's top-most
		// element at a point inside the menu — it must be the menu (or its child),
		// never one of the underlying calendar rows.
		const menuBox = await menu.boundingBox();
		const topmostInsideMenu = await page.evaluate(
			({ x, y }) => {
				const el = document.elementFromPoint(x, y);
				return !!el?.closest('[role="menu"]');
			},
			{ x: menuBox.x + menuBox.width / 2, y: menuBox.y + menuBox.height - 4 },
		);
		expect(topmostInsideMenu).toBe(true);

		await pageScreenshot(page, 'profile-booking-menu-open');

		// Escape closes the menu and returns focus to the trigger.
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect(kebab).toBeFocused();
	});

	test('Cancel booking issues a DELETE and shows a success status', async ({ page }) => {
		// Capture the cancel request and satisfy it with the API's 204-style empty
		// success, plus refetch after invalidation.
		let deletedId = null;
		await page.route('**/api/bookings/*', (route) => {
			if (route.request().method() === 'DELETE') {
				deletedId = route.request().url().split('/').pop();
				return route.fulfill({ status: 204, body: '' });
			}
			return route.fallback();
		});

		// The ~2h row is earliest and offers only Duplicate; the first manageable
		// (cancellable) booking, booking-e2e-1, is the second kebab.
		const kebab = page.getByRole('button', { name: 'Booking actions', exact: true }).nth(1);
		await kebab.click();
		await page.getByRole('menuitem', { name: /cancel booking/i }).click();

		// Success is announced via role="status"; the DELETE targeted the row's id.
		await expect(page.getByRole('status').filter({ hasText: /cancelled/i })).toBeVisible();
		expect(deletedId).toBe('booking-e2e-1');
	});

	test('a forbidden cancel surfaces an accessible error', async ({ page }) => {
		// A 403 (e.g. cancelling too late / another user's booking) must render as a
		// role="alert", aligned with how the profile form and plan page show errors.
		await page.route('**/api/bookings/*', (route) => {
			if (route.request().method() === 'DELETE') {
				return route.fulfill({
					status: 403,
					contentType: 'application/problem+json',
					body: JSON.stringify({ title: 'Forbidden' }),
				});
			}
			return route.fallback();
		});

		const kebab = page.getByRole('button', { name: 'Booking actions', exact: true }).nth(1);
		await kebab.click();
		await page.getByRole('menuitem', { name: /cancel booking/i }).click();

		await expect(page.getByRole('alert').filter({ hasText: /forbidden/i })).toBeVisible();
	});

	test('Reschedule enters the wizard pre-selected and records the rebook intent', async ({ page }) => {
		// Rescheduling navigates into the booking wizard with service/employee/
		// location pre-selected via URL params, and stashes the originating booking
		// id in sessionStorage so the confirm step can delete it once the new
		// booking is made. A one-time `rebook` nonce is carried in both places and
		// must match before the old booking is deleted.
		const kebab = page.getByRole('button', { name: 'Booking actions', exact: true }).nth(1);
		await kebab.click();
		await page.getByRole('menuitem', { name: /reschedule/i }).click();

		// The first manageable booking is `booking-e2e-1` for svc1 / emp1 / location 1.
		await page.waitForURL(/\/book\/svc1\?/);
		const url = new URL(page.url());
		expect(url.pathname).toBe('/book/svc1');
		expect(url.searchParams.get('employee')).toBe('emp1');
		expect(url.searchParams.get('location')).toBe('1');

		// A one-time nonce binds the URL flow to the sessionStorage token; the old
		// booking is only deleted on completion when the two match, so an unrelated
		// same-service booking can't consume a stale token.
		const nonce = url.searchParams.get('rebook');
		expect(nonce).toBeTruthy();
		const pending = await page.evaluate(() => sessionStorage.getItem('pendingRebook'));
		expect(JSON.parse(pending)).toEqual({ bookingId: 'booking-e2e-1', nonce });
	});

	test('starting a fresh booking from home clears an abandoned rebook intent', async ({ page }) => {
		// If the user abandons a rebook and returns home to start a new booking, the
		// stale intent must be dropped so the new booking never deletes the old one.
		await page.evaluate(() =>
			sessionStorage.setItem('pendingRebook', JSON.stringify({ bookingId: 'booking-e2e-1', serviceId: 'svc1' })),
		);
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		// The heading can render before the page's onMount has cleared the intent, so poll.
		await expect.poll(() => page.evaluate(() => sessionStorage.getItem('pendingRebook'))).toBeNull();
	});
});

// The 24h cutoff compares the booking's instant to now, so it must stay correct
// in any viewer timezone (a naive local-wall-clock comparison would drift by the
// UTC offset). Pin a far-from-UTC zone and a booking ~23h out: it must read as
// inside the cutoff (Duplicate only, no Reschedule/Cancel), not outside it.
// Guards the cutoff's timezone correctness against future refactors of the time math.
test.describe('My Bookings 24h cutoff is timezone-correct', () => {
	test.use({ timezoneId: 'Australia/Brisbane' }); // UTC+10, no DST

	test('a booking ~23h out (across the UTC offset) offers only Duplicate', async ({ page, context }) => {
		await setupApiMocks(page);
		await setupCustomerToken(page);
		await context.clearCookies();
		// Override just my-bookings (last route wins) with a single ~23h-out booking.
		const start = new Date(Date.now() + 23 * 60 * 60 * 1000).toISOString();
		const end = new Date(Date.now() + 23.5 * 60 * 60 * 1000).toISOString();
		await page.route('**/api/users/*/my-bookings*', (r) =>
			r.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({
					items: [
						{
							id: 'b1',
							startTime: start,
							endTime: end,
							serviceId: 'svc1',
							locationId: 1,
							employeeId: 'emp1',
							hasNotes: false,
						},
					],
				}),
			}),
		);

		await page.goto('/profile');
		// The booking renders…
		await expect(page.getByText('Haircut').first()).toBeVisible();
		// …with a kebab (every booking is duplicable), but being within 24h its menu
		// offers only Duplicate — Reschedule and Cancel are gated out. Open the row's
		// menu and assert its contents (rather than a global kebab count, which is not
		// what this test is guarding).
		await page.getByRole('button', { name: 'Booking actions', exact: true }).first().click();
		await expect(page.getByRole('menuitem', { name: /duplicate/i }).first()).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /reschedule/i })).toHaveCount(0);
		await expect(page.getByRole('menuitem', { name: /cancel booking/i })).toHaveCount(0);
	});
});

// Employees and admins are exempt from the 24h cutoff: Reschedule and Cancel stay
// available even on the booking ~2h out.
for (const [role, setupToken] of [
	['Employee', setupAuthToken],
	['Admin', setupAdminToken],
]) {
	test(`${role} can reschedule and cancel a booking within 24 hours`, async ({ page, context }) => {
		await setupApiMocks(page);
		await setupToken(page);
		await context.clearCookies();
		await page.goto('/profile');

		// The ~2h row is the earliest, so it renders first.
		await page.getByRole('button', { name: 'Booking actions', exact: true }).first().click();
		await expect(page.getByRole('menuitem', { name: /duplicate/i })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /reschedule/i })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /cancel booking/i })).toBeVisible();
	});
}
