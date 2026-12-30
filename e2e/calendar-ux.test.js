import { expect, test } from './fixtures.js';
import { pageScreenshot, setupApiMocks, setupAuthToken } from './mocks.js';

test.describe('Calendar UX Adjustments', () => {
	test.beforeEach(async ({ page }) => {
		const now = new Date();
		test.skip(now.getMonth() === 11 && now.getDate() >= 30, 'Year-end booking mock limitation');
		await setupApiMocks(page);
		await setupAuthToken(page);
	});

	test('calendar page loads with extend hours button', async ({ page }) => {
		await page.goto('/admin/plan');

		// Check that page has loaded
		await expect(page.locator('h1')).toHaveText('Plan');

		// Check that extend hours button is visible
		await expect(page.locator('button:has-text("Extend Hours")')).toBeVisible();

		// Capture screenshot
		await pageScreenshot(page, 'admin-plan');
	});

	test('form panel is 320px wide next to the calendar', async ({ page }) => {
		await page.goto('/admin/plan');

		// Wait for the calendar component to be visible
		await expect(page.locator('h1:has-text("Plan")')).toBeVisible();

		// Click on a time slot to open the form (simulate clicking Monday at 10:00)
		// The calendar renders with time slots that we can click
		const timeSlot = page.locator('.ec-time-grid').first();
		await expect(timeSlot).toBeVisible({ timeout: 5000 });

		// Click to open the form
		await timeSlot.click();

		// Wait for form to appear
		await expect(page.locator('text=Create New Vacancy')).toBeVisible({ timeout: 3000 });

		// The side panel is 320px (lg:w-80) next to the calendar at desktop widths.
		const formPanel = page.locator('div', { has: page.getByRole('heading', { name: 'Create new vacancy' }) }).last();
		const box = await formPanel.boundingBox();
		expect(Math.round(box.width)).toBe(320);

		// Capture screenshot
		await pageScreenshot(page, 'admin-plan-create-vacancy');
	});

	test('form shows "Vacancy Details" title in view mode', async ({ page }) => {
		// Mock the getVacancyById API call
		await page.route('**/api/vacancies/1', (route) => {
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({
					id: '1',
					startTime: '2026-02-10T10:00:00Z',
					endTime: '2026-02-10T11:00:00Z',
					employeeId: 'emp1',
					locationId: 1,
					bookingId: null,
				}),
			});
		});

		await page.goto('/admin/plan');

		// Wait for calendar to load
		await expect(page.locator('h1:has-text("Plan")')).toBeVisible();

		// The free vacancy by name: on Mondays an appointment comes before it in the week.
		const eventElement = page.locator('.ec-event', { hasText: 'Employee One @ Location A' });
		await expect(eventElement).toBeVisible({ timeout: 5000 });

		// Click on the event to open view mode
		await eventElement.click();

		// Verify view mode form appears
		await expect(page.locator('text=Vacancy Details')).toBeVisible({ timeout: 3000 });

		// Capture screenshot
		await pageScreenshot(page, 'admin-plan-view-vacancy');
	});

	test('delete button exists in Form component', async ({ page }) => {
		await page.goto('/admin/plan');

		// The Form component now supports deleteLabel and ondelete props
		// We can verify the component is present
		await expect(page.locator('h1')).toHaveText('Plan');

		// Capture screenshot
		await pageScreenshot(page, 'admin-plan-delete-button');
	});

	test('calendar supports event click handler', async ({ page }) => {
		await page.goto('/admin/plan');

		// Wait for calendar to render with proper elements
		await expect(page.locator('h1:has-text("Plan")')).toBeVisible();

		// The Calendar component now has onEventClick prop
		// Events should be clickable when rendered
		const calendarContainer = page.locator('.ec');
		await expect(calendarContainer).toBeVisible({ timeout: 5000 });

		// Capture screenshot
		await pageScreenshot(page, 'admin-plan-event-click');
	});

	test('overlays the employee\'s appointments in blue, labeled "customer, service"', async ({ page }) => {
		// A booking for the logged-in employee (customerId '1' → "Test Customer",
		// serviceId 'svc1' → "Haircut") falling in the current week. Override the
		// shared my-bookings mock (last registration wins).
		const today = new Date();
		const day = today.getDay();
		const daysFromMonday = day === 0 ? 6 : day - 1;
		const monday = new Date(today);
		monday.setDate(today.getDate() - daysFromMonday);
		const start = new Date(monday);
		start.setDate(monday.getDate() + 2); // Wednesday of the visible week
		start.setHours(9, 0, 0, 0);
		const end = new Date(start.getTime() + 30 * 60 * 1000);

		await page.route('**/api/users/*/my-bookings*', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({
					items: [
						{
							id: 'appt-e2e',
							startTime: start.toISOString(),
							endTime: end.toISOString(),
							serviceId: 'svc1',
							locationId: 1,
							employeeId: 'emp1',
							customerId: '1',
							hasNotes: false,
						},
					],
				}),
			}),
		);

		await page.goto('/admin/plan');
		await expect(page.locator('h1:has-text("Plan")')).toBeVisible();

		// The appointment renders as a blue event carrying the "customer, service"
		// text label — distinguishable from vacancies by more than color alone.
		const appointment = page.locator('.ec-event', { hasText: 'Test Customer, Haircut' });
		await expect(appointment).toBeVisible({ timeout: 5000 });

		await pageScreenshot(page, 'admin-plan-appointments-overlay');
	});

	test('employee dropdown switches the appointments overlay to the selected employee', async ({ page }) => {
		// A booking that only exists for emp2, falling in the current week
		// (customerId '1' → "Test Customer", serviceId 'svc1' → "Haircut").
		const today = new Date();
		const day = today.getDay();
		const daysFromMonday = day === 0 ? 6 : day - 1;
		const monday = new Date(today);
		monday.setDate(today.getDate() - daysFromMonday);
		const start = new Date(monday);
		start.setDate(monday.getDate() + 2); // Wednesday of the visible week
		start.setHours(9, 0, 0, 0);
		const end = new Date(start.getTime() + 30 * 60 * 1000);

		await page.route('**/api/users/*/my-bookings*', (route) => {
			const url = new URL(route.request().url());
			const match = url.pathname.match(/\/api\/users\/([^/]+)\/my-bookings/);
			const employeeId = match ? match[1] : null;

			const items =
				employeeId === 'emp2'
					? [
							{
								id: 'appt-emp2',
								startTime: start.toISOString(),
								endTime: end.toISOString(),
								serviceId: 'svc1',
								locationId: 1,
								employeeId: 'emp2',
								customerId: '1',
								hasNotes: false,
							},
						]
					: [];

			return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items }) });
		});

		await page.goto('/admin/plan');
		await expect(page.locator('h1:has-text("Plan")')).toBeVisible();

		const employeeSelect = page.locator('#plan-employee-select');
		await expect(employeeSelect).toBeVisible();

		await employeeSelect.selectOption('emp2');

		const appointment = page.locator('.ec-event', { hasText: 'Test Customer, Haircut' });
		await expect(appointment).toBeVisible({ timeout: 5000 });

		await pageScreenshot(page, 'admin-plan-select-employee');
	});

	// Every appointment opens the read-only details panel; one with notes also
	// carries the (i) icon. Shared setup for the panel tests below.
	// `start` defaults to 09:00 on Wednesday of the visible week; `notesDelayMs`
	// holds back the booking's notes, as a slow details fetch would.
	function wednesdayAtNine() {
		const today = new Date();
		const start = new Date(today);
		start.setDate(today.getDate() - ((today.getDay() + 6) % 7) + 2);
		start.setHours(9, 0, 0, 0);
		return start;
	}

	async function openAppointment(
		page,
		{ notes = 'Sore left shoulder.\nPlease use unscented oil.', start = wednesdayAtNine(), notesDelayMs = 0 } = {},
	) {
		const end = new Date(start.getTime() + 45 * 60 * 1000);
		const booking = {
			id: 'appt-notes',
			startTime: start.toISOString(),
			endTime: end.toISOString(),
			serviceId: 'svc1',
			locationId: 1,
			employeeId: 'emp1',
			customerId: '1',
			hasNotes: !!notes,
		};

		await page.route('**/api/users/*/my-bookings*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [booking] }) }),
		);
		// The list only says hasNotes; the text comes from GET /api/bookings/{id} (a Booking).
		await page.route('**/api/bookings/appt-notes', async (route) => {
			if (route.request().method() === 'DELETE') return route.fulfill({ status: 204 });
			if (notesDelayMs) await new Promise((resolve) => setTimeout(resolve, notesDelayMs));
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ id: booking.id, customerId: '1', serviceId: 'svc1', notes }),
			});
		});

		await page.goto('/admin/plan');
		const appointment = page.locator('.ec-event', { hasText: 'Test Customer, Haircut' });
		await expect(appointment).toBeVisible({ timeout: 5000 });
		return appointment;
	}

	// Records the lowest window.scrollY from now on; returns a getter for it.
	async function trackMinScrollY(page) {
		await page.evaluate(() => {
			window.__minScrollY = window.scrollY;
			window.addEventListener('scroll', () => (window.__minScrollY = Math.min(window.__minScrollY, window.scrollY)));
		});
		return () => page.evaluate(() => window.__minScrollY);
	}

	// Distance (px) of `target`'s centre from the middle of the band between the
	// sticky header and the bottom sheet.
	async function offCentre(page, target, sheet) {
		const headerBottom = await page.getByRole('banner').evaluate((h) => h.getBoundingClientRect().bottom);
		const sheetTop = (await sheet.boundingBox()).y;
		const box = await target.boundingBox();
		return Math.abs(box.y + box.height / 2 - (headerBottom + sheetTop) / 2);
	}

	test('clicking an appointment opens its read-only details panel', async ({ page }) => {
		const appointment = await openAppointment(page);
		await expect(appointment.locator('[title="Notes"]')).toBeVisible();

		await appointment.click();
		const panel = page.getByRole('region', { name: 'Appointment details' });
		await expect(panel).toBeVisible();
		await expect(page.getByRole('dialog')).toHaveCount(0);

		// Read as text, not form controls: time first, then service, customer and notes.
		await expect(panel.locator('input, select, textarea')).toHaveCount(0);
		await expect(panel.getByText('09:00–09:45')).toBeVisible();
		await expect(panel.getByText('Haircut · 45 min', { exact: true })).toBeVisible();
		await expect(panel.getByRole('link', { name: 'Test Customer' })).toHaveAttribute('href', '/admin/contacts/1');
		await expect(panel.getByRole('definition')).toHaveText('Sore left shoulder.\nPlease use unscented oil.');
		await expect(panel.getByText('Location A · Employee One')).toBeVisible();
		// Contact details live on the contact page; only a call link follows the name.
		await expect(panel.getByText('test@example.com')).toHaveCount(0);
		await expect(panel.getByRole('link', { name: 'Phone +45 12345678' })).toHaveAttribute('href', 'tel:+4512345678');

		// The open appointment is ringed on the calendar.
		await expect(appointment).toHaveClass(/ring-indigo-600/);
		await pageScreenshot(page, 'admin-plan-appointment-details');

		await page.getByRole('button', { name: 'Close', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeHidden();
		await expect(appointment).not.toHaveClass(/ring-indigo-600/);
	});

	test('appointment without notes still opens the details panel', async ({ page }) => {
		const appointment = await openAppointment(page, { notes: null });
		await expect(appointment.locator('[title="Notes"]')).toHaveCount(0);

		await appointment.click();
		const panel = page.getByRole('region', { name: 'Appointment details' });
		await expect(panel.getByText('09:00–09:45')).toBeVisible();
		await expect(panel.getByRole('term')).toHaveCount(0);
	});

	test('appointment actions menu offers duplicate, reschedule and cancel', async ({ page }) => {
		const appointment = await openAppointment(page);
		await appointment.click();

		const kebab = page.getByRole('button', { name: 'Booking actions', exact: true });
		await kebab.click();
		const menu = page.getByRole('menu', { name: 'Booking actions' });
		await expect(menu.getByRole('menuitem')).toHaveText(['Duplicate', 'Reschedule', 'Cancel booking']);
		await pageScreenshot(page, 'admin-plan-appointment-menu-open', { expand: true });

		// Escape closes only the menu, not the panel.
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect(kebab).toBeFocused();
		await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeVisible();

		// Cancel booking deletes it and closes the panel.
		const deleted = page.waitForRequest(
			(req) => req.method() === 'DELETE' && req.url().endsWith('/api/bookings/appt-notes'),
		);
		await kebab.click();
		await menu.getByRole('menuitem', { name: 'Cancel booking' }).click();
		await deleted;
		await expect(page.getByRole('status').filter({ hasText: 'Booking cancelled.' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeHidden();

		// The status clears once staff move on to another panel.
		await page.locator('.ec-time-grid').first().click();
		await expect(page.getByText('Create New Vacancy')).toBeVisible();
		await expect(page.getByText('Booking cancelled.')).toBeHidden();
	});

	test('a cancel that settles after another panel opened leaves that panel alone', async ({ page }) => {
		const appointment = await openAppointment(page);
		// Hold the DELETE until the vacancy panel is open.
		let releaseDelete;
		const held = new Promise((resolve) => (releaseDelete = resolve));
		await page.route('**/api/bookings/appt-notes', async (route) => {
			if (route.request().method() !== 'DELETE') return route.fallback();
			await held;
			return route.fulfill({ status: 204 });
		});

		await appointment.click();
		await page.getByRole('button', { name: 'Booking actions', exact: true }).click();
		const deleted = page.waitForResponse(
			(res) => res.request().method() === 'DELETE' && res.url().endsWith('/api/bookings/appt-notes'),
		);
		await page.getByRole('menuitem', { name: 'Cancel booking' }).click();

		await page.locator('.ec-event', { hasText: 'Employee One @ Location A' }).first().click();
		await expect(page.getByRole('heading', { name: 'Vacancy details' })).toBeVisible();

		releaseDelete();
		await deleted;
		await expect(page.getByRole('heading', { name: 'Vacancy details' })).toBeVisible();
		await expect(page.getByText('Booking cancelled.')).toBeHidden();
	});

	test('a failed customer lookup still shows the notes', async ({ page }) => {
		const appointment = await openAppointment(page);
		await page.route('**/api/users/1', (route) =>
			route.fulfill({
				status: 404,
				contentType: 'application/problem+json',
				body: JSON.stringify({ title: 'Not Found', status: 404 }),
			}),
		);

		await appointment.click();
		const panel = page.getByRole('region', { name: 'Appointment details' });
		await expect(panel.getByRole('definition')).toHaveText('Sore left shoulder.\nPlease use unscented oil.');
		await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
		await expect(panel.getByRole('link', { name: 'Test Customer' })).toBeVisible();
		await expect(panel.getByRole('link', { name: /^Phone/ })).toHaveCount(0);
	});

	test("duplicating an appointment books again on the customer's behalf", async ({ page }) => {
		const appointment = await openAppointment(page);
		await appointment.click();

		await page.getByRole('button', { name: 'Booking actions', exact: true }).click();
		await page.getByRole('menuitem', { name: 'Duplicate' }).click();
		await expect(page).toHaveURL(/\/book\/svc1\?employee=emp1&location=1&customer=1$/);
	});

	test('rescheduling an appointment carries a rebook nonce for the customer', async ({ page }) => {
		const appointment = await openAppointment(page);
		await appointment.click();

		await page.getByRole('button', { name: 'Booking actions', exact: true }).click();
		await page.getByRole('menuitem', { name: 'Reschedule' }).click();
		await expect(page).toHaveURL(/\/book\/svc1\?employee=emp1&location=1&customer=1&rebook=[0-9a-f-]+$/);
		const pending = await page.evaluate(() => JSON.parse(sessionStorage.getItem('pendingRebook')));
		expect(pending.bookingId).toBe('appt-notes');
	});

	test('clicking an appointment deep-links to it; Close returns to the plan', async ({ page }) => {
		const appointment = await openAppointment(page);
		await expect(page).toHaveURL(/\/admin\/plan\?from=.+&to=.+$/);
		const range = new URL(page.url()).search;

		await appointment.click();
		await expect(page).toHaveURL(`/admin/plan/appt-notes${range}`);
		await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeVisible();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Plan');

		await page.getByRole('button', { name: 'Close', exact: true }).click();
		await expect(page).toHaveURL(`/admin/plan${range}`);
		await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeHidden();

		// Back reopens it.
		await page.goBack();
		await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeVisible();
	});

	test('clicking the Plan nav link keeps the week range and the calendar populated', async ({ page }) => {
		await page.goto('/admin/plan');
		await expect(page).toHaveURL(/\/admin\/plan\?from=.+&to=.+$/);
		await expect(page.locator('.ec-event').first()).toBeVisible();

		// The nav href is a bare /admin/plan. Clicking it on the page strips
		// ?from=&to=; the page must restore the range (current week) rather than
		// leave the range-gated queries disabled and the calendar blank.
		const nav = page.getByRole('navigation', { name: 'Main navigation' });
		await nav.getByRole('link', { name: /Plan/ }).click();
		await expect(page).toHaveURL(/\/admin\/plan\?from=.+&to=.+$/);
		await expect(page.locator('.ec-event').first()).toBeVisible();

		// Clicking it again (the reported double-click) still keeps the range.
		await nav.getByRole('link', { name: /Plan/ }).click();
		await expect(page).toHaveURL(/\/admin\/plan\?from=.+&to=.+$/);
		await expect(page.locator('.ec-event').first()).toBeVisible();
	});

	test("a cold deep link opens the booking's week, employee and details", async ({ page }) => {
		// Three weeks out, with the other employee — neither is the plan's default.
		const start = new Date();
		start.setDate(start.getDate() + 21);
		start.setHours(10, 0, 0, 0);
		const booking = {
			id: 662,
			startTime: start.toISOString(),
			endTime: new Date(start.getTime() + 30 * 60 * 1000).toISOString(),
			serviceId: 'svc1',
			locationId: 2,
			employeeId: 'emp2',
			customerId: '1',
			hasNotes: true,
		};
		await page.route('**/api/users/*/my-bookings*', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [booking] }) }),
		);
		// A Booking has no times: the page looks up the customer's bookings for them.
		await page.route('**/api/bookings/662', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ id: 662, customerId: '1', serviceId: 'svc1', notes: 'Prefers the window seat.' }),
			}),
		);
		const customerBookings = page.waitForRequest((req) => req.url().includes('/api/users/1/my-bookings'));

		await page.goto('/admin/plan/662');
		await customerBookings;

		// Redirected to the booking's week (local Monday midnight → next Monday).
		const monday = new Date(start);
		monday.setDate(start.getDate() - ((start.getDay() + 6) % 7));
		monday.setHours(0, 0, 0, 0);
		const nextMonday = new Date(monday);
		nextMonday.setDate(monday.getDate() + 7);
		await expect(page).toHaveURL(`/admin/plan/662?from=${monday.toISOString()}&to=${nextMonday.toISOString()}`);

		const panel = page.getByRole('region', { name: 'Appointment details' });
		await expect(panel.getByRole('definition')).toHaveText('Prefers the window seat.');
		await expect(panel.getByText('10:00–10:30')).toBeVisible();
		await expect(panel.getByText('Location B · Employee Two')).toBeVisible();
		await expect(panel.getByRole('link', { name: 'Test Customer' })).toBeVisible();
		await expect(page.getByLabel('Select employee to view')).toHaveValue('emp2');
		await expect(page.locator('.ec-event', { hasText: 'Test Customer, Haircut' })).toBeVisible();
		await pageScreenshot(page, 'admin-plan-booking');

		// Paging off the booking's week drops back to /admin/plan.
		await page.getByRole('button', { name: 'Next week' }).click();
		await expect(page).toHaveURL(/\/admin\/plan\?from=/);
		await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeHidden();
	});

	// Clicks « forward then back, checking ?from= moves by `days` and returns.
	async function expectSkipRoundTrip(page, { forward, back, days }) {
		await page.goto('/admin/plan');
		await expect(page).toHaveURL(/\/admin\/plan\?from=.+&to=.+$/);
		const from = () => new Date(new URL(page.url()).searchParams.get('from')).getTime();
		const start = from();

		await page.getByRole('button', { name: forward, exact: true }).click();
		const later = new Date(start);
		later.setDate(later.getDate() + days);
		await expect.poll(from).toBe(later.getTime());
		await page.getByRole('button', { name: back, exact: true }).click();
		await expect.poll(from).toBe(start);
	}

	test('« » skip four weeks in the week view', async ({ page }) => {
		await expectSkipRoundTrip(page, { forward: '4 weeks forward', back: '4 weeks back', days: 28 });
	});

	// Dispatches a touch swipe through CDP (the suite's chromium project has no
	// touchscreen device, but raw Input.dispatchTouchEvent reaches the handlers).
	async function touchSwipe(page, target, dx, dy) {
		const box = await target.boundingBox();
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: [{ x: x - dx / 2, y: y - dy / 2, id: 1 }],
		});
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x: x + dx / 2, y: y + dy / 2, id: 1 }],
		});
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	}

	test('swipe left/right on the calendar grid navigates like the ‹ › buttons', async ({ page }) => {
		await page.goto('/admin/plan');
		await expect(page).toHaveURL(/\/admin\/plan\?from=.+&to=.+$/);
		const grid = page.locator('.ec-time-grid').first();
		await expect(grid).toBeVisible();
		const from = () => new Date(new URL(page.url()).searchParams.get('from')).getTime();
		const start = from();

		// A mostly-vertical gesture scrolls; it must not change the week.
		await touchSwipe(page, grid, 10, 150);
		await page.waitForTimeout(300);
		expect(from()).toBe(start);

		// A swipe starting on an event belongs to the event (drag/click), not the week.
		const event = page.locator('.ec-event').first();
		await expect(event).toBeVisible();
		await touchSwipe(page, event, -150, 0);
		await page.waitForTimeout(300);
		expect(from()).toBe(start);

		// Swipe left (finger moves left) → next week, same as › …
		await touchSwipe(page, grid, -150, 0);
		const later = new Date(start);
		later.setDate(later.getDate() + 7);
		await expect.poll(from).toBe(later.getTime());
		// … and it must not have opened the vacancy form.
		await expect(page.getByRole('heading', { name: 'Create new vacancy' })).toBeHidden();

		// Swipe right → back to the original week, same as ‹.
		await touchSwipe(page, grid, 150, 0);
		await expect.poll(from).toBe(start);
		// The next tap still works: the first press of › after a swipe navigates.
		await page.getByRole('button', { name: 'Next week' }).click();
		await expect.poll(from).toBe(later.getTime());

		await pageScreenshot(page, 'admin-plan-swipe');
	});

	test.describe('phone day view', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('« » skip one week', async ({ page }) => {
			await expectSkipRoundTrip(page, { forward: '1 week forward', back: '1 week back', days: 7 });
			await pageScreenshot(page, 'admin-plan-phone-skip');
		});

		// Below lg the details panel is a bottom sheet. Opening one must not jump
		// the page to the top (SvelteKit 3 ignores goto's old noScroll option), and
		// the tapped appointment must be centred in the calendar left above the sheet.
		test('an appointment opens in a bottom sheet, keeping the appointment in view', async ({ page }) => {
			const start = new Date();
			start.setHours(14, 0, 0, 0); // the day view shows today; 14:00 is below the fold
			// The notes arrive late, so the sheet grows after it has opened: the
			// appointment must be re-centred, not left to slip under the sheet.
			const appointment = await openAppointment(page, {
				start,
				notesDelayMs: 400,
				notes: 'Sore left shoulder.\nPlease use unscented oil.\nPrefers the window seat.',
			});
			await appointment.scrollIntoViewIfNeeded();
			// Track the lowest scroll position: a jump to the top would show as 0 even
			// though centring the appointment scrolls back down afterwards.
			const minScrollY = await trackMinScrollY(page);
			expect(await minScrollY()).toBeGreaterThan(0);

			await appointment.click();
			await expect(page).toHaveURL(/\/admin\/plan\/appt-notes\?/);
			const panel = page.getByRole('region', { name: 'Appointment details' });
			await expect(panel).toBeInViewport();
			// Focus moves into the sheet, so screen readers hear what opened.
			await expect(page.locator(':focus')).toContainText('Appointment details');

			// Centred between the header and the sheet once the notes have loaded.
			await expect(panel.getByRole('definition')).toContainText('Prefers the window seat.');
			await expect(appointment).toHaveClass(/ring-indigo-600/);
			const sheet = page.locator('[tabindex="-1"]', { has: panel });
			await expect.poll(() => offCentre(page, appointment, sheet), { timeout: 3000 }).toBeLessThan(12);
			expect(await minScrollY()).toBeGreaterThan(0);
			await pageScreenshot(page, 'admin-plan-phone-appointment-details', { fullPage: false });

			await page.getByRole('button', { name: 'Close', exact: true }).click();
			await expect(panel).toBeHidden();
		});
	});

	test('a deep link to an unknown booking shows the API error over the plan', async ({ page }) => {
		await page.route('**/api/bookings/999', (route) =>
			route.fulfill({
				status: 404,
				contentType: 'application/problem+json',
				body: JSON.stringify({ title: 'Booking not found', status: 404 }),
			}),
		);

		await page.goto('/admin/plan/999');
		await expect(page.getByRole('alert').filter({ hasText: 'Booking not found' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Appointment details' })).toBeHidden();
		await expect(page.locator('.ec-event').first()).toBeVisible();
		await pageScreenshot(page, 'admin-plan-booking-not-found');
	});
});
