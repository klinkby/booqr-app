import { expect, test } from './fixtures.js';
import { pageScreenshot, setupAdminToken, setupApiMocks, setupAuthToken } from './mocks.js';

test.describe('mobile header', () => {
	test.use({ viewport: { width: 375, height: 667 } });

	test.beforeEach(async ({ page }) => {
		await setupApiMocks(page);
	});

	test('signed out shows Sign in as a button instead of the menu', async ({ page }) => {
		await page.goto('/');
		const header = page.locator('header');
		await expect(header.getByRole('link', { name: 'Sign in' })).toBeVisible();
		await expect(header.getByRole('button', { name: 'Toggle menu' })).toHaveCount(0);

		await pageScreenshot(page, 'mobile-header-signed-out');
		await header.getByRole('link', { name: 'Sign in' }).click();
		await expect(page).toHaveURL(/\/login$/);
	});

	test('signed in shows the menu button', async ({ page }) => {
		await setupAuthToken(page);
		await page.goto('/');
		const header = page.locator('header');
		await expect(header.getByRole('button', { name: 'Toggle menu' })).toBeVisible();
		await expect(header.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
	});
});

test.describe('help link', () => {
	test.beforeEach(async ({ page }) => {
		await setupApiMocks(page);
	});

	test('signed out on /login links to the login section of the customer guide', async ({ page }) => {
		await page.goto('/login');
		const help = page.getByRole('link', { name: /^Help/ });
		await expect(help).toHaveAttribute('href', /\/guide\/#login$/);
		await expect(help).toHaveAttribute('target', '_blank');
	});

	test('employee on /admin/plan links to the plan section of the employee guide', async ({ page }) => {
		await setupAuthToken(page);
		await page.goto('/admin/plan');
		await expect(page.getByRole('link', { name: /^Help/ })).toHaveAttribute('href', /\/guide\/employee\/#admin-plan$/);
	});
});

const SETTINGS_LINKS = [
	['Services', '/admin/services'],
	['Locations', '/admin/locations'],
	['Advanced', '/admin/advanced'],
];

test.describe('settings menu', () => {
	test.beforeEach(async ({ page }) => {
		await setupApiMocks(page);
		await setupAdminToken(page);
		await page.goto('/profile');
	});

	const nav = (page) => page.getByRole('navigation', { name: 'Main navigation' });
	const gear = (page) => nav(page).getByRole('button', { name: 'Settings' });

	test('admin opens the three links from the gear without navigating', async ({ page }) => {
		await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
		for (const name of ['Services', 'Locations', 'Advanced']) {
			await expect(nav(page).getByRole('link', { name })).toHaveCount(0);
		}

		await gear(page).click();
		await expect(gear(page)).toHaveAttribute('aria-expanded', 'true');
		await expect(page).toHaveURL('/profile');
		for (const [name, href] of SETTINGS_LINKS) {
			await expect(nav(page).getByRole('link', { name })).toHaveAttribute('href', href);
		}
		await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
		await expect(page.getByText('Haircut').first()).toBeVisible();
		await pageScreenshot(page, 'navbar-settings-open');
	});

	test('Escape closes the menu, not the form behind it, and returns focus to the gear', async ({ page }) => {
		await page.goto('/admin/locations/new');
		await expect(page.locator('#name')).toBeVisible();
		await gear(page).click();
		await page.keyboard.press('Tab');
		await expect(nav(page).getByRole('link', { name: 'Services' })).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(nav(page).getByRole('link', { name: 'Services' })).toHaveCount(0);
		await expect(gear(page)).toBeFocused();
		// Cancelling the form would navigate to the list; give that a moment to (not) happen.
		await expect(page.waitForURL('/admin/locations', { timeout: 500 })).rejects.toThrow();
	});

	test('browser back closes the menu', async ({ page }) => {
		await nav(page).getByRole('link', { name: 'Contacts' }).click();
		await expect(page).toHaveURL(/\/admin\/contacts/);
		await gear(page).click();
		await page.goBack();
		await expect(page).toHaveURL('/profile');
		await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
	});

	test('shrinking to the mobile layout closes the menu, so Escape reaches the form', async ({ page }) => {
		await page.goto('/admin/locations/new');
		await expect(page.locator('#name')).toBeVisible();
		await gear(page).click();
		await page.setViewportSize({ width: 375, height: 667 });
		// The gear is hidden at this width, so wait for the popup itself to unmount before pressing Escape.
		await expect(page.locator('#nav-settings')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(page).toHaveURL('/admin/locations');
	});

	test('resizing within the desktop layout keeps the menu open', async ({ page }) => {
		await gear(page).click();
		await page.setViewportSize({ width: 1100, height: 700 });
		// Let the resize event be dispatched before asserting that nothing happened.
		await page.waitForFunction(() => window.innerWidth === 1100);
		await page.evaluate(() => new Promise(requestAnimationFrame));
		await expect(gear(page)).toHaveAttribute('aria-expanded', 'true');
	});

	test('a click outside closes the menu', async ({ page }) => {
		await gear(page).click();
		await page.getByRole('heading', { level: 1 }).click();
		await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
	});

	test('tabbing out closes the menu', async ({ page }) => {
		await gear(page).click();
		for (let i = 0; i <= SETTINGS_LINKS.length; i++) await page.keyboard.press('Tab');
		await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
	});

	test('choosing an item navigates, closes and marks the current page', async ({ page }) => {
		await gear(page).click();
		await nav(page).getByRole('link', { name: 'Advanced' }).click();
		await expect(page).toHaveURL('/admin/advanced');
		await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
		await expect(gear(page)).toHaveClass(/bg-indigo-50/);
		await gear(page).click();
		await expect(nav(page).getByRole('link', { name: 'Advanced' })).toHaveAttribute('aria-current', 'page');
		// A link to the current page is a navigation too, so it also closes the menu.
		await nav(page).getByRole('link', { name: 'Advanced' }).click();
		await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
	});

	test('an Employee has no gear', async ({ page }) => {
		await setupAuthToken(page);
		await page.goto('/profile');
		await expect(nav(page).getByRole('link', { name: 'My profile' })).toBeVisible();
		await expect(gear(page)).toHaveCount(0);
	});
});

test.describe('mobile settings group', () => {
	test.use({ viewport: { width: 375, height: 667 } });

	test('admin sees a flat group without a visible heading in the menu', async ({ page }) => {
		await setupApiMocks(page);
		await setupAdminToken(page);
		await page.goto('/profile');
		const header = page.locator('header');
		await header.getByRole('button', { name: 'Toggle menu' }).click();

		const group = header.getByRole('list', { name: 'Settings' });
		await expect(group.getByRole('link')).toHaveText(SETTINGS_LINKS.map(([name]) => name));
		await expect(header.getByText('Settings')).toHaveCount(0);
		await expect(header.getByRole('button', { name: 'Sign out' })).toBeVisible();
		await expect(page.getByText('Haircut').first()).toBeVisible();
		await pageScreenshot(page, 'mobile-navbar-settings');

		await group.getByRole('link', { name: 'Services' }).click();
		await expect(page).toHaveURL('/admin/services');
		await expect(group).toHaveCount(0);

		// Tapping the link of the current page closes the menu too.
		await header.getByRole('button', { name: 'Toggle menu' }).click();
		await group.getByRole('link', { name: 'Services' }).click();
		await expect(group).toHaveCount(0);
	});
});
