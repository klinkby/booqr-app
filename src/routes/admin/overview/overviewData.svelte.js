import { StatisticsService } from '#lib/api/index.js';
import { queryKeys } from '#lib/queryKeys.js';
import { authedQueryFn } from '#lib/queryClient.js';
import { createQuery } from '@tanstack/svelte-query';

/**
 * Route-local data hook for the admin overview page.
 * Fetches fresh numbers every time the page opens (staleTime: 0, as the log does).
 */
export function useOverviewData() {
	const query = createQuery(() => ({
		queryKey: queryKeys.statistics.overview,
		queryFn: () => authedQueryFn(() => StatisticsService.getOverviewStatistics()),
		staleTime: 0,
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
	};
}
