import { expect, test } from '@playwright/test';
import { pageScreenshot, setupApiMocks, setupAuthToken } from './mocks.js';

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
