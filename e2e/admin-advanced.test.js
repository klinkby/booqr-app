import { expect, test } from './fixtures.js';
import { pageScreenshot, setupAdminToken, setupApiMocks, setupAuthToken } from './mocks.js';

test.describe('Advanced page (backup)', () => {
	const backup = {
		schemaVersion: 1,
		exportedAt: '2026-11-07T12:00:00Z',
		tenantSlug: 'acme',
		scope: 'TenantWorkspace',
		users: [{ id: '1', name: 'Test Customer' }],
		locations: [],
		services: [],
		bookings: [],
		calendar: [],
	};
	const counts = (created, matched, skipped) => ({ created, matched, skipped });

	/** Mocks GET/POST /api/takeout (with or without a query) and records each POST's DryRun flag. */
	async function mockTakeout(page, { dryRunResponse } = {}) {
		const posts = [];
		await page.route(
			(url) => url.pathname === '/api/takeout',
			(route) => {
				const request = route.request();
				if (request.method() === 'GET') {
					return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(backup) });
				}
				const dryRun = new URL(request.url()).searchParams.get('DryRun');
				posts.push({ dryRun, body: request.postDataJSON() });
				return route.fulfill({
					status: 200,
					contentType: 'application/json',
					body: JSON.stringify({ ...dryRunResponse, dryRun: dryRun === 'true' }),
				});
			},
		);
		return posts;
	}

	test.beforeEach(async ({ page, context }) => {
		await setupApiMocks(page);
		await setupAdminToken(page);
		await context.clearCookies();
	});

	test('shows the backup panel under the Advanced heading', async ({ page }) => {
		await page.goto('/admin/advanced');
		await expect(page.getByRole('heading', { level: 1, name: 'Advanced' })).toBeVisible();
		await expect(page.getByRole('region', { name: 'Backup' })).toBeVisible();
		await pageScreenshot(page, 'admin-advanced');
	});

	test('Backup is the right pane, and on top on phones', async ({ page }) => {
		await page.goto('/admin/advanced');
		const region = (name) => page.getByRole('region', { name });
		const log = await region('Log').boundingBox();
		const backup = await region('Backup').boundingBox();
		expect(backup.x).toBeGreaterThanOrEqual(log.x + log.width);

		await page.setViewportSize({ width: 375, height: 667 });
		await expect
			.poll(async () => {
				const [logBox, backupBox] = await Promise.all([region('Log').boundingBox(), region('Backup').boundingBox()]);
				return backupBox.y < logBox.y;
			})
			.toBe(true);
	});

	test('an Employee is denied the page', async ({ page }) => {
		await setupAuthToken(page);
		await page.goto('/admin/advanced');
		await expect(page.getByRole('alert')).toContainText('Access denied');
		await expect(page.getByRole('heading', { name: 'Backup' })).toHaveCount(0);
	});

	test('downloads the organization backup as JSON', async ({ page }) => {
		await mockTakeout(page);
		await page.goto('/admin/advanced');
		const panel = page.getByRole('region', { name: 'Backup' });

		const downloadPromise = page.waitForEvent('download');
		await panel.getByRole('button', { name: 'Download', exact: true }).click();
		const download = await downloadPromise;

		expect(download.suggestedFilename()).toBe('booqr-takeout-acme-2026-11-07.json');
		const chunks = [];
		for await (const chunk of await download.createReadStream()) chunks.push(chunk);
		expect(JSON.parse(Buffer.concat(chunks).toString('utf8'))).toEqual(backup);
	});

	test('restore dry-runs the file, previews the result, and imports on confirm', async ({ page }) => {
		const posts = await mockTakeout(page, {
			dryRunResponse: {
				users: counts(1, 2, 0),
				locations: counts(0, 1, 0),
				services: counts(0, 0, 0),
				bookings: counts(3, 0, 1),
				calendar: counts(0, 0, 2),
				warnings: [{ code: 'CalendarOverlapSkipped', entity: 'calendar', sourceId: 7, message: 'Slot 7 overlaps.' }],
			},
		});
		await page.goto('/admin/advanced');

		await page.getByLabel('Restore backup', { exact: true }).setInputFiles({
			name: 'backup.json',
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify(backup)),
		});

		const dialog = page.getByRole('dialog', { name: 'Restore backup?' });
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole('row', { name: /Bookings/ })).toContainText('3');
		await expect(dialog.getByText('Slot 7 overlaps.')).toBeVisible();
		expect(posts).toEqual([{ dryRun: 'true', body: backup }]);
		await pageScreenshot(page, 'admin-advanced-preview');

		await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Backup restored.' })).toBeVisible();
		await expect(dialog).toBeHidden();
		expect(posts.map((p) => p.dryRun)).toEqual(['true', 'false']);
	});

	test('a long warning log scrolls inside the restore dialog, keeping its buttons on screen', async ({ page }) => {
		const warnings = Array.from({ length: 200 }, (_, i) => ({
			code: 'CalendarOverlapSkipped',
			entity: 'calendar',
			sourceId: i,
			message: `Slot ${i} overlaps an existing calendar entry and was skipped.`,
		}));
		await mockTakeout(page, {
			dryRunResponse: {
				users: counts(1, 2, 0),
				locations: counts(0, 1, 0),
				services: counts(0, 0, 0),
				bookings: counts(3, 0, 1),
				calendar: counts(0, 0, 200),
				warnings,
			},
		});
		await page.goto('/admin/advanced');
		await page.getByLabel('Restore backup', { exact: true }).setInputFiles({
			name: 'backup.json',
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify(backup)),
		});

		const dialog = page.getByRole('dialog', { name: 'Restore backup?' });
		await expect(dialog.getByText('Slot 199 overlaps', { exact: false })).toBeAttached();
		await expect(dialog.getByRole('button', { name: 'Restore', exact: true })).toBeInViewport();
		await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport();
		// Focus starts on Cancel, not on the scrollable log.
		await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
		await pageScreenshot(page, 'admin-advanced-long-log');
	});

	test('cancelling the preview does not import', async ({ page }) => {
		const posts = await mockTakeout(page, { dryRunResponse: { warnings: [] } });
		await page.goto('/admin/advanced');
		await page.getByLabel('Restore backup', { exact: true }).setInputFiles({
			name: 'backup.json',
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify(backup)),
		});
		const dialog = page.getByRole('dialog', { name: 'Restore backup?' });
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog).toBeHidden();
		expect(posts.map((p) => p.dryRun)).toEqual(['true']);
	});

	test('a failed dry run shows the error in the panel and opens no dialog', async ({ page }) => {
		const posts = [];
		await page.route(
			(url) => url.pathname === '/api/takeout',
			(route) => {
				posts.push(new URL(route.request().url()).searchParams.get('DryRun'));
				return route.fulfill({
					status: 400,
					contentType: 'application/problem+json',
					body: JSON.stringify({
						type: 'https://booqr.dk/problems/validation',
						title: 'One or more validation errors occurred.',
						status: 400,
						errors: { schemaVersion: ['Unsupported takeout schema version 99.'] },
					}),
				});
			},
		);
		await page.goto('/admin/advanced');
		await page.getByLabel('Restore backup', { exact: true }).setInputFiles({
			name: 'backup.json',
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify({ ...backup, schemaVersion: 99 })),
		});

		const panel = page.getByRole('region', { name: 'Backup' });
		await expect(panel.getByRole('alert')).toContainText('Unsupported takeout schema version 99.');
		await expect(panel.getByRole('link', { name: /error details/i })).toHaveAttribute(
			'href',
			'https://booqr.dk/problems/validation',
		);
		await expect(page.getByRole('dialog')).toBeHidden();
		expect(posts).toEqual(['true']);
		await pageScreenshot(page, 'admin-advanced-failed');
	});

	test('an invalid file is rejected without calling the API', async ({ page }) => {
		const posts = await mockTakeout(page);
		await page.goto('/admin/advanced');
		await page.getByLabel('Restore backup', { exact: true }).setInputFiles({
			name: 'notes.json',
			mimeType: 'application/json',
			buffer: Buffer.from('{"hello":"world"}'),
		});
		await expect(page.getByRole('alert').filter({ hasText: 'The file is not a valid backup.' })).toBeVisible();
		expect(posts).toEqual([]);
	});
});
