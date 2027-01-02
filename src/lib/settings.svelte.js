import { createQuery } from '@tanstack/svelte-query';
import { SettingsService } from '#lib/api/index.js';
import { authedQueryFn } from '#lib/queryClient.js';
import { queryKeys } from '#lib/queryKeys.js';

/**
 * Shared reader for the tenant settings (`GET /api/settings`), used by the booking flow and the
 * Advanced page. One object rather than a collection, so it is not `useResourceQuery`, which
 * unwraps `{ items }`. Fetched fresh whenever a consumer mounts (staleTime: 0), and never on window
 * focus. There is no default value: until the response arrives, `bookingStepMinutes` is undefined.
 *
 * @returns {{
 *   readonly data: { bookingStepMinutes: number } | undefined,
 *   readonly isLoading: boolean,
 *   readonly error: unknown,
 * }}
 */
export function useSettings() {
	const query = createQuery(() => ({
		queryKey: queryKeys.settings.all,
		queryFn: () => authedQueryFn(() => SettingsService.getSettings()),
		staleTime: 0,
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
	};
}
