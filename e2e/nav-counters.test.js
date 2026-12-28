import { expect, test } from './fixtures.js';
import { pageScreenshot, setupAdminToken, setupApiMocks, setupAuthToken, setupCustomerToken } from './mocks.js';

/**
 * Overrides the statistics mock. `reply` gets the request number (from 1) and returns
 * the counts, or an HTTP status to fail with. Returns the number of requests so far.
 */
async function mockCounts(page, reply) {
	let requests = 0;
	await page.route('**/api/statistics/today', (route) => {
		const result = reply(++requests);
		return typeof result === 'number'
			? route.fulfill({ status: result })
			: route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(result) });
	});
	return () => requests;
}

const header = (page) => page.locator('header');
const nav = (page) => page.getByRole('navigation', { name: /^(Main navigation|Hovednavigation)$/ });
const badges = (page) => header(page).getByTestId('nav-count');
const dot = (page) => header(page).getByTestId('nav-count-dot');

/** An unsigned JWT expiring `seconds` from now. */
function token({ sub = '1', role = 'Employee', seconds }) {
	const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
	const exp = Math.floor(Date.now() / 1000) + seconds;
	return `${b64({ alg: 'none' })}.${b64({ sub, role, exp })}.fake`;
}

const tokenResponse = (jwt) => ({
	status: 200,
	contentType: 'application/json',
	body: JSON.stringify({ access_token: jwt }),
});

const setVisibility = (page, state) =>
	page.evaluate((value) => {
		Object.defineProperty(document, 'visibilityState', { value, configurable: true });
		document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
	}, state);

test.beforeEach(async ({ page }) => {
	await setupApiMocks(page);
});

test('an employee sees the counts on Plan and Contacts', async ({ page }) => {
	await setupAuthToken(page);
	await mockCounts(page, () => ({ bookings: 3, contacts: 1 }));
	await page.goto('/profile');

	await expect(nav(page).getByRole('link', { name: 'Plan 3 new today' })).toBeVisible();
	await expect(nav(page).getByRole('link', { name: 'Contacts 1 new today' })).toBeVisible();
	await expect(badges(page)).toHaveText(['3', '1']);
	await expect(page.getByText('Haircut').first()).toBeVisible();
	await pageScreenshot(page, 'navbar-counters');
});

for (const [who, signIn] of [
	['a customer', setupCustomerToken],
	['a signed-out visitor', null],
]) {
	test(`${who} causes no statistics request`, async ({ page }) => {
		await signIn?.(page);
		const requests = await mockCounts(page, () => ({ bookings: 3, contacts: 1 }));
		await page.goto('/profile');
		await page.waitForLoadState('networkidle');

		expect(requests()).toBe(0);
		await expect(badges(page)).toHaveCount(0);
	});
}

test.describe('on a phone', () => {
	test.use({ viewport: { width: 375, height: 667 } });

	test('the closed menu button carries a dot and the counts in its name', async ({ page }) => {
		await setupAuthToken(page);
		await mockCounts(page, () => ({ bookings: 3, contacts: 2 }));
		await page.goto('/profile');
		const menu = header(page).getByRole('button', { name: /^Toggle menu/ });

		await expect(menu).toHaveAccessibleName('Toggle menu, Plan 3 new today, Contacts 2 new today');
		await expect(dot(page)).toBeVisible();
		await expect(page.getByText('Haircut').first()).toBeVisible();
		await pageScreenshot(page, 'mobile-navbar-counters');

		await menu.click();
		await expect(dot(page)).toHaveCount(0);
		await expect(header(page).getByRole('link', { name: 'Plan 3 new today' })).toBeVisible();
		await expect(header(page).getByRole('link', { name: 'Contacts 2 new today' })).toBeVisible();
		await pageScreenshot(page, 'mobile-navbar-counters-open');
	});

	test('zero counts show no dot', async ({ page }) => {
		await setupAuthToken(page);
		const requests = await mockCounts(page, () => ({ bookings: 0, contacts: 0 }));
		await page.goto('/profile');
		await expect.poll(requests).toBe(1);

		await expect(header(page).getByRole('button', { name: 'Toggle menu', exact: true })).toBeVisible();
		await expect(dot(page)).toHaveCount(0);
	});
});

test('zero counts show no badge', async ({ page }) => {
	await setupAuthToken(page);
	const requests = await mockCounts(page, () => ({ bookings: 0, contacts: 0 }));
	await page.goto('/profile');
	await expect.poll(requests).toBe(1);

	await expect(nav(page).getByRole('link', { name: 'Plan', exact: true })).toBeVisible();
	await expect(badges(page)).toHaveCount(0);
});

test('counts above 99 show as 99+', async ({ page }) => {
	await setupAuthToken(page);
	await mockCounts(page, () => ({ bookings: 100, contacts: 99 }));
	await page.goto('/profile');

	await expect(badges(page)).toHaveText(['99+', '99']);
});

test.describe('in Danish', () => {
	test.use({ locale: 'da-DK' });

	test('the link names use singular and plural', async ({ page }) => {
		await setupAuthToken(page);
		await mockCounts(page, () => ({ bookings: 3, contacts: 1 }));
		await page.goto('/profile');

		await expect(nav(page).getByRole('link', { name: 'Plan 3 nye i dag' })).toBeVisible();
		await expect(nav(page).getByRole('link', { name: 'Kontakter 1 ny i dag' })).toBeVisible();
	});
});

test('a failed request shows no badge and no error', async ({ page }) => {
	await setupAuthToken(page);
	const requests = await mockCounts(page, () => 403);
	await page.goto('/profile');
	await expect.poll(requests).toBe(1);
	await page.waitForLoadState('networkidle');

	await expect(badges(page)).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a failed refetch removes the earlier numbers', async ({ page }) => {
	await page.clock.install();
	await setupAuthToken(page);
	const requests = await mockCounts(page, (n) => (n === 1 ? { bookings: 3, contacts: 1 } : 403));
	await page.goto('/profile');
	await expect(badges(page)).toHaveCount(2);

	await page.clock.fastForward('05:01');

	await expect.poll(requests).toBe(2);
	await expect(badges(page)).toHaveCount(0);
});

test('a 401 neither refreshes the session nor redirects', async ({ page }) => {
	await setupAuthToken(page);
	let refreshes = 0;
	await page.route('**/api/auth/refresh', (route) => {
		refreshes++;
		return route.fulfill({ status: 401 });
	});
	const requests = await mockCounts(page, () => 401);
	await page.goto('/admin/contacts/new');
	await expect.poll(requests).toBe(1);
	await page.waitForLoadState('networkidle');

	expect(refreshes).toBe(0);
	await expect(page).toHaveURL('/admin/contacts/new');
	await expect(badges(page)).toHaveCount(0);
});

test('creating a contact refetches the counts', async ({ page }) => {
	await setupAuthToken(page);
	let created = false;
	await page.route('**/api/users', (route) => {
		if (route.request().method() !== 'POST') return route.fallback();
		created = true;
		return route.fulfill({ status: 204 });
	});
	await mockCounts(page, () => ({ bookings: 0, contacts: created ? 1 : 0 }));
	await page.goto('/admin/contacts/new');
	await expect(badges(page)).toHaveCount(0);

	await page.fill('#email', 'new-contact@example.com');
	await page.fill('#name', 'New Contact');
	await page.fill('#phone', '12345678');
	await page.getByRole('button', { name: 'Create', exact: true }).click();

	await expect(page).toHaveURL('/admin/contacts');
	await expect(badges(page)).toHaveText(['1']);
});

test('an expired token stops the requests and removes the badges', async ({ page }) => {
	await page.clock.install();
	// Expires between the second and third poll (every 5 minutes).
	await setupAuthToken(page, token({ seconds: 8 * 60 }));
	const requests = await mockCounts(page, () => ({ bookings: 3, contacts: 1 }));
	await page.goto('/profile');
	await expect(badges(page)).toHaveCount(2);

	await page.clock.fastForward('05:01');
	await expect.poll(requests).toBe(2);

	await page.clock.fastForward('05:01');
	await expect(badges(page)).toHaveCount(0);

	await page.clock.fastForward('20:00');
	await page.waitForLoadState('networkidle');
	expect(requests()).toBe(2);
});

test('a hidden tab does not poll and returning to it refetches once', async ({ page }) => {
	await page.clock.install();
	await setupAuthToken(page);
	const requests = await mockCounts(page, (n) => ({ bookings: n, contacts: 0 }));
	await page.goto('/profile');
	await expect(badges(page)).toHaveText(['1']);

	await setVisibility(page, 'hidden');
	await page.clock.fastForward('16:00');
	await page.waitForLoadState('networkidle');
	expect(requests()).toBe(1);

	await setVisibility(page, 'visible');
	await expect(badges(page)).toHaveText(['2']);
	expect(requests()).toBe(2);
});

test('a token renewed by another request brings the badges back without waiting for the poll', async ({ page }) => {
	await setupAuthToken(page, token({ seconds: 3600 }));
	let renewed = false;
	const requests = await mockCounts(page, () => (renewed ? { bookings: 7, contacts: 0 } : 401));
	await page.route('**/api/auth/refresh', (route) => {
		renewed = true;
		return route.fulfill(tokenResponse(token({ seconds: 7200 })));
	});
	await page.route('**/api/users?*', (route) => (renewed ? route.fallback() : route.fulfill({ status: 401 })));
	// A page that loads no users, so nothing renews the token yet.
	await page.goto('/admin/contacts/new');
	await expect.poll(requests).toBe(1);
	await page.waitForLoadState('networkidle');
	await expect(badges(page)).toHaveCount(0);
	expect(renewed).toBe(false);

	// The contacts list gets a 401, which renews the token.
	await nav(page).getByRole('link', { name: 'Contacts' }).click();

	await expect(badges(page)).toHaveText(['7']);
	expect(requests()).toBe(2);
});

test('signing in as another staff user shows their counts', async ({ page }) => {
	await setupAuthToken(page, token({ seconds: 3600 }));
	let counts = { bookings: 3, contacts: 0 };
	await mockCounts(page, () => counts);
	await page.route('**/api/auth/logout', (route) => route.fulfill({ status: 204 }));
	await page.route('**/api/auth/login', (route) =>
		route.fulfill(tokenResponse(token({ sub: '2', role: 'Admin', seconds: 7200 }))),
	);
	await page.goto('/profile');
	await expect(badges(page)).toHaveText(['3']);

	await nav(page).getByRole('button', { name: 'Sign out' }).click();
	await expect(badges(page)).toHaveCount(0);

	counts = { bookings: 5, contacts: 0 };
	await nav(page).getByRole('link', { name: 'Sign in' }).click();
	await page.fill('input[type=email]', 'other@example.com');
	await page.fill('input[type=password]', 'TestPassword1!');
	await page.locator('main').getByRole('button', { name: 'Sign in' }).click();

	await expect(badges(page)).toHaveText(['5']);
});

for (const [trigger, fire] of [
	['the next poll', (page) => page.clock.fastForward('05:01')],
	[
		'returning to the tab',
		async (page) => {
			await setVisibility(page, 'hidden');
			await setVisibility(page, 'visible');
		},
	],
]) {
	test(`after the clock jumps past expiry, ${trigger} sends no request`, async ({ page }) => {
		await page.clock.install();
		await setupAuthToken(page, token({ seconds: 3600 }));
		const requests = await mockCounts(page, () => ({ bookings: 3, contacts: 1 }));
		await page.goto('/profile');
		await expect(badges(page)).toHaveCount(2);

		// As after sleep: the wall clock moves but no timer has run.
		await page.clock.setSystemTime(Date.now() + 8 * 3600 * 1000);
		await fire(page);

		await expect(badges(page)).toHaveCount(0);
		await page.waitForLoadState('networkidle');
		expect(requests()).toBe(1);
	});
}

for (const [language, locale] of [
	['English', 'en-US'],
	['Danish', 'da-DK'],
]) {
	test.describe(`at 768px in ${language}`, () => {
		test.use({ viewport: { width: 768, height: 800 }, locale });

		test('two 99+ badges leave the admin header intact', async ({ page }) => {
			await setupAdminToken(page);
			await mockCounts(page, () => ({ bookings: 100, contacts: 100 }));
			await page.goto('/profile');
			await expect(badges(page)).toHaveText(['99+', '99+']);

			const overflow = await header(page).evaluate((el) => el.scrollWidth - el.clientWidth);
			expect(overflow).toBeLessThanOrEqual(0);
			const brand = header(page).getByText('Test Salon');
			expect(await brand.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
		});
	});
}
