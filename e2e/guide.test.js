import { expect, test } from './fixtures.js';
import da from '../messages/da.json' with { type: 'json' };
import { pageScreenshot, setupAdminToken, setupApiMocks, setupAuthToken, setupCustomerToken } from './mocks.js';

// Danish "Klinik" screenshots for the end-user guide on www.booqr.dk. They land in
// e2e/screenshots/guide/ and are copied to booqr-www content/guide/screenshots/.
test.use({ locale: 'da-DK' });

const json = (route, body, status = 200) =>
	route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const USERS = [
	{ id: '1', name: 'Mette Hansen', email: 'mette.hansen@example.com', phone: '4528194755', role: 'Employee' },
	{ id: '2', name: 'Jonas Nielsen', email: 'jonas.nielsen@example.com', phone: '4561725384', role: 'Employee' },
	{ id: '3', name: 'Anne Jensen', email: 'anne.jensen@example.com', phone: '4520304050', role: 'Customer' },
	{ id: '4', name: 'Camilla Pedersen', email: 'camilla.pedersen@example.com', phone: '4542816093', role: 'Customer' },
	{ id: '5', name: 'Søren Andersen', email: 'soeren.andersen@example.com', phone: '4531927746', role: 'Customer' },
	{ id: '6', name: 'Louise Madsen', email: 'louise.madsen@example.com', phone: '4560138275', role: 'Customer' },
	{
		id: '7',
		name: 'Thomas Christensen',
		email: 'thomas.christensen@example.com',
		phone: '4522846619',
		role: 'Customer',
	},
	{ id: '8', name: 'Ida Larsen', email: 'ida.larsen@example.com', phone: '4553071928', role: 'Customer' },
	{ id: '9', name: 'Mikkel Sørensen', email: 'mikkel.soerensen@example.com', phone: '4527735108', role: 'Customer' },
];
const ANNE = { ...USERS[2], id: '1' }; // the signed-in customer (token sub "1")
const EMPLOYEES = USERS.slice(0, 2).map(({ id, name, email, role }) => ({ id, name, email, role }));

const LOCATIONS = [
	{ id: 1, name: 'Klinik Nørrebro', address1: 'Nørrebrogade 12', zip: '2200', city: 'København N' },
	{ id: 2, name: 'Klinik Frederiksberg', address1: 'Gammel Kongevej 80', zip: '1850', city: 'Frederiksberg C' },
];

const SERVICES = [
	{
		id: 'svc1',
		name: 'Fysioterapi – første konsultation',
		duration: '01:00:00',
		description: 'Vi gennemgår dine symptomer og din historik, undersøger dig og lægger en plan for forløbet.',
		employees: ['1'],
	},
	{
		id: 'svc2',
		name: 'Fysioterapi – opfølgning',
		duration: '00:30:00',
		description: 'Opfølgende behandling og øvelser til dig, der allerede er i et forløb.',
		employees: ['1', '2'],
	},
	{
		id: 'svc3',
		name: 'Sportsmassage',
		duration: '00:45:00',
		description: 'Dyb massage, der løsner spændte muskler og forebygger skader.',
		employees: ['2'],
	},
];

/** A local Date `days` from today at hh:mm. */
const at = (days, hours, minutes = 0, from = new Date()) => {
	const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days, hours, minutes, 0, 0);
	return d.toISOString();
};

// The plan opens on the current week; on a weekend that week is over, so show the next one.
const todayDow = new Date().getDay();
const weekOffset = todayDow === 0 || todayDow === 6 ? 1 : 0;
const monday = (() => {
	const d = new Date();
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + 7 * weekOffset);
})();
const planDay = (n, hours, minutes = 0) => at(n, hours, minutes, monday);

/**
 * Vacancies for six weeks. In the plan week the booked time is carved out of Mette's days
 * (see APPOINTMENTS), so appointments sit in the gaps instead of on top of vacancies.
 * [weekday, from, to, employeeId, locationId], times in hours.
 */
const PLAN_WEEK = [
	[0, 9, 10, '1', 1],
	[0, 11, 12, '1', 1],
	[1, 13.5, 16, '1', 2],
	[2, 9, 9.5, '1', 1],
	[2, 10, 12, '1', 1],
	[3, 13, 14, '1', 2],
	[3, 15, 16, '1', 2],
	[2, 13, 17, '2', 1],
	[4, 9, 12, '2', 2],
];
const OPEN_WEEK = [
	[0, 9, 12, '1', 1],
	[1, 13, 16, '1', 2],
	[2, 9, 12, '1', 1],
	[3, 13, 16, '1', 2],
	[2, 13, 17, '2', 1],
	[4, 9, 12, '2', 2],
];
const vacancies = () =>
	[...Array(6).keys()].flatMap((week) =>
		(week === 0 ? PLAN_WEEK : OPEN_WEEK).map(([n, from, to, employeeId, locationId], i) => ({
			id: `v-${week}-${i}`,
			startTime: planDay(week * 7 + n, Math.floor(from), (from % 1) * 60),
			endTime: planDay(week * 7 + n, Math.floor(to), (to % 1) * 60),
			employeeId,
			locationId,
			bookingId: null,
		})),
	);

/** Mette's appointments in the plan week (customerId → USERS). */
const APPOINTMENTS = [
	{
		id: 'a1',
		day: 0,
		h: 10,
		m: 0,
		len: 60,
		service: 'svc1',
		customerId: '3',
		notes: 'Jeg kommer lidt før tid og venter gerne i venteområdet.',
	},
	{ id: 'a2', day: 1, h: 13, m: 0, len: 30, service: 'svc2', customerId: '4', notes: '' },
	{ id: 'a3', day: 2, h: 9, m: 30, len: 30, service: 'svc2', customerId: '5', notes: '' },
	{ id: 'a4', day: 3, h: 14, m: 0, len: 60, service: 'svc1', customerId: '6', notes: '' },
].map((a) => ({
	id: a.id,
	startTime: planDay(a.day, a.h, a.m),
	endTime: planDay(a.day, a.h, a.m + a.len),
	serviceId: a.service,
	locationId: a.day % 2 === 0 ? 1 : 2,
	employeeId: '1',
	customerId: a.customerId,
	hasNotes: !!a.notes,
	notes: a.notes,
}));

/** Anne's own upcoming bookings (all more than 24h out, so each has a full menu). */
const myBookings = () => [
	{ id: 'b1', startTime: at(3, 10), endTime: at(3, 10, 30), serviceId: 'svc2', locationId: 1, employeeId: '1' },
	{ id: 'b2', startTime: at(10, 14), endTime: at(10, 15), serviceId: 'svc1', locationId: 2, employeeId: '1' },
	{ id: 'b3', startTime: at(17, 9), endTime: at(17, 9, 45), serviceId: 'svc3', locationId: 1, employeeId: '2' },
];

/** Registers the Klinik fixtures over the generic mocks. `signedInAs` decides who user "1" is. */
async function setupKlinikMocks(page, signedInAs) {
	await setupApiMocks(page);
	const customer = signedInAs === 'customer';
	const me = customer ? ANNE : USERS[0];
	await page.route('**/api/my-tenant*', (route) => json(route, { displayName: 'Klinik', slug: 'klinik' }));
	await page.route('**/api/vacancies*', (route) => json(route, { items: vacancies() }));
	await page.route('**/api/vacancies/*', (route) =>
		json(
			route,
			vacancies().find((v) => route.request().url().endsWith(`/${v.id}`)),
		),
	);
	await page.route('**/api/settings', (route) => json(route, { bookingStepMinutes: 15 }));
	await page.route('**/api/locations*', (route) => json(route, { items: LOCATIONS }));
	await page.route('**/api/services*', (route) => json(route, { items: SERVICES }));
	await page.route('**/api/employees*', (route) => json(route, { items: EMPLOYEES }));
	await page.route('**/api/users*', (route) => {
		const params = new URL(route.request().url()).searchParams;
		const ids = params.getAll('Id');
		const role = params.get('Role');
		const name = params.get('K')?.toLowerCase();
		const items = USERS.filter(
			(u) =>
				(!ids.length || ids.includes(u.id)) &&
				(!role || u.role === role) &&
				(!name || u.name.toLowerCase().includes(name)),
		);
		return json(route, { items });
	});
	await page.route('**/api/users/*', (route) => {
		if (route.request().method() !== 'GET') return route.fallback();
		const id = route.request().url().split('/').pop();
		return json(route, id === '1' ? me : USERS.find((u) => u.id === id));
	});
	await page.route('**/api/users/*/my-bookings*', (route) =>
		json(route, { items: customer ? myBookings() : APPOINTMENTS }),
	);
	await page.route('**/api/bookings/*', (route) => {
		const id = route.request().url().split('/').pop();
		const booking = APPOINTMENTS.find((a) => a.id === id);
		return json(route, { id, customerId: booking?.customerId, serviceId: booking?.serviceId, notes: booking?.notes });
	});
}

test.describe('Guide screenshots: customer (phone)', () => {
	// Reduced motion: the thank-you page's confetti and checkmark settle instantly.
	test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

	test.beforeEach(async ({ page, context }) => {
		await context.clearCookies();
		await setupKlinikMocks(page, 'customer');
	});

	test('login and password reset', async ({ page }) => {
		await page.goto('/login');
		await expect(page.getByRole('heading', { level: 1, name: da.titleSignIn })).toBeVisible();
		await pageScreenshot(page, 'guide/login');

		await page.goto('/change-password');
		await expect(page.getByRole('button', { name: da.requestPasswordReset })).toBeVisible();
		await pageScreenshot(page, 'guide/change-password');
	});

	test('home and the booking flow', async ({ page }) => {
		await page.route('**/api/bookings', (route) =>
			route.request().method() === 'POST' ? json(route, { id: 'new-booking' }, 201) : route.fallback(),
		);
		await setupCustomerToken(page);

		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1, name: da.selectAServiceHeading })).toBeVisible();
		await pageScreenshot(page, 'guide/home');

		// The Wednesday of the week after the plan week: Mette has open time at Nørrebro 09-12.
		const target = new Date(planDay(9, 9));
		const monthDiff =
			target.getFullYear() * 12 + target.getMonth() - (new Date().getFullYear() * 12 + new Date().getMonth());

		await page.getByRole('button', { name: /første konsultation/ }).click();
		await page.getByRole('button', { name: LOCATIONS[0].name }).click();
		for (let i = 0; i < monthDiff; i++) await page.getByRole('button', { name: da.nextMonth }).click();
		const day = page.getByRole('button', { name: String(target.getDate()), exact: true });
		await day.click();
		await expect(day).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByRole('button', { name: /09:00/ })).toBeVisible();
		await pageScreenshot(page, 'guide/book-service-times', { expand: true });

		await page.getByRole('button', { name: /09:00/ }).click();
		await expect(page.getByRole('heading', { level: 1, name: da.confirmAppointment })).toBeVisible();
		await pageScreenshot(page, 'guide/book-service-confirm', { expand: true });

		await page.check('#acceptCancellation');
		await page.getByRole('button', { name: da.bookNow }).click();
		await expect(page.getByRole('heading', { level: 1, name: da.thankYouForBooking })).toBeVisible();
		await pageScreenshot(page, 'guide/book-done');
	});

	test('profile with a booking menu', async ({ page }) => {
		await setupCustomerToken(page);
		await page.goto('/profile');
		await expect(page.getByRole('heading', { level: 1, name: da.titleMyProfile })).toBeVisible();
		await page.getByRole('button', { name: da.bookingActions, exact: true }).first().click();
		await expect(page.getByRole('menuitem', { name: da.rescheduleBooking })).toBeVisible();
		await pageScreenshot(page, 'guide/profile-booking-menu-open');
	});
});

test.describe('Guide screenshots: employee (desktop)', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test.beforeEach(async ({ page, context }) => {
		await context.clearCookies();
		await setupKlinikMocks(page, 'staff');
		await setupAuthToken(page);
	});

	async function openPlan(page) {
		await page.goto('/admin/plan');
		await expect(page.getByRole('heading', { level: 1, name: da.titlePlan })).toBeVisible();
		for (let i = 0; i < weekOffset; i++) await page.getByRole('button', { name: da.calendarNextWeek }).click();
		const appointment = page.locator('.ec-event', { hasText: 'Anne Jensen, Fysioterapi – første konsultation' });
		await expect(appointment).toBeVisible();
		return appointment;
	}

	test('plan with vacancies and appointments', async ({ page }) => {
		await openPlan(page);
		await pageScreenshot(page, 'guide/admin-plan-appointments-overlay');
	});

	test('create a vacancy', async ({ page }) => {
		await openPlan(page);
		await page.locator('.ec-time-grid').first().click();
		await expect(page.getByRole('heading', { name: da.createNewVacancy })).toBeVisible();
		await pageScreenshot(page, 'guide/admin-plan-create-vacancy', { expand: true });
	});

	test('appointment details with its menu', async ({ page }) => {
		const appointment = await openPlan(page);
		await appointment.click();
		await expect(page.getByRole('heading', { name: da.appointmentDetails })).toBeVisible();
		await page.getByRole('button', { name: da.bookingActions, exact: true }).click();
		await expect(page.getByRole('menuitem', { name: da.duplicateBooking })).toBeVisible();
		await pageScreenshot(page, 'guide/admin-plan-appointment-menu-open', { expand: true });
	});

	test('contacts', async ({ page }) => {
		await page.goto('/admin/contacts');
		await expect(page.getByRole('table').getByRole('link', { name: 'Anne Jensen' })).toBeVisible();
		await pageScreenshot(page, 'guide/admin-contacts');
	});
});

test.describe('Guide screenshots: admin (desktop)', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test.beforeEach(async ({ page, context }) => {
		await context.clearCookies();
		await setupKlinikMocks(page, 'staff');
		await setupAdminToken(page);
	});

	test('change a contact role', async ({ page }) => {
		await page.goto('/admin/contacts/4');
		await expect(page.locator('#role')).toHaveValue('Customer');
		await page.locator('#role').selectOption('Employee');
		await page.getByRole('button', { name: da.changeRole, exact: true }).click();
		await expect(page.getByRole('dialog', { name: da.changeRoleConfirmTitle })).toContainText('Camilla Pedersen');
		await pageScreenshot(page, 'guide/admin-contacts-edit-change-role');
	});

	test('edit a service', async ({ page }) => {
		await page.route('**/api/services/svc1', (route) => json(route, SERVICES[0]));
		await page.goto('/admin/services/svc1');
		await expect(page.locator('#name')).toHaveValue(SERVICES[0].name);
		await pageScreenshot(page, 'guide/admin-services-edit');
	});

	test('edit a location', async ({ page }) => {
		await page.route('**/api/locations/1', (route) => json(route, LOCATIONS[0]));
		await page.goto('/admin/locations/1');
		await expect(page.locator('#name')).toHaveValue(LOCATIONS[0].name);
		await pageScreenshot(page, 'guide/admin-locations-edit');
	});

	test.describe('overview', () => {
		test.use({ timezoneId: 'Europe/Copenhagen' });

		test('numbers for the shop owner', async ({ page }) => {
			// Fixed "now": Wed 18 Nov 2026, 10:00 in Copenhagen. The chart's running week is ISO week 47 (Mon 16 Nov),
			// with weeks 43-46 before it and 48-51 after.
			await page.clock.setFixedTime(new Date('2026-11-18T09:00:00Z'));
			// A new service that no employee performs yet has no available times.
			const services = [
				{ id: 'svc4', name: 'Akupunktur', duration: '00:45:00', description: '', employees: [] },
				...SERVICES,
			];
			await page.route('**/api/services*', (route) => json(route, { items: services }));
			// [appointments, booked minutes, free minutes] per week, 43-51.
			const weeks = [
				[45, 1800, 450],
				[48, 1950, 360],
				[44, 1770, 510],
				[49, 1980, 330],
				[42, 1710, 420],
				[31, 1260, 870],
				[18, 720, 1410],
				[9, 360, 1770],
				[4, 150, 1980],
			].map(([appointments, bookedMinutes, freeMinutes], i) => {
				let upcoming = 0;
				if (i === 4) upcoming = 24;
				else if (i > 4) upcoming = appointments;
				return {
					weekStart: new Date(Date.UTC(2026, 9, 19 + i * 7)).toISOString().slice(0, 10),
					appointments,
					upcoming,
					bookedMinutes,
					freeMinutes,
				};
			});
			await page.route('**/api/statistics/overview', (route) =>
				json(route, {
					today: { appointments: 9, bookedMinutes: 375, remainingFreeMinutes: 105 },
					bookedTime: [
						{ employeeId: 1, bookedMinutes: 870, openedMinutes: 1260 },
						{ employeeId: 2, bookedMinutes: 600, openedMinutes: 990 },
					],
					weeks,
					nextAvailable: [
						{ serviceId: 'svc4', nextStart: null },
						{ serviceId: 'svc1', nextStart: '2026-11-19T09:00:00Z' },
						{ serviceId: 'svc2', nextStart: '2026-11-18T12:30:00Z' },
						{ serviceId: 'svc3', nextStart: '2026-11-20T10:15:00Z' },
					],
					freedSlots: [
						{
							startTime: '2026-11-19T13:00:00Z',
							endTime: '2026-11-19T13:30:00Z',
							employeeId: 1,
							locationId: 2,
							serviceId: 'svc2',
						},
						{
							startTime: '2026-11-24T08:00:00Z',
							endTime: '2026-11-24T08:45:00Z',
							employeeId: 2,
							locationId: 1,
							serviceId: 'svc3',
						},
					],
					// The 204 appointments held since 19 October (weeks 43-47 above, less the 24 to come) plus the cancelled ones.
					cancellations: { total: 215, cancelled: 11 },
					newCustomers: { signUps: 17, withBooking: 13 },
				}),
			);
			await page.goto('/admin/overview');
			await expect(page.getByRole('heading', { level: 1, name: da.titleOverview })).toBeVisible();
			await expect(page.getByRole('heading', { name: da.overviewBookedFreePerWeek })).toBeVisible();
			await expect(page.getByRole('listitem').filter({ hasText: USERS[1].name })).toHaveCount(2);
			await expect(page.getByRole('listitem').filter({ hasText: services[0].name })).toContainText(da.noAvailableTimes);
			await pageScreenshot(page, 'guide/admin-overview');
		});
	});

	test('activity log', async ({ page }) => {
		const entry = (id, userId, entity, entityId, action, hours, minutes) => ({
			id,
			timestamp: at(0, hours, minutes),
			requestId: `req-${id}`,
			userId,
			entity,
			entityId,
			action,
			tenantId: 1,
		});
		await page.route('**/api/activities*', (route) =>
			json(route, {
				items: [
					entry(1, 3, 'Booking', 118, 'Add', 7, 42),
					entry(2, 1, 'CalendarEvent', 64, 'Add', 8, 5),
					entry(3, 4, 'Booking', 119, 'Add', 8, 31),
					entry(4, 1, 'CalendarEvent', 61, 'Delete', 9, 12),
					entry(5, 5, 'User', 5, 'Update', 9, 48),
					entry(6, 2, 'Service', 3, 'Update', 10, 20),
					entry(7, 6, 'Booking', 112, 'Delete', 11, 3),
					entry(8, 2, 'CalendarEvent', 65, 'Add', 11, 37),
				],
			}),
		);
		await page.goto('/admin/advanced');
		await expect(page.getByRole('heading', { level: 2, name: da.titleLog })).toBeVisible();
		await expect(page.getByRole('table').getByRole('link', { name: USERS[3].name })).toBeVisible();
		await pageScreenshot(page, 'guide/admin-log');
	});

	test('restore a backup', async ({ page }) => {
		const backup = {
			schemaVersion: 1,
			exportedAt: '2026-12-01T12:00:00Z',
			tenantSlug: 'klinik',
			scope: 'TenantWorkspace',
			users: USERS.map(({ id, name }) => ({ id, name })),
			locations: LOCATIONS,
			services: SERVICES,
			bookings: [],
			calendar: [],
		};
		const counts = (created, matched, skipped) => ({ created, matched, skipped });
		await page.route(
			(url) => url.pathname === '/api/takeout',
			(route) =>
				route.request().method() === 'GET'
					? json(route, backup)
					: json(route, {
							dryRun: true,
							users: counts(2, 7, 0),
							locations: counts(0, 2, 0),
							services: counts(1, 2, 0),
							bookings: counts(12, 0, 1),
							calendar: counts(18, 0, 2),
							warnings: [
								{
									code: 'CalendarOverlapSkipped',
									entity: 'calendar',
									sourceId: 7,
									message: 'Ledig tid 7 overlapper en eksisterende tid og blev sprunget over.',
								},
							],
						}),
		);
		await page.goto('/admin/advanced');
		await page.getByLabel(da.restoreBackupLabel, { exact: true }).setInputFiles({
			name: 'klinik-backup.json',
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify(backup)),
		});
		const dialog = page.getByRole('dialog', { name: da.restoreBackupTitle });
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole('row', { name: new RegExp(da.takeoutBookings) })).toContainText('12');
		await pageScreenshot(page, 'guide/admin-advanced');
	});
});
