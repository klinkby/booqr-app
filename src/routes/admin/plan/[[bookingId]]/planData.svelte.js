import { BookingService, LocationService, ServiceService, UserService, VacancyService } from '#lib/api/index.js';
import { DateUtils } from '#lib/dateUtils.js';
import { m } from '#lib/paraglide/messages.js';
import { eventAppointment } from '#lib/ui.js';
import { queryKeys } from '#lib/queryKeys.js';
import { useResourceQuery, useResourceMutation, fetchAllPages, fetchResource } from '#lib/resourceQuery.svelte.js';
import { useQueryClient } from '@tanstack/svelte-query';
import { useUserNames } from '#lib/userNames.svelte.js';

/**
 * Route-local data hook for the admin plan calendar. Composes the generic
 * resource primitives so `+page.svelte` stays a thin coordinator and the
 * reusable Calendar/VacancyForm components remain purely presentational.
 *
 * This is the template for query-backed routes: keys come from the central
 * `queryKeys` registry, fetching/mutation go through the generic
 * `useResource*` helpers, and only the resource-specific wiring lives here.
 *
 * Must be called once during component setup (it relies on the QueryClient
 * provided higher in the tree).
 *
 * @param {() => { from: string|null, to: string|null }} getRange thunk
 *   returning the current week range read live from the URL.
 * @param {() => string} getEmployeeId thunk returning the currently-selected
 *   employee id for the appointments overlay.
 */
export function usePlanData(getRange, getEmployeeId) {
	const queryClient = useQueryClient();
	const query = useResourceQuery(() => {
		const { from, to } = getRange();
		return {
			queryKey: queryKeys.vacancies.range(from, to),
			enabled: !!from && !!to,
			fetcher: () => VacancyService.getVacancies(from, to, 0, 100),
		};
	});

	const locations = useResourceQuery(() => ({
		queryKey: queryKeys.locations.all,
		fetcher: () => LocationService.getLocations(0, 100),
	}));

	// Use UserService (not EmployeeService) so IDs match vacancy.employeeId and
	// VacancyForm's employee selector which initialises from auth.userId (a User ID).
	const employees = useResourceQuery(() => ({
		queryKey: queryKeys.users.employees,
		fetcher: () => UserService.getUsers(undefined, 'Employee', undefined, 0, 100),
	}));

	// The selected employee's appointments (bookings where they are the
	// employee), scoped to the visible week so navigation refetches. Gated on
	// employeeId + range.
	const bookings = useResourceQuery(() => {
		const { from, to } = getRange();
		const employeeId = getEmployeeId();
		return {
			queryKey: queryKeys.bookings.userRange(employeeId, from, to),
			enabled: !!employeeId && !!from && !!to,
			fetcher: () => UserService.getMyBookings(employeeId, from, to, 0, 100),
		};
	});

	// Service names for appointment labels — coarse, unfiltered, never changes.
	const services = useResourceQuery(() => ({
		queryKey: queryKeys.services.all,
		fetcher: () => ServiceService.getServices(0, 100),
	}));

	// Customer names for the appointment labels. On the plan calendar the viewer
	// is the *employee* on each booking, so the customer is a different user whose
	// name must be fetched by id.
	const customerNames = useUserNames(() => bookings.items.map((b) => b.customerId));
	const serviceName = (id) => services.items.find((s) => s.id === id)?.name ?? '';

	const addVacancy = useResourceMutation(queryKeys.vacancies.all, (requestBody) =>
		VacancyService.addVacancy(requestBody),
	);
	const deleteVacancy = useResourceMutation(queryKeys.vacancies.all, (id) => VacancyService.deleteVacancy(id));

	// Cancelling a booking touches two resources: the bookings overlay and the
	// vacancy the server re-opens for the freed slot (see the
	// `vacancy-split-on-booking` project memory), so both are invalidated.
	const cancelBooking = useResourceMutation([queryKeys.bookings.all, queryKeys.vacancies.all], (id) =>
		BookingService.deleteBooking(id),
	);

	return {
		get vacancies() {
			return query.items;
		},
		get locations() {
			return locations.items;
		},
		get employees() {
			return employees.items;
		},
		get appointmentEvents() {
			// Join each booking's serviceId → name and customerId → name, then map
			// to a calendar event. Clicking one routes to /admin/plan/{bookingId}.
			return bookings.items.map((b) => ({
				id: `appt-${b.id}`,
				start: DateUtils.utcToLocalIso(b.startTime),
				end: DateUtils.utcToLocalIso(b.endTime),
				title: m.appointmentTitle({ customer: customerNames.name(b.customerId), service: serviceName(b.serviceId) }),
				startEditable: false,
				durationEditable: false,
				classNames: eventAppointment,
				extendedProps: { eventType: 'appointment', bookingId: b.id, hasNotes: b.hasNotes },
			}));
		},
		get isLoading() {
			return query.isLoading;
		},
		get error() {
			return query.error;
		},
		addVacancy,
		deleteVacancy,
		cancelBooking,
		serviceName,
		customerName: (id) => customerNames.name(id),
		// One-off, always-fresh detail fetch for the view panel.
		getVacancy: (id) => fetchResource(() => VacancyService.getVacancyById(id)),
		// Resolves a deep-linked booking id to its MyBooking (times, employee,
		// location). A calendar click finds it in any cached bookings list. A cold
		// link has to go via the customer: GET /api/bookings/{id} carries no
		// times, so fetch it for its customerId, then that customer's bookings.
		findBooking: async (id) => {
			const matches = (b) => String(b.id) === String(id);
			for (const [, data] of queryClient.getQueriesData({ queryKey: queryKeys.bookings.all })) {
				const cached = data?.items?.find(matches);
				if (cached) return cached;
			}
			const { customerId } = await fetchResource(() => BookingService.getBookingById(id));
			const { items } = await fetchResource(() =>
				fetchAllPages((start, num) => UserService.getMyBookings(customerId, undefined, undefined, start, num)),
			);
			const booking = items.find(matches);
			if (!booking) throw new Error(`Booking ${id} not found`);
			return booking;
		},
		// The list only carries `hasNotes`; the note text comes from the booking
		// itself (staff may read any booking) and the contact details from the
		// customer's user record. Both fetched fresh each time the panel opens.
		// A failed booking fetch rejects; a failed customer lookup (e.g. a deleted
		// account) is returned as `customerError` so the notes still show.
		getBookingDetails: async (bookingId, customerId) => {
			const [booking, customer] = await Promise.allSettled([
				fetchResource(() => BookingService.getBookingById(bookingId)),
				fetchResource(() => UserService.getUserById(customerId)),
			]);
			if (booking.status === 'rejected') throw booking.reason;
			return {
				notes: booking.value?.notes ?? '',
				customer: customer.status === 'fulfilled' ? customer.value : null,
				customerError: customer.status === 'rejected' ? customer.reason : null,
			};
		},
	};
}
