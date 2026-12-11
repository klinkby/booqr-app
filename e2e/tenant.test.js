import { expect, test } from '@playwright/test';
import { pageScreenshot, setupApiMocks } from './mocks.js';

test.describe('Tenant resolution', () => {
	test.beforeEach(async ({ page }) => {
		await setupApiMocks(page);
	});

	test('known tenant renders the branded app with correct landmarks', async ({ page }) => {
		// Override the default tenant mock with our test tenant.
		await page.route('**/api/my-tenant*', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ displayName: 'Acme Salon', slug: 'acme' }),
			}),
		);

		await page.goto('/');

		// Assert exactly one <main> element renders (app shell, not the interstitial).
		await expect(page.locator('main')).toHaveCount(1);

		// Assert exactly one h1 (home page heading).
		await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

		// Skip link must be present (may be visually hidden via sr-only).
		await expect(page.getByRole('link', { name: /skip to main content/i })).toHaveCount(1);

		// Brand link showing the tenant's displayName must be visible.
		await expect(page.getByRole('link', { name: 'Acme Salon' })).toBeVisible();

		// Capture the branded page state.
		await pageScreenshot(page, 'home');
	});

	test('boot fetches the tenant once and loads home data in parallel with it', async ({ page }) => {
		// Hold the tenant response until the home data has been requested: the
		// home queries must not wait for the tenant to resolve.
		let tenantRequests = 0;
		let releaseTenant;
		const tenantHeld = new Promise((resolve) => (releaseTenant = resolve));
		await page.route('**/api/my-tenant*', async (route) => {
			tenantRequests++;
			await tenantHeld;
			await route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ displayName: 'Acme Salon', slug: 'acme' }),
			});
		});
		const servicesRequested = page.waitForRequest('**/api/services*');
		const locationsRequested = page.waitForRequest('**/api/locations*');

		await page.goto('/');
		await Promise.all([servicesRequested, locationsRequested]);
		await expect(page.getByRole('status')).toHaveText(/./);
		releaseTenant();

		await expect(page.getByRole('link', { name: 'Acme Salon' })).toBeVisible();
		await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
		// The preload link in app.html and the app's fetch share one request.
		expect(tenantRequests).toBe(1);
	});

	test('unknown subdomain redirects to www.booqr.dk and never shows tenant content', async ({ page }) => {
		// Mock the cross-origin marketing site so the redirect resolves offline.
		await page.route('https://www.booqr.dk/**', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'text/html',
				body: '<!doctype html><title>Marketing</title><h1>Marketing</h1>',
			}),
		);

		// Override the tenant endpoint (last route wins in Playwright) with a 404.
		await page.route('**/api/my-tenant*', (route) =>
			route.fulfill({
				status: 404,
				contentType: 'application/problem+json',
				body: JSON.stringify({
					type: 'https://www.booqr.dk/problems/tenant-not-found',
					title: 'Not Found',
					status: 404,
				}),
			}),
		);

		await page.goto('/');

		// Wait for the redirect to the marketing site.
		await page.waitForURL('https://www.booqr.dk/**');

		// Assert the browser navigated to www.booqr.dk.
		expect(page.url()).toContain('www.booqr.dk');

		// Assert the mocked marketing page's content is visible (no tenant app shell leaked).
		await expect(page.getByRole('heading', { name: 'Marketing' })).toBeVisible();
	});

	test('non-404 failure shows a retryable error and never redirects', async ({ page }) => {
		// Guard: fail the test if the app wrongly redirects to the marketing site
		// on a transient (non-tenant-not-found) failure.
		await page.route('https://www.booqr.dk/**', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'text/html',
				body: '<!doctype html><title>Marketing</title><h1>Marketing</h1>',
			}),
		);

		// Tenant requests fail with a 503 (server hiccup / network-class error).
		let attempts = 0;
		await page.route('**/api/my-tenant*', (route) => {
			attempts++;
			return route.fulfill({
				status: 503,
				contentType: 'application/problem+json',
				body: JSON.stringify({ type: 'about:blank', title: 'Service Unavailable', status: 503 }),
			});
		});

		await page.goto('/');

		// Retryable error UI is shown (after the initial try + 2 backoff retries)
		// instead of hanging on the loading interstitial.
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(/something went wrong/i, { timeout: 10_000 });
		expect(attempts).toBe(3);
		await expect(page.getByRole('button', { name: /try again/i })).toBeVisible();

		// The browser must NOT have been ejected to the marketing site.
		expect(page.url()).not.toContain('www.booqr.dk');

		// Now let the tenant endpoint succeed and retry — the app shell should render.
		await page.route('**/api/my-tenant*', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ displayName: 'Acme Salon', slug: 'acme' }),
			}),
		);

		await page.getByRole('button', { name: /try again/i }).click();

		// Branded app shell resolves after retry.
		await expect(page.getByRole('link', { name: 'Acme Salon' })).toBeVisible();
	});

	test('bare 404 without a ProblemDetails type is treated as an error, not tenant-not-found', async ({ page }) => {
		// A CDN/proxy 404 with no ProblemDetails body must NOT eject a valid tenant.
		await page.route('https://www.booqr.dk/**', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'text/html',
				body: '<!doctype html><title>Marketing</title><h1>Marketing</h1>',
			}),
		);

		await page.route('**/api/my-tenant*', (route) =>
			route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>Not Found</h1>' }),
		);

		await page.goto('/');

		await expect(page.getByRole('heading', { level: 1 })).toHaveText(/something went wrong/i, { timeout: 10_000 });
		expect(page.url()).not.toContain('www.booqr.dk');
	});

	test('transient failure on boot recovers without clicking Try again', async ({ page }) => {
		// First request fails like a network that is not back yet; the next succeeds.
		let calls = 0;
		await page.route('**/api/my-tenant*', (route) => {
			calls++;
			if (calls === 1) return route.abort('internetdisconnected');
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ displayName: 'Acme Salon', slug: 'acme' }),
			});
		});

		await page.goto('/');

		await expect(page.getByRole('link', { name: 'Acme Salon' })).toBeVisible({ timeout: 10_000 });
		await expect(page.getByRole('button', { name: /try again/i })).toHaveCount(0);
	});
});

// NOTE: The reserved/apex host branch (booqr.dk, www.booqr.dk, status.booqr.dk)
// renders the marketing view synchronously at tenant module init, detected from
// window.location.hostname without touching the API. This logic is host-driven
// and cannot be exercised via Playwright e2e (which runs on localhost:4173).
// localhost is categorized as a tenant candidate, not reserved, so the reserved
// branch is not reachable here; it lives in hostCategory() in
// src/lib/tenant.svelte.js (RESERVED_HOSTS), which drives it deterministically.
