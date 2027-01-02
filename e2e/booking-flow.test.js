import { expect, test } from './fixtures.js';
import { pageScreenshot, EMPLOYEES, FAKE_TOKEN, LOCATIONS, SERVICES, setupApiMocks, setupAuthToken } from './mocks.js';

/** A day comfortably in the future, plus how many "Next month" clicks the month grid needs to reach it. */
function pickTargetDay() {
	const today = new Date();
	const target = new Date(today);
	target.setDate(today.getDate() + 20);
	target.setHours(9, 0, 0, 0);
	const monthDiff = target.getFullYear() * 12 + target.getMonth() - (today.getFullYear() * 12 + today.getMonth());
	return { target, monthDiff };
}

/** Registers a single bookable vacancy on `target` (09:00-10:00 local) plus its detail-by-id route. */
async function mockSingleVacancy(page, target, { id = 'e2e-slot-1', employeeId = 'emp1', locationId = 1 } = {}) {
	const startTime = new Date(target);
	startTime.setHours(9, 0, 0, 0);
	const endTime = new Date(target);
	endTime.setHours(10, 0, 0, 0);
	const vacancy = {
		id,
		startTime: startTime.toISOString(),
		endTime: endTime.toISOString(),
		employeeId,
		locationId,
		bookingId: null,
	};

	// Two distinct glob patterns, not one: Playwright's `*` doesn't cross `/`,
	// so a single `**/api/vacancies*` pattern never matches the detail URL
	// `/api/vacancies/e2e-slot-1` (there's a `/` right after "vacancies").
	await page.route('**/api/vacancies*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [vacancy] }) }),
	);
	await page.route('**/api/vacancies/*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(vacancy) }),
	);

	return vacancy;
}

async function advanceToMonth(page, monthDiff) {
	for (let i = 0; i < monthDiff; i++) {
		await page.getByRole('button', { name: 'Next month' }).click();
	}
}

/** Replaces the vacancy list with `items`, plus a by-id route for each (the confirm step fetches one). */
async function mockVacancies(page, items) {
	await page.route('**/api/vacancies*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items }) }),
	);
	for (const item of items) {
		await page.route(`**/api/vacancies/${item.id}`, (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(item) }),
		);
	}
}

/** Two bookable vacancies far enough apart (35 days) to always land in different months. */
async function mockTwoScatteredVacancies(page) {
	const today = new Date();
	const near = new Date(today);
	near.setDate(today.getDate() + 5);
	near.setHours(9, 0, 0, 0);
	const far = new Date(today);
	far.setDate(today.getDate() + 40);
	far.setHours(9, 0, 0, 0);

	function toVacancy(id, day) {
		const startTime = new Date(day);
		const endTime = new Date(day);
		endTime.setHours(endTime.getHours() + 1);
		return {
			id,
			startTime: startTime.toISOString(),
			endTime: endTime.toISOString(),
			employeeId: 'emp1',
			locationId: 1,
			bookingId: null,
		};
	}
	const items = [toVacancy('e2e-near', near), toVacancy('e2e-far', far)];

	await page.route('**/api/vacancies*', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items }) }),
	);

	return { near, far };
}

test.describe('Customer booking flow', () => {
	test.beforeEach(async ({ page, context }) => {
		await setupApiMocks(page);
		await context.clearCookies();
	});

	test('home page lists services with formatted duration', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('h1')).toHaveText('Select a service');
		const serviceButton = page.getByRole('button', { name: /Haircut/ });
		await expect(serviceButton).toBeVisible();
		await expect(serviceButton).toContainText('30 min');
	});

	test('full funnel: service → location → day → time → auth gate', async ({ page }) => {
		const { target, monthDiff } = pickTargetDay();
		await mockSingleVacancy(page, target);

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();

		// Step 2: "Where?" — two locations configured, so this step is shown.
		await expect(page.locator('h1')).toHaveText('Where?');
		await page.getByRole('button', { name: 'Location A' }).click();

		// Step 3 ("With whom?") is skipped — the service has one employee.
		// Step 4: month grid.
		await expect(page.locator('h1')).not.toHaveText('With whom?');
		await advanceToMonth(page, monthDiff);
		const dayOfMonth = String(target.getDate());
		await page.getByRole('button', { name: dayOfMonth, exact: true }).click();

		// Step 5: time list.
		await expect(page.getByRole('button', { name: /09:00/ })).toBeVisible();
		await page.getByRole('button', { name: /09:00/ }).click();

		// Step 6: inline auth gate (not signed in).
		await expect(page.locator('h1')).toHaveText('Sign in or sign up');
		await expect(page.getByText('This time is not held')).toBeVisible();

		await pageScreenshot(page, 'book-service-confirm-auth-gate');
	});

	test('single location and employee skips straight to the month grid', async ({ page }) => {
		// Override to a single location so step 2 is also auto-skipped.
		await page.route('**/api/locations*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [LOCATIONS[0]] }) }),
		);
		// Give the wizard a future vacancy so the month grid has availability. Without
		// it the shared current-week mock yields only past-dated slots when the suite
		// runs late in the week, and the grid shows its "No dates available" empty
		// state instead of a month heading.
		const { target } = pickTargetDay();
		await mockSingleVacancy(page, target);

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();

		await expect(page.locator('h1')).not.toHaveText('Where?');
		await expect(page.locator('h1')).not.toHaveText('With whom?');
		// What's left is the month grid, which opens on the current month.
		const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
		await expect(page.locator('h1')).toHaveText(monthLabel);
	});

	test('the employee step is skipped when only one of several employees performs the service', async ({ page }) => {
		// Explicit setup, independent of the shared defaults: two employees on the
		// roster, but the service is assigned to only the first.
		await page.route('**/api/employees*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: EMPLOYEES }) }),
		);
		await page.route('**/api/services*', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ items: [{ ...SERVICES[0], employees: [EMPLOYEES[0].id] }] }),
			}),
		);
		const { target } = pickTargetDay();
		await mockSingleVacancy(page, target, { employeeId: EMPLOYEES[0].id });

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();
		await expect(page.locator('h1')).toHaveText('Where?');
		await page.getByRole('button', { name: 'Location A' }).click();

		// Lands directly on the month grid, with the sole assigned employee auto-selected.
		const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
		await expect(page.locator('h1')).toHaveText(monthLabel);
		const summary = page.getByLabel('Your selections so far');
		await expect(summary).toContainText(EMPLOYEES[0].name);
		await expect(summary).not.toContainText(EMPLOYEES[1].name);
	});

	test('the employee step is skipped when the service also references an employee missing from the roster', async ({
		page,
	}) => {
		// The service still lists an employee the roster no longer returns
		// (e.g. deleted), leaving one bookable employee — the customer must not
		// be asked to "choose" from a single option.
		await page.route('**/api/employees*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: EMPLOYEES }) }),
		);
		await page.route('**/api/services*', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ items: [{ ...SERVICES[0], employees: [EMPLOYEES[0].id, 'emp-removed'] }] }),
			}),
		);
		const { target } = pickTargetDay();
		await mockSingleVacancy(page, target, { employeeId: EMPLOYEES[0].id });

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();
		await page.getByRole('button', { name: 'Location A' }).click();

		const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
		await expect(page.locator('h1')).toHaveText(monthLabel);
		await expect(page.getByLabel('Your selections so far')).toContainText(EMPLOYEES[0].name);
	});

	test('the employee step is shown when two employees perform the service', async ({ page }) => {
		await page.route('**/api/employees*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: EMPLOYEES }) }),
		);
		await page.route('**/api/services*', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ items: [{ ...SERVICES[0], employees: EMPLOYEES.map((e) => e.id) }] }),
			}),
		);
		const { target } = pickTargetDay();
		await mockSingleVacancy(page, target, { employeeId: EMPLOYEES[1].id });

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();
		await page.getByRole('button', { name: 'Location A' }).click();

		await expect(page.locator('h1')).toHaveText('With whom?');
		await page.getByRole('button', { name: EMPLOYEES[1].name }).click();
		const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
		await expect(page.locator('h1')).toHaveText(monthLabel);
	});

	test('sign-up shows the activation message', async ({ page }) => {
		const { target, monthDiff } = pickTargetDay();
		await mockSingleVacancy(page, target);

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();
		await page.getByRole('button', { name: 'Location A' }).click();
		await advanceToMonth(page, monthDiff);
		await page.getByRole('button', { name: String(target.getDate()), exact: true }).click();
		await page.getByRole('button', { name: /09:00/ }).click();

		await page.getByRole('button', { name: 'Create an account' }).click();
		await page.fill('#signupEmail', 'new-customer@example.com');
		await page.fill('#name', 'New Customer');
		await page.fill('#phone', '12345678');
		await page.check('#acceptTerms');
		await expect(page.locator('#name')).toHaveAttribute('required', '');
		await expect(page.locator('#phone')).toHaveAttribute('required', '');
		await pageScreenshot(page, 'book-service-confirm-sign-up');
		const signUpRequest = page.waitForRequest((req) => req.url().includes('/api/users') && req.method() === 'POST');
		await page.getByRole('button', { name: 'Sign up' }).click();

		expect((await signUpRequest).postDataJSON()).toEqual({
			email: 'new-customer@example.com',
			name: 'New Customer',
			phone: '4512345678',
		});
		await expect(page.getByText("we've sent a link to new-customer@example.com")).toBeVisible();
	});

	test('sign-up shows an error and no activation message when the API rejects the request', async ({ page }) => {
		const { target, monthDiff } = pickTargetDay();
		await mockSingleVacancy(page, target);
		await page.route('**/api/users', (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			return route.fulfill({
				status: 400,
				contentType: 'application/problem+json',
				body: JSON.stringify({ title: 'Bad Request', status: 400 }),
			});
		});

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();
		await page.getByRole('button', { name: 'Location A' }).click();
		await advanceToMonth(page, monthDiff);
		await page.getByRole('button', { name: String(target.getDate()), exact: true }).click();
		await page.getByRole('button', { name: /09:00/ }).click();

		await page.getByRole('button', { name: 'Create an account' }).click();
		await page.fill('#signupEmail', 'new-customer@example.com');
		await page.fill('#name', 'New Customer');
		await page.fill('#phone', '12345678');
		await page.check('#acceptTerms');
		await page.getByRole('button', { name: 'Sign up' }).click();

		await expect(page.getByText('Bad Request')).toBeVisible();
		await expect(page.getByText("we've sent a link to")).toHaveCount(0);
	});

	test('signed-in customer completes a booking and reaches the thank-you page', async ({ page }) => {
		const { target, monthDiff } = pickTargetDay();
		await mockSingleVacancy(page, target);

		await page.route('**/api/bookings', (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'booking1' }) });
		});
		await page.route('**/api/auth/login', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ access_token: FAKE_TOKEN }),
			}),
		);

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();
		await page.getByRole('button', { name: 'Location A' }).click();
		await advanceToMonth(page, monthDiff);
		await page.getByRole('button', { name: String(target.getDate()), exact: true }).click();
		await page.getByRole('button', { name: /09:00/ }).click();

		await page.fill('#email', process.env.TEST_EMAIL ?? 'test@example.com');
		await page.fill('#password', process.env.TEST_PASSWORD ?? 'TestPassword1!');
		await page.getByRole('button', { name: 'Sign in' }).click();

		await expect(page.locator('h1')).toHaveText('Confirm appointment');
		// Employee name appears twice on this page: once in the breadcrumb and
		// once in the appointment detail list.
		await expect(page.getByLabel('Your selections so far')).toContainText(EMPLOYEES[0].name);
		await expect(page.getByText(EMPLOYEES[0].name).last()).toBeVisible();
		await expect(page.getByLabel('Optional notes for the employee')).toHaveAttribute(
			'placeholder',
			'(no health information)',
		);

		await pageScreenshot(page, 'book-service-confirm');

		await page.check('#acceptCancellation');
		await page.getByRole('button', { name: 'Book now' }).click();

		await expect(page).toHaveURL(/\/book\/done/);
		await expect(page.locator('h1')).toHaveText('Thank you for booking');
		await expect(
			page.getByText(`Your appointment with ${EMPLOYEES[0].name} at ${LOCATIONS[0].name} is confirmed.`),
		).toBeVisible();

		await pageScreenshot(page, 'book-done');
	});

	test('an employee books on behalf of a contact via ?customer=', async ({ page }) => {
		const { target, monthDiff } = pickTargetDay();
		await mockSingleVacancy(page, target);
		await setupAuthToken(page);

		const bookingRequest = page.waitForRequest((r) => r.url().endsWith('/api/bookings') && r.method() === 'POST');
		await page.route('**/api/bookings', (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'booking1' }) });
		});

		await page.goto('/?customer=1');
		await page.getByRole('button', { name: /Haircut/ }).click();
		await page.getByRole('button', { name: 'Location A' }).click();
		await advanceToMonth(page, monthDiff);
		await page.getByRole('button', { name: String(target.getDate()), exact: true }).click();
		await page.getByRole('button', { name: /09:00/ }).click();

		await expect(page).toHaveURL(/\/confirm\?.*customer=1/);
		await expect(page.locator('h1')).toHaveText('Confirm appointment');
		await expect(page.getByRole('definition').filter({ hasText: 'Test Customer' })).toBeVisible();

		await page.check('#acceptCancellation');
		await page.getByRole('button', { name: 'Book now' }).click();

		expect((await bookingRequest).postDataJSON()).toMatchObject({ customerId: '1' });
		await expect(page).toHaveURL(/\/book\/done/);
		await expect(page.getByRole('link', { name: 'Book another appointment' })).toHaveAttribute('href', '/?customer=1');
	});

	test('a slot taken between selection and submit lands on the conflict page', async ({ page }) => {
		const { target, monthDiff } = pickTargetDay();
		await mockSingleVacancy(page, target);

		await page.route('**/api/bookings', (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			return route.fulfill({
				status: 409,
				contentType: 'application/problem+json',
				body: JSON.stringify({ title: 'Conflict' }),
			});
		});
		await page.route('**/api/auth/login', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ access_token: FAKE_TOKEN }),
			}),
		);

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();
		await page.getByRole('button', { name: 'Location A' }).click();
		await advanceToMonth(page, monthDiff);
		await page.getByRole('button', { name: String(target.getDate()), exact: true }).click();
		await page.getByRole('button', { name: /09:00/ }).click();

		await page.fill('#email', process.env.TEST_EMAIL ?? 'test@example.com');
		await page.fill('#password', process.env.TEST_PASSWORD ?? 'TestPassword1!');
		await page.getByRole('button', { name: 'Sign in' }).click();
		await page.check('#acceptCancellation');
		await page.getByRole('button', { name: 'Book now' }).click();

		await expect(page).toHaveURL(/\/book\/[^/]+\/conflict\?date=/);
		await expect(page.locator('h1')).toHaveText('That time was just taken');
		await expect(page.getByRole('link', { name: 'Choose another time that day' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Choose a different day' })).toBeVisible();

		await pageScreenshot(page, 'book-service-conflict');
	});

	test('month view preselects the first available day and switches times on click', async ({ page }) => {
		const { near, far } = await mockTwoScatteredVacancies(page);
		// Same month as `near` (or a later one) — add a second day in near's month so there are two to click.
		const second = new Date(near);
		second.setDate(near.getDate() + 1);
		if (second.getMonth() !== near.getMonth()) second.setDate(near.getDate() - 1);
		const iso = (d) => d.toISOString();
		const endOf = (d) => {
			const e = new Date(d);
			e.setHours(11, 0, 0, 0);
			return e;
		};
		const items = [near, second, far].map((d, i) => ({
			id: `e2e-${i}`,
			startTime: iso(d),
			endTime: iso(i === 1 ? endOf(d) : new Date(d.getTime() + 3600_000)),
			employeeId: 'emp1',
			locationId: 1,
			bookingId: null,
		}));
		await page.route('**/api/vacancies*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items }) }),
		);

		// `near` (today + 5) can fall in next month, so open its month explicitly.
		const month = `${near.getFullYear()}-${String(near.getMonth() + 1).padStart(2, '0')}`;
		await page.goto(`/book/svc1?location=1&month=${month}`);
		const firstDay = near < second ? near : second;
		const otherDay = near < second ? second : near;
		const firstButton = page.getByRole('button', { name: String(firstDay.getDate()), exact: true });
		const otherButton = page.getByRole('button', { name: String(otherDay.getDate()), exact: true });

		// Preselected: first available day is pressed and its times are listed; URL is untouched.
		await expect(firstButton).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByRole('heading', { level: 2 })).toContainText(`${firstDay.getDate()}.`);
		await expect(page.getByRole('button', { name: /09:00/ })).toBeVisible();
		expect(page.url()).not.toContain('date=');

		await otherButton.click();
		await expect(otherButton).toHaveAttribute('aria-pressed', 'true');
		await expect(firstButton).toHaveAttribute('aria-pressed', 'false');
		await expect(page.getByRole('heading', { level: 2 })).toContainText(`${otherDay.getDate()}.`);
		await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/);
		await expect(page.getByRole('button', { name: /09:00/ })).toBeVisible();
	});

	test("a ?date= deep link opens that date's month with the day selected", async ({ page }) => {
		const { far } = await mockTwoScatteredVacancies(page);
		const date = `${far.getFullYear()}-${String(far.getMonth() + 1).padStart(2, '0')}-${String(far.getDate()).padStart(2, '0')}`;

		await page.goto(`/book/svc1?location=1&date=${date}`);

		await expect(page.locator('h1')).toContainText(far.toLocaleDateString('en-US', { month: 'long' }));
		await expect(page.getByRole('button', { name: String(far.getDate()), exact: true })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		await expect(page.getByRole('button', { name: /09:00/ })).toBeVisible();
	});

	test('a full hour of time slots fits on one row on a narrow phone', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		const { target } = pickTargetDay();
		const startTime = new Date(target);
		const endTime = new Date(target);
		endTime.setHours(11, 0, 0, 0);
		const vacancy = {
			id: 'e2e-hour',
			startTime: startTime.toISOString(),
			endTime: endTime.toISOString(),
			employeeId: 'emp1',
			locationId: 1,
			bookingId: null,
		};
		await page.route('**/api/vacancies*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [vacancy] }) }),
		);

		const date = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
		await page.goto(`/book/svc1?location=1&date=${date}`);

		const slots = ['09:00', '09:15', '09:30', '09:45'].map((t) =>
			page.getByRole('button', { name: new RegExp(`^${t} `) }),
		);
		await expect(slots[3]).toBeVisible();
		const tops = await Promise.all(slots.map(async (slot) => (await slot.boundingBox()).y));
		expect(new Set(tops).size).toBe(1);

		await pageScreenshot(page, 'book-service-times');
	});

	test('no available dates shows a message instead of a disabled calendar', async ({ page }) => {
		// Override vacancies to return nothing — simulating a service with
		// no open slots anywhere in the lookahead horizon.
		await page.route('**/api/vacancies*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }),
		);

		await page.goto('/');
		await page.getByRole('button', { name: /Haircut/ }).click();

		// Step 2: "Where?" — pick a location.
		await expect(page.locator('h1')).toHaveText('Where?');
		await page.getByRole('button', { name: 'Location A' }).click();

		// Step 4 (month): should show the unavailability message, not a calendar.
		await expect(page.locator('h1')).toHaveText('No dates available');
		await expect(
			page.getByText('There are no available dates for this service right now. Please check back later.'),
		).toBeVisible();

		// No MonthPicker table should be rendered.
		await expect(page.locator('table')).not.toBeVisible();

		await pageScreenshot(page, 'book-service-no-dates');
	});
});

const ymd = (d) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A vacancy on `day` from `from` to `to` ("HH:MM", local), as the API returns it. */
function vacancyOn(day, id, from, to) {
	const at = (hhmm) => {
		const [h, min] = hhmm.split(':').map(Number);
		const d = new Date(day);
		d.setHours(h, min, 0, 0);
		return d.toISOString();
	};
	return { id, startTime: at(from), endTime: at(to), employeeId: 'emp1', locationId: 1, bookingId: null };
}

/** The admin's booking step (GET /api/settings), overriding the default 15 from setupApiMocks. */
async function mockBookingStep(page, minutes) {
	await page.route('**/api/settings', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ bookingStepMinutes: minutes }),
		}),
	);
}

/** Booking-step time buttons, by their accessible name ("10:15 to 11:15" / "10:15 til 11:15"). */
const timeButtons = (page) => page.getByRole('button', { name: /^\d{2}:\d{2} (to|til) / });

for (const [language, locale, labels] of [
	['English', 'en-US', { signIn: 'Sign in', bookNow: 'Book now' }],
	['Danish', 'da-DK', { signIn: 'Log ind', bookNow: 'Bestil nu' }],
]) {
	test.describe(`Booking step in ${language}`, () => {
		test.use({ locale });

		test.beforeEach(async ({ page, context }) => {
			await setupApiMocks(page);
			await context.clearCookies();
		});

		test('step 60 offers the times counted from the vacancy start, never 11:00', async ({ page }) => {
			const { target } = pickTargetDay();
			await mockBookingStep(page, 60);
			await mockVacancies(page, [vacancyOn(target, 'e2e-step-60', '10:15', '16:15')]);

			await page.goto(`/book/svc1?location=1&date=${ymd(target)}`);

			await expect(timeButtons(page).first()).toBeVisible();
			await expect(timeButtons(page)).toHaveText(['10:15', '11:15', '12:15', '13:15', '14:15', '15:15']);
			await expect(page.getByRole('button', { name: /^11:00 / })).toHaveCount(0);
		});

		test('step 60 flows the times across the row instead of one per row on a phone', async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 640 });
			const { target } = pickTargetDay();
			await mockBookingStep(page, 60);
			await mockVacancies(page, [vacancyOn(target, 'e2e-step-60-row', '10:15', '14:15')]);

			await page.goto(`/book/svc1?location=1&date=${ymd(target)}`);

			const slots = ['10:15', '11:15', '12:15', '13:15'].map((t) =>
				page.getByRole('button', { name: new RegExp(`^${t} `) }),
			);
			await expect(slots[3]).toBeVisible();
			const tops = await Promise.all(slots.map(async (slot) => (await slot.boundingBox()).y));
			expect(new Set(tops).size).toBe(1);
		});

		test('a 400 from the API shows only its detail, and going back shows fresh times', async ({ page }) => {
			const { target } = pickTargetDay();
			const stale = vacancyOn(target, 'e2e-stale', '10:15', '11:15');
			const fresh = vacancyOn(target, 'e2e-fresh', '11:15', '12:15');
			let items = [stale];
			let vacancyGets = 0;
			await page.route('**/api/vacancies*', (route) => {
				vacancyGets++;
				return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items }) });
			});
			await page.route('**/api/vacancies/*', (route) =>
				route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(stale) }),
			);
			await page.route('**/api/bookings', (route) => {
				if (route.request().method() !== 'POST') return route.fallback();
				// The slot is now off the step: the API refuses it and the vacancies have changed.
				items = [fresh];
				return route.fulfill({
					status: 400,
					contentType: 'application/problem+json',
					body: JSON.stringify({
						type: 'https://problems.booqr.dk/validation',
						title: 'Request validation failed',
						status: 400,
						detail: 'That time can no longer be selected. Choose another.',
					}),
				});
			});
			await page.route('**/api/auth/login', (route) =>
				route.fulfill({
					status: 200,
					contentType: 'application/json',
					body: JSON.stringify({ access_token: FAKE_TOKEN }),
				}),
			);
			await mockBookingStep(page, 60);

			await page.goto(`/book/svc1?location=1&date=${ymd(target)}`);
			await page.getByRole('button', { name: /^10:15 / }).click();
			await page.fill('#email', process.env.TEST_EMAIL ?? 'test@example.com');
			await page.fill('#password', process.env.TEST_PASSWORD ?? 'TestPassword1!');
			await page.getByRole('button', { name: labels.signIn }).click();
			await page.check('#acceptCancellation');
			const getsBeforeBooking = vacancyGets;
			await page.getByRole('button', { name: labels.bookNow }).click();

			const alert = page.getByRole('alert').filter({ hasText: 'That time can no longer be selected' });
			await expect(alert).toBeVisible();
			await expect(alert).not.toContainText('Request validation failed');
			await expect(page).toHaveURL(/\/book\/[^/]+\/confirm\?/);

			await page.goBack();
			await expect(page).toHaveURL(/\/book\/[^/]+\?/);
			await expect(timeButtons(page)).toHaveText(['11:15']);
			expect(vacancyGets).toBeGreaterThan(getsBeforeBooking);
		});
	});
}

test.describe('Booking step screenshots', () => {
	for (const [locale, suffix, steps] of [
		['en-US', '', [15, 45, 60]],
		['da-DK', '-da', [60]],
	]) {
		test.describe(`in ${locale}`, () => {
			test.use({ locale });

			for (const minutes of steps) {
				for (const [view, viewport] of [
					['phone', { width: 390, height: 844 }],
					['desktop', { width: 1280, height: 800 }],
				]) {
					test(`time list on a ${view}: ${minutes} minutes`, async ({ page }) => {
						await page.setViewportSize(viewport);
						await setupApiMocks(page);
						const { target } = pickTargetDay();
						await mockBookingStep(page, minutes);
						await mockVacancies(page, [vacancyOn(target, `e2e-shot-${minutes}`, '10:15', '16:15')]);
						await page.goto(`/book/svc1?location=1&date=${ymd(target)}`);
						await expect(timeButtons(page).first()).toBeVisible();
						await pageScreenshot(page, `book-service-times-step-${minutes}-${view}${suffix}`);
					});
				}
			}
		});
	}
});
