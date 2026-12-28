import { expect, test } from './fixtures.js';
import { pageScreenshot, setupAdminToken, setupApiMocks } from './mocks.js';

function localDate(d) {
	const pad = (n) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const ACTIVITIES = [
	{
		id: 1,
		timestamp: new Date().toISOString(),
		requestId: 'req-1',
		userId: 1,
		entity: 'Booking',
		entityId: 42,
		action: 'Add',
		tenantId: 1,
	},
	{
		id: 2,
		timestamp: new Date().toISOString(),
		requestId: 'req-2',
		userId: 7,
		entity: 'Service',
		entityId: 3,
		action: 'ChangeRole',
		tenantId: 1,
	},
	// A booking updated then deleted: neither row links to it.
	...['Update', 'Delete'].map((action, i) => ({
		id: 3 + i,
		timestamp: new Date().toISOString(),
		requestId: `req-${3 + i}`,
		userId: 1,
		entity: 'Booking',
		entityId: 43,
		action,
		tenantId: 1,
	})),
];

test.describe('Admin activity log', () => {
	/** @type {URL[]} */
	let requests;

	test.beforeEach(async ({ page }) => {
		requests = [];
		await setupApiMocks(page);
		await page.route('**/api/activities*', (route) => {
			requests.push(new URL(route.request().url()));
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ items: ACTIVITIES }),
			});
		});
	});

	test('the Advanced page shows the log, which defaults to today at midnight', async ({ page }) => {
		await setupAdminToken(page);
		await page.goto('/admin/plan');
		await page.getByRole('button', { name: 'Settings' }).click();
		await page.getByRole('navigation').getByRole('link', { name: 'Advanced' }).click();
		await expect(page).toHaveURL('/admin/advanced');

		const log = page.getByRole('region', { name: 'Log' });
		await expect(log.getByRole('heading', { level: 2, name: 'Log' })).toBeVisible();
		const table = log.getByRole('table');
		await expect(table.getByRole('columnheader')).toHaveText(['Time', 'Action', 'Entity', 'User']);
		// Action enums are translated; Entity and Entity ID collapse into one cell.
		await expect(table.getByRole('cell', { name: 'Create', exact: true })).toBeVisible();
		await expect(table.getByRole('cell', { name: 'Change role', exact: true })).toBeVisible();
		await expect(table.getByRole('cell', { name: 'Booking(42)', exact: true })).toBeVisible();
		await expect(table.getByRole('link', { name: 'Booking(42)' })).toHaveAttribute('href', '/admin/plan/42');
		await expect(table.getByRole('cell', { name: 'Booking(43)', exact: true })).toHaveCount(2);
		await expect(table.getByRole('link', { name: 'Booking(43)' })).toHaveCount(0);
		await expect(table.getByRole('link', { name: 'Service(3)' })).toHaveAttribute('href', '/admin/services/3');
		// Users resolve to names via one batched lookup; unknown ids fall back to the id.
		await expect(table.getByRole('link', { name: 'Test Customer' }).first()).toHaveAttribute(
			'href',
			'/admin/contacts/1',
		);
		await expect(table.getByRole('link', { name: '7', exact: true })).toHaveAttribute('href', '/admin/contacts/7');

		const today = new Date();
		await expect(log.getByLabel('From')).toHaveValue(localDate(today));
		const fromLabel = await log.locator('label[for="log-from"]').boundingBox();
		const fromInput = await log.getByLabel('From').boundingBox();
		expect(fromLabel.x + fromLabel.width).toBeLessThanOrEqual(fromInput.x);
		today.setHours(0, 0, 0, 0);
		expect(requests.at(-1).searchParams.get('FromTime')).toBe(today.toISOString());
		expect(requests.at(-1).searchParams.get('Num')).toBe('100');

		await pageScreenshot(page, 'admin-log');
	});

	test('picking a date refetches from that day at midnight', async ({ page }) => {
		await setupAdminToken(page);
		await page.goto('/admin/advanced');
		const log = page.getByRole('region', { name: 'Log' });
		await expect(log.getByRole('table')).toBeVisible();

		await log.getByLabel('From').fill('2026-01-15');
		await expect(page).toHaveURL('/admin/advanced?from=2026-01-15');
		await expect
			.poll(() => requests.at(-1).searchParams.get('FromTime'))
			.toBe(new Date('2026-01-15T00:00').toISOString());
	});

	test('an impossible date falls back to today', async ({ page }) => {
		await setupAdminToken(page);
		await page.goto('/admin/advanced?from=2026-02-31');
		const today = new Date();
		await expect(page.getByRole('region', { name: 'Log' }).getByLabel('From')).toHaveValue(localDate(today));
		today.setHours(0, 0, 0, 0);
		await expect.poll(() => requests.at(-1)?.searchParams.get('FromTime')).toBe(today.toISOString());
	});

	test('returning to the log refetches instead of serving the cache', async ({ page }) => {
		await setupAdminToken(page);
		await page.goto('/admin/advanced');
		const log = page.getByRole('region', { name: 'Log' });
		await expect(log.getByRole('table')).toBeVisible();
		const nav = page.getByRole('navigation');
		await nav.getByRole('link', { name: 'Plan' }).first().click();
		await expect(page).toHaveURL(/\/admin\/plan/);
		const before = requests.length;
		await nav.getByRole('button', { name: 'Settings' }).click();
		await nav.getByRole('link', { name: 'Advanced' }).click();
		await expect(page).toHaveURL('/admin/advanced');
		await expect.poll(() => requests.length).toBeGreaterThan(before);
	});

	test('downloading the backup refreshes the log', async ({ page }) => {
		const backup = {
			schemaVersion: 1,
			exportedAt: '2026-11-07T12:00:00Z',
			tenantSlug: 'acme',
			scope: 'TenantWorkspace',
			users: [],
			locations: [],
			services: [],
			bookings: [],
			calendar: [],
		};
		await setupAdminToken(page);
		await page.route('**/api/takeout*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(backup) }),
		);
		await page.goto('/admin/advanced');
		const log = page.getByRole('region', { name: 'Log' });
		await expect(log.getByRole('table')).toBeVisible();

		const before = requests.length;
		await page.getByRole('region', { name: 'Backup' }).getByRole('button', { name: 'Download', exact: true }).click();
		await expect.poll(() => requests.length).toBeGreaterThan(before);
	});
});
