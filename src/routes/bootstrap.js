import { browser } from '$app/env';
// These configure OpenAPI (token, credentials, Accept-Language) at module init. They
// must run before the prefetch below, which goes through the generated client.
import '#lib/auth.svelte.js';
import '#lib/locale.svelte.js';
import { ApiError } from '#lib/api/core/ApiError.js';
import { fetchTenantBranding, tenant } from '#lib/tenant.svelte.js';
import { queryClient } from '#lib/queryClient.js';
import { queryKeys } from '#lib/queryKeys.js';
import { homeQueries } from './homeData.svelte.js';

/**
 * Boot-time network kickoff. It runs when the root layout module is evaluated,
 * before the page node has loaded and before anything mounts, so the tenant
 * lookup and the home page's data load in parallel with the remaining JS
 * instead of one after the other.
 */

/**
 * Genuine tenant-not-found: a 404 with a ProblemDetails `type` ending in
 * …/problems/tenant-not-found. An explicit `type` is required (mirrors
 * isTenantMismatch in queryClient.js): a bare 404 from a CDN, proxy or gateway
 * is a transient failure, so a valid tenant is never sent off the app.
 * @param {unknown} err
 */
export function isTenantNotFound(err) {
	return (
		err instanceof ApiError &&
		err.status === 404 &&
		typeof err.body?.type === 'string' &&
		err.body.type.endsWith('/problems/tenant-not-found')
	);
}

// fetchQuery (not createQuery: QueryClientProvider mounts only once resolved)
// retries transient failures with backoff, paused while offline.
function fetchTenant() {
	return queryClient.fetchQuery({
		queryKey: queryKeys.tenant.all,
		queryFn: fetchTenantBranding,
		retry: (failureCount, error) => failureCount < 2 && !isTenantNotFound(error),
		staleTime: 0, // "Try again" must always refetch, never reuse a cached value.
	});
}

/** @type {Promise<unknown> | null} */
let pendingTenant = null;

/**
 * The tenant branding promise. The first call takes over the fetch started at
 * module evaluation; later calls (the "Try again" button) fetch again.
 */
export function loadTenant() {
	const promise = pendingTenant ?? fetchTenant();
	pendingTenant = null;
	return promise;
}

/**
 * Warm the home page's queries while the tenant resolves. This uses the raw
 * fetcher, not `authedQueryFn`: its 401 refresh and tenant-mismatch handling
 * call `goto`, which must not run before the router has started. On failure,
 * the query is reset, so the page's own `useResourceQuery` fetches it again
 * through `authedQueryFn`.
 */
function prefetchHome() {
	for (const { queryKey, fetcher } of Object.values(homeQueries)) {
		queryClient
			.fetchQuery({ queryKey, queryFn: fetcher, retry: false })
			.catch(() => queryClient.resetQueries({ queryKey, exact: true }));
	}
}

// Reserved hosts are categorised synchronously in tenant.svelte.js and never
// fetch anything.
if (browser && tenant.isLoading) {
	pendingTenant = fetchTenant();
	// The layout's $effect attaches the real handler after mount. Until then,
	// this keeps an early failure from being reported as an unhandled rejection.
	pendingTenant.catch(() => {});
	if (window.location.pathname === '/') prefetchHome();
}
