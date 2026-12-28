import { createQuery } from '@tanstack/svelte-query';
import { StatisticsService } from '#lib/api/index.js';
import { auth } from '#lib/auth.svelte.js';
import { queryClient } from '#lib/queryClient.js';
import { queryKeys } from '#lib/queryKeys.js';

// setTimeout fires immediately for longer delays.
const MAX_DELAY = 2 ** 31 - 1;

/** Today's new bookings and contacts for the staff NavBar links; undefined when unknown. */
export function useTodayCounts() {
	let active = $state(false);

	// Stop asking once the token has expired; a renewed token starts it again.
	$effect(() => {
		const remaining = auth.expiresAt - Date.now();
		const valid = auth.isEmployee && remaining > 0;
		active = valid;
		if (!valid) return;
		const timer = setTimeout(() => (active = false), Math.min(remaining, MAX_DELAY));
		return () => clearTimeout(timer);
	});

	const query = createQuery(
		() => ({
			queryKey: queryKeys.statistics.today,
			// Deliberately not authedQueryFn: a background request must never renew the
			// session (an open tab would stay signed in forever) nor redirect to /login
			// (which would throw someone out of a half-filled form).
			queryFn: () => StatisticsService.getTodayStatistics(),
			staleTime: 0, // Returning to the tab refetches.
			refetchInterval: 5 * 60 * 1000,
			enabled: active,
		}),
		// The root layout renders QueryClientProvider itself, so it has no context.
		() => queryClient,
	);

	// Never show a stale number.
	let data = $derived(active && !query.isError ? query.data : undefined);

	return {
		get bookings() {
			return data?.bookings;
		},
		get contacts() {
			return data?.contacts;
		},
	};
}
