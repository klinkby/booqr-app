import { expect, test } from './fixtures.js';
import { pageScreenshot, setupAdminToken, setupApiMocks, setupAuthToken } from './mocks.js';

const EMPTY_OVERVIEW = {
	today: { appointments: 0, bookedMinutes: 0, remainingFreeMinutes: 0 },
	bookedTime: [],
	weeks: [],
	nextAvailable: [],
	freedSlots: [],
	cancellations: { total: 0, cancelled: 0 },
	newCustomers: { signUps: 0, withBooking: 0 },
};

function filledOverview() {
	const weeks = [];
	const today = new Date();
	const day = today.getDay();
	const daysFromMonday = day === 0 ? 6 : day - 1;
	const monday = new Date(today);
	monday.setDate(today.getDate() - daysFromMonday);
	for (let i = 11; i >= 0; i--) {
		const ws = new Date(monday);
		ws.setDate(monday.getDate() - i * 7);
		weeks.push({
			weekStart: ws.toISOString().slice(0, 10),
			appointments: 20 + (i % 3) * 5,
			upcoming: i === 0 ? 8 : 0,
			bookedMinutes: 600 + (i % 4) * 120,
			freeMinutes: 180,
		});
	}
	return {
		today: { appointments: 8, bookedMinutes: 390, remainingFreeMinutes: 150 },
		bookedTime: [{ employeeId: 1, bookedMinutes: 1860, openedMinutes: 2040 }],
		weeks,
		nextAvailable: [
			{ serviceId: 1, nextStart: new Date(Date.now() + 86400000).toISOString() },
			{ serviceId: 2, nextStart: null },
		],
		freedSlots: [
			{
				startTime: new Date(Date.now() + 2 * 86400000).toISOString(),
				endTime: new Date(Date.now() + 2 * 86400000 + 3600000).toISOString(),
				employeeId: 1,
				locationId: 1,
				serviceId: 1,
			},
		],
		cancellations: { total: 148, cancelled: 9 },
		newCustomers: { signUps: 19, withBooking: 14 },
	};
}

test.describe('Overview page', () => {
	test.beforeEach(async ({ page, context }) => {
		await setupApiMocks(page);
		await setupAdminToken(page);
		await context.clearCookies();
	});

	test('shows all widgets with filled data', async ({ page }) => {
		await page.route('**/api/statistics/overview', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(filledOverview()) }),
		);
		await page.goto('/admin/overview');
		await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Appointments today' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Booked, next 7 days' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Cancelled, last 30 days' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'New customers, last 30 days' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Next available time' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Reopened times, next 30 days' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Booked and free time per week' })).toBeVisible();
		await pageScreenshot(page, 'admin-overview-filled');
	});

	test('shows the empty page without widgets 2 and 5', async ({ page }) => {
		await page.route('**/api/statistics/overview', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(EMPTY_OVERVIEW) }),
		);
		await page.goto('/admin/overview');
		await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Appointments today' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Booked, next 7 days' })).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Reopened times, next 30 days' })).toHaveCount(0);
		await pageScreenshot(page, 'admin-overview-empty');
	});

	test('hides the menu item for non-admins', async ({ page }) => {
		await setupAuthToken(page);
		await page.goto('/admin/overview');
		await expect(page.getByRole('link', { name: 'Overview' })).toHaveCount(0);
	});
});
