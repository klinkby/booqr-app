import { createQuery } from '@tanstack/svelte-query';
import { StatisticsService } from '#lib/api/index.js';
import { queryKeys } from '#lib/queryKeys.js';
import { authedQueryFn } from '#lib/queryClient.js';
import { useBookingLookups } from '#lib/bookingLookups.svelte.js';

/**
 * Display name for `id`: '' while the list is still loading (empty), otherwise the
 * matching item's name, or `#id` when no item matches.
 *
 * @param {ReadonlyArray<{ id: string | number, name: string }>} items
 * @param {string | number} id
 * @returns {string}
 */
function nameFor(items, id) {
	if (items.length === 0) return '';
	return items.find((item) => String(item.id) === String(id))?.name ?? `#${id}`;
}

/**
 * Route-local data hook for the admin overview page.
 * Fetches fresh on every page open (staleTime: 0, like the log).
 *
 * @returns {{
 *   readonly data: object | undefined,
 *   readonly isLoading: boolean,
 *   readonly error: unknown,
 *   employeeName: (id: string | number) => string,
 *   serviceName: (id: string | number) => string,
 * }}
 */
export function useOverviewData() {
	const lookups = useBookingLookups();

	const query = createQuery(() => ({
		queryKey: queryKeys.statistics.overview,
		queryFn: () => authedQueryFn(() => StatisticsService.getOverviewStatistics()),
		staleTime: 0,
		// A failed background refetch would replace the page with an error; the seven backend queries are not cheap.
		refetchOnWindowFocus: false,
	}));

	return {
		get data() {
			return query.data;
		},
		get isLoading() {
			return query.isLoading;
		},
		get error() {
			return query.error;
		},
		employeeName: (id) => nameFor(lookups.employees, id),
		serviceName: (id) => nameFor(lookups.services, id),
	};
}
