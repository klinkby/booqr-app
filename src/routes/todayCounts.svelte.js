import { createQuery } from '@tanstack/svelte-query';
import { StatisticsService } from '#lib/api/index.js';
import { auth } from '#lib/auth.svelte.js';
import { queryClient } from '#lib/queryClient.js';
import { queryKeys } from '#lib/queryKeys.js';

/** Today's new bookings and contacts for the staff NavBar links; undefined when unknown. */
export function useTodayCounts() {
	const query = createQuery(
		() => ({
			// Keyed by token expiry, so a renewed token refetches at once and never
			// shows older numbers.
			queryKey: queryKeys.statistics.today(auth.expiresAt),
			// Deliberately not authedQueryFn: a background request must never renew the
			// session (an open tab would stay signed in forever) nor redirect to /login
			// (which would throw someone out of a half-filled form).
			queryFn: () => {
				if (auth.expiresAt <= Date.now()) throw new Error('Token expired');
				return StatisticsService.getTodayStatistics();
			},
			enabled: auth.isEmployee,
			staleTime: 0, // Returning to the tab refetches.
			retry: false, // Hide old numbers at once on failure.
			refetchInterval: 5 * 60 * 1000,
		}),
		// The root layout renders QueryClientProvider itself, so it has no context.
		() => queryClient,
	);

	// A failed refetch keeps the old data; hide it.
	const data = $derived(query.isError ? undefined : query.data);

	return {
		get bookings() {
			return data?.bookings;
		},
		get contacts() {
			return data?.contacts;
		},
	};
}
