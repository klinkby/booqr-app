import { createQuery } from '@tanstack/svelte-query';
import { StatisticsService } from '#lib/api/index.js';
import { queryKeys } from '#lib/queryKeys.js';
import { authedQueryFn } from '#lib/queryClient.js';

/**
 * Route-local data hook for the admin overview page.
 * Fetches fresh on every page open (staleTime: 0, like the log).
 */
export function useOverviewData() {
	return createQuery(() => ({
		queryKey: queryKeys.statistics.overview,
		queryFn: () => authedQueryFn(() => StatisticsService.getOverviewStatistics()),
		staleTime: 0,
	}));
}
