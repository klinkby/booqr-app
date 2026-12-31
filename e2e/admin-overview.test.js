import { expect, test } from './fixtures.js';
import { pageScreenshot, setupAdminToken, setupApiMocks, setupAuthToken } from './mocks.js';

// Fixed "now": Wed 30 Dec 2026, 11:00 in Copenhagen. The chart's running week is ISO week 53 (Mon 28 Dec),
// with weeks 49-52 before it and 1-4 after.
const NOW = new Date('2026-12-30T10:00:00Z');

const SERVICES = [
	{ id: 1, name: 'Haircut', duration: '00:30:00', description: 'A classic haircut.', employees: [1] },
	{ id: 2, name: 'Massage', duration: '01:00:00', description: 'Relaxing massage.', employees: [2] },
];
const EMPLOYEES = [
	{ id: 1, name: 'Anna Jensen', email: 'anna@example.com', role: 'Employee' },
	{ id: 2, name: 'Bo Berg', email: 'bo@example.com', role: 'Employee' },
];

/** The 9 Monday-start weeks from 2026-11-30 to 2027-01-25 (ISO weeks 49-53 and 1-4), as `YYYY-MM-DD`. */
function weekStarts() {
	const first = Date.UTC(2026, 10, 30);
	return Array.from({ length: 9 }, (_, i) => new Date(first + i * 7 * 86400000).toISOString().slice(0, 10));
}

function zeroWeeks() {
	return weekStarts().map((weekStart) => ({
		weekStart,
		appointments: 0,
		upcoming: 0,
		bookedMinutes: 0,
		freeMinutes: 0,
	}));
}

function filledWeeks() {
	return weekStarts().map((weekStart, i) => {
		const current = i === 4;
		const appointments = current ? 12 : 20 + (i % 3) * 5;
		let upcoming = 0;
		if (current) upcoming = 8;
		else if (i > 4) upcoming = appointments;
		return {
			weekStart,
			appointments,
			upcoming,
			bookedMinutes: current ? 1200 : 600 + (i % 4) * 120,
			freeMinutes: current ? 600 : 180,
		};
	});
}

const EMPTY_OVERVIEW = {
	today: { appointments: 0, bookedMinutes: 0, remainingFreeMinutes: 0 },
	bookedTime: [],
	weeks: zeroWeeks(),
	nextAvailable: [],
	freedSlots: [],
	cancellations: { total: 0, cancelled: 0 },
	newCustomers: { signUps: 0, withBooking: 0 },
};

function filledOverview() {
	return {
		today: { appointments: 8, bookedMinutes: 390, remainingFreeMinutes: 150 },
		bookedTime: [
			{ employeeId: 1, bookedMinutes: 1860, openedMinutes: 2040 },
			{ employeeId: 2, bookedMinutes: 600, openedMinutes: 1020 },
		],
		weeks: filledWeeks(),
		nextAvailable: [
			{ serviceId: 1, nextStart: '2026-12-31T09:00:00Z' },
			{ serviceId: 2, nextStart: null },
		],
		freedSlots: [
			{
				startTime: '2026-12-31T09:00:00Z',
				endTime: '2026-12-31T10:00:00Z',
				employeeId: 1,
				locationId: 1,
				serviceId: 1,
			},
		],
		cancellations: { total: 148, cancelled: 9 },
		newCustomers: { signUps: 19, withBooking: 14 },
	};
}

const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

/** Real names and ids for the lookups that the overview joins onto its rows. */
async function mockLookups(page) {
	await page.route('**/api/services*', (route) => route.fulfill(json({ items: SERVICES })));
	await page.route('**/api/users*', (route) => {
		if (new URL(route.request().url()).searchParams.get('Role') !== 'Employee') return route.fallback();
		return route.fulfill(json({ items: EMPLOYEES }));
	});
}

/** The chart's column for a week, found by its hover title (one value per line). */
const weekColumn = (page, label) => page.locator(`[title^="${label}"]`);

/** The chart's label row: one span per week, the label text visible to sighted users. */
const labelRow = (page) => page.locator('[aria-hidden="true"] > div.mt-2');

test.describe('Overview page', () => {
	test.use({ timezoneId: 'Europe/Copenhagen' });

	test.beforeEach(async ({ page, context }) => {
		await page.clock.setFixedTime(NOW);
		await setupApiMocks(page);
		await setupAdminToken(page);
		await mockLookups(page);
		await context.clearCookies();
	});

	test('shows all widgets with filled data', async ({ page }) => {
		await page.route('**/api/statistics/overview', (route) => route.fulfill(json(filledOverview())));
		await page.goto('/admin/overview');
		await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Appointments today' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Booked, next 7 days' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Cancelled, last 30 days' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'New customers, last 30 days' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Next available time' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Reopened times, next 30 days' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Booked and free time per week' })).toBeVisible();

		// Widget 1: remaining free time is formatted by DateUtils.formatMinutes.
		await expect(page.getByText('2 h 30 min still free')).toBeVisible();

		// Widget 2: the total across employees first, then each employee.
		const booked = page.locator('section', { has: page.getByRole('heading', { name: 'Booked, next 7 days' }) });
		await expect(booked.getByText('41/51 h', { exact: true })).toBeVisible();
		await expect(booked.getByRole('listitem').filter({ hasText: 'Anna Jensen' })).toContainText('31/34 h');
		await expect(booked.getByRole('listitem').filter({ hasText: 'Bo Berg' })).toContainText('10/17 h');

		// Each employee's bar fills booked/opened of its track; the ring's dash is the total share.
		const trackFill = async (name) => {
			const row = booked.getByRole('listitem').filter({ hasText: name });
			const track = await row.locator('div.h-1').boundingBox();
			const fill = await row.locator('div.h-1 > div').boundingBox();
			return fill.width / track.width;
		};
		expect(Math.abs((await trackFill('Anna Jensen')) - 31 / 34)).toBeLessThanOrEqual(0.01);
		expect(Math.abs((await trackFill('Bo Berg')) - 10 / 17)).toBeLessThanOrEqual(0.01);
		const ringDash = await booked.locator('svg circle.stroke-indigo-600').getAttribute('stroke-dasharray');
		expect(parseFloat(ringDash.split(' ')[0])).toBeCloseTo((41 / 51) * 100, 2);

		// Widget 7: the second line is the booking count, not "14 / 19".
		const customers = page.locator('section', {
			has: page.getByRole('heading', { name: 'New customers, last 30 days' }),
		});
		await expect(customers.getByText('Sign-ups: 19')).toBeVisible();
		await expect(customers.getByText('With booking: 14')).toBeVisible();

		// Widget 4: date and time without seconds; no times shows the shared message.
		const next = page.locator('section', { has: page.getByRole('heading', { name: 'Next available time' }) });
		await expect(next.getByRole('listitem').filter({ hasText: 'Haircut' })).toContainText('Dec 31, 2026 10:00');
		await expect(next.getByRole('listitem').filter({ hasText: 'Massage' })).toContainText('No available times');

		// Widget 5: the time without seconds, the employee and the service name, linking to that Monday-Monday week.
		const freed = page.locator('section', { has: page.getByRole('heading', { name: 'Reopened times, next 30 days' }) });
		const slot = freed.getByRole('link', { name: 'Dec 31, 2026 10:00' });
		await expect(slot).toHaveAttribute(
			'href',
			/\/admin\/plan\?from=2026-12-27T23%3A00%3A00\.000Z&to=2027-01-03T23%3A00%3A00\.000Z$/,
		);
		await expect(freed.getByRole('listitem')).toContainText('— Anna Jensen · Haircut');
		await expect(freed).not.toContainText(/\d{2}:\d{2}:\d{2}/);

		// Widget 3: hover titles, one value per line, and the screen-reader table with the same numbers.
		await expect(weekColumn(page, 'Week 53')).toHaveAttribute(
			'title',
			'Week 53\nAppointments: 12\nBooked: 20\nFree: 10',
		);
		const table = page.getByRole('table', { name: 'Booked and free time per week' });
		await expect(table.getByRole('row')).toHaveCount(10);
		await expect(table.getByRole('row', { name: 'Week 53' }).getByRole('cell')).toHaveText(['12', '20', '10']);
		await expect(page.getByText('Still to come this week: 8')).toBeVisible();
		await expect(page.getByText('Average booked: 13 hours')).toBeVisible();
		await expect(labelRow(page).locator('.font-bold')).toHaveText(/Week\s*53/);

		// The average line's bottom edge sits at the top of a booked bar with the average value (±2px).
		const bars = weekColumn(page, 'Week 53').locator('xpath=..');
		const line = bars.locator(':scope > div.border-dashed');
		const barsBox = await bars.boundingBox();
		const lineBox = await line.boundingBox();
		const weeks = filledWeeks();
		const max = Math.max(...weeks.map((w) => w.bookedMinutes + w.freeMinutes));
		const past = weeks.slice(0, 4);
		const avg = past.reduce((sum, w) => sum + w.bookedMinutes, 0) / past.length;
		const expectedTop = barsBox.y + barsBox.height - barsBox.height * (avg / max);
		expect(Math.abs(lineBox.y + lineBox.height - expectedTop)).toBeLessThanOrEqual(2);
		await expect(line).toHaveCSS('pointer-events', 'none');

		// Bars have a height: the booked part of the running week is drawn.
		const bookedBar = weekColumn(page, 'Week 53').locator('.bg-indigo-600');
		expect((await bookedBar.boundingBox()).height).toBeGreaterThan(0);
		await pageScreenshot(page, 'admin-overview');
	});

	test('hides the average line when no finished week has bookings', async ({ page }) => {
		const overview = filledOverview();
		overview.weeks = overview.weeks.map((w, i) => (i < 4 ? { ...w, bookedMinutes: 0 } : w));
		await page.route('**/api/statistics/overview', (route) => route.fulfill(json(overview)));
		await page.goto('/admin/overview');
		await expect(page.getByRole('heading', { name: 'Booked and free time per week' })).toBeVisible();
		await expect(page.getByText(/Average booked/)).toHaveCount(0);
		await expect(page.locator('[aria-hidden="true"] .border-dashed')).toHaveCount(0);
	});

	test('hides the ring and the total when there is only one employee', async ({ page }) => {
		const overview = filledOverview();
		overview.bookedTime = overview.bookedTime.slice(0, 1);
		await page.route('**/api/statistics/overview', (route) => route.fulfill(json(overview)));
		await page.goto('/admin/overview');
		const booked = page.locator('section', { has: page.getByRole('heading', { name: 'Booked, next 7 days' }) });
		await expect(booked.getByRole('listitem')).toHaveText(/Anna Jensen\s*31\/34 h/);
		await expect(booked.getByText('31/34 h')).toHaveCount(1);
		await expect(booked.locator('svg')).toHaveCount(0);
		await pageScreenshot(page, 'admin-overview-one-employee');
	});

	test('shows the empty page without widgets 2 and 5', async ({ page }) => {
		await page.route('**/api/statistics/overview', (route) => route.fulfill(json(EMPTY_OVERVIEW)));
		await page.goto('/admin/overview');
		await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Appointments today' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Booked, next 7 days' })).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Reopened times, next 30 days' })).toHaveCount(0);
		await expect(page.getByRole('table', { name: 'Booked and free time per week' }).getByRole('row')).toHaveCount(10);
		await expect(page.getByText(/Average booked/)).toHaveCount(0);
		await expect(page.locator('[aria-hidden="true"] .border-dashed')).toHaveCount(0);
		await pageScreenshot(page, 'admin-overview-empty');
	});

	test('shows the error message from the API', async ({ page }) => {
		await page.route('**/api/statistics/overview', (route) =>
			route.fulfill({
				status: 400,
				contentType: 'application/problem+json',
				body: JSON.stringify({ title: 'Statistics are not available', status: 400 }),
			}),
		);
		await page.goto('/admin/overview');
		await expect(page.getByRole('alert')).toContainText('Statistics are not available');
		await expect(page.getByText('[object Object]')).toHaveCount(0);
	});

	test('renders two freed slots that share a start time and employee', async ({ page }) => {
		const overview = filledOverview();
		overview.freedSlots = [
			{
				startTime: '2026-12-31T09:00:00Z',
				endTime: '2026-12-31T10:00:00Z',
				employeeId: 1,
				locationId: 1,
				serviceId: 1,
			},
			{
				startTime: '2026-12-31T09:00:00Z',
				endTime: '2026-12-31T09:30:00Z',
				employeeId: 1,
				locationId: 1,
				serviceId: 2,
			},
		];
		await page.route('**/api/statistics/overview', (route) => route.fulfill(json(overview)));
		await page.goto('/admin/overview');
		const freed = page.locator('section', { has: page.getByRole('heading', { name: 'Reopened times, next 30 days' }) });
		await expect(freed.getByRole('listitem')).toHaveCount(2);
		await expect(freed.getByRole('listitem').nth(1)).toContainText('— Anna Jensen · Massage');
	});

	test('does not show a placeholder name while the employee list loads', async ({ page }) => {
		let releaseUsers;
		const usersReleased = new Promise((resolve) => {
			releaseUsers = resolve;
		});
		await page.route('**/api/users*', async (route) => {
			if (new URL(route.request().url()).searchParams.get('Role') !== 'Employee') return route.fallback();
			await usersReleased;
			return route.fulfill(json({ items: EMPLOYEES }));
		});
		await page.route('**/api/statistics/overview', (route) => route.fulfill(json(filledOverview())));
		await page.goto('/admin/overview');
		const booked = page.locator('section', { has: page.getByRole('heading', { name: 'Booked, next 7 days' }) });
		await expect(booked.getByRole('listitem')).toHaveCount(2);
		await expect(booked).not.toContainText('#1');

		releaseUsers();
		await expect(booked.getByRole('listitem').filter({ hasText: 'Anna Jensen' })).toContainText('31/34 h');
		await expect(booked).not.toContainText('#1');
	});

	test('does not refetch the overview when the window becomes visible', async ({ page }) => {
		let requests = 0;
		await page.route('**/api/statistics/overview', (route) => {
			requests += 1;
			return route.fulfill(json(filledOverview()));
		});
		await page.goto('/admin/overview');
		await expect(page.getByRole('heading', { name: 'Appointments today' })).toBeVisible();
		const loaded = requests;

		await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
		// Negative assertion: give a refetch time to start before counting again.
		await page.waitForTimeout(300);
		expect(requests).toBe(loaded);
	});

	test('hides the menu item for non-admins and denies the page', async ({ page }) => {
		await setupAuthToken(page);
		await page.goto('/admin/overview');
		await expect(page.getByRole('link', { name: 'Overview' })).toHaveCount(0);
		await expect(page.getByRole('alert')).toContainText('Access denied');
		await expect(page.getByRole('heading', { name: 'Appointments today' })).toHaveCount(0);
	});
});

test.describe('Overview page on a phone in Danish', () => {
	test.use({ viewport: { width: 390, height: 844 }, locale: 'da-DK', timezoneId: 'Europe/Copenhagen' });

	test.beforeEach(async ({ page, context }) => {
		await page.clock.setFixedTime(NOW);
		await setupApiMocks(page);
		await setupAdminToken(page);
		await mockLookups(page);
		await context.clearCookies();
	});

	test('fits a 390px phone in Danish', async ({ page }) => {
		await page.route('**/api/statistics/overview', (route) => route.fulfill(json(filledOverview())));
		await page.goto('/admin/overview');
		await expect(page.getByRole('heading', { name: 'Booket og ledig tid pr. uge' })).toBeVisible();

		await expect(page.getByText('41/51 t', { exact: true })).toBeVisible();

		// Below md only the week number shows; the running week is the fifth label.
		const shown = await labelRow(page).evaluate((el) => [...el.children].map((c) => c.innerText.trim()));
		expect(shown).toEqual(['49', '50', '51', '52', '53', '1', '2', '3', '4']);

		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
		);
		expect(overflow).toBeLessThanOrEqual(0);
		await pageScreenshot(page, 'admin-overview-phone');
	});
});
