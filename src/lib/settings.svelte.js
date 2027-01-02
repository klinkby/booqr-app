import { createQuery } from '@tanstack/svelte-query';
import { SettingsService } from '#lib/api/index.js';
import { authedQueryFn } from '#lib/queryClient.js';
import { queryKeys } from '#lib/queryKeys.js';

/**
 * Shared reader for the tenant settings (`GET /api/settings`), used by the booking flow and the
 * Advanced page. One object rather than a collection, so it is not `useResourceQuery`, which
 * unwraps `{ items }`. Fetched fresh whenever a consumer mounts (staleTime: 0), and never on window
 * focus or reconnect, which would interrupt a customer picking a time. `isFetching` is also true while a
 * cached value is being refreshed. There is no default value: until the response arrives, `bookingStepMinutes` is undefined.
 *
 * @returns {{
 *   readonly data: { bookingStepMinutes: number } | undefined,
 *   readonly isLoading: boolean,
 *   readonly isFetching: boolean,
 *   readonly error: unknown,
 * }}
 */
export function useSettings() {
	const query = createQuery(() => ({
		queryKey: queryKeys.settings.all,
		queryFn: () => authedQueryFn(() => SettingsService.getSettings()),
		staleTime: 0,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		// By default a query only reports changes to properties already read. Callers read these behind `||`
		// (`vacancies.isFetching || settings.isFetching`), so a setting that arrived first would stay "loading".
		notifyOnChangeProps: 'all',
	}));

	return {
		get data() {
			return query.data;
		},
		get isLoading() {
			return query.isLoading;
		},
		get isFetching() {
			return query.isFetching;
		},
		get error() {
			return query.error;
		},
	};
}
