import { browser } from '$app/env';
import { ApiError } from '#lib/api/core/ApiError.js';

const TENANT_URL = '/api/my-tenant';

/**
 * The apex/reserved hosts that carry no tenant and serve the marketing /
 * onboarding site rather than the booking app. Tenant validity is otherwise
 * decided ONLY by GET /api/my-tenant — never assume a subdomain is valid
 * client-side (see docs/1-design.md security notes).
 */
const BASE_DOMAIN = 'booqr.dk';
const RESERVED_HOSTS = new Set([BASE_DOMAIN, `www.${BASE_DOMAIN}`, `status.${BASE_DOMAIN}`, `mta-sts.${BASE_DOMAIN}`]);

/**
 * The marketing site to redirect to when a host carries no tenant. Derived from
 * `BASE_DOMAIN` so it stays consistent across environments and never drifts from
 * the reserved-host list above.
 */
export const MARKETING_URL = `https://www.${BASE_DOMAIN}`;

/**
 * Categorise a hostname without contacting the API.
 * - `reserved` → apex/www/status: render the marketing view, no tenant fetch.
 * - `tenant`   → everything else (a real `<slug>.booqr.dk`, plus localhost /
 *   dev / preview hosts): a tenant candidate whose validity is confirmed by
 *   the API response.
 * @param {string} hostname
 * @returns {'reserved' | 'tenant'}
 */
export function hostCategory(hostname) {
	return RESERVED_HOSTS.has(hostname) ? 'reserved' : 'tenant';
}

/**
 * GET /api/my-tenant as a plain fetch that matches the
 * `<link rel="preload" as="fetch" crossorigin="anonymous">` in `src/app.html`, so
 * the browser reuses the response it started while parsing the HTML. That only works
 * if the mode, the credentials and the URL are the same. The generated
 * `TenantService.getTenant()` sends `credentials: 'include'` plus Authorization when
 * logged in, which would bypass the preload. Branding is public and resolved from the
 * host, so it needs no cookie, token or locale.
 * A failure throws `ApiError`, like the generated client, so callers can inspect
 * `status` and the ProblemDetails `body`.
 * @returns {Promise<{ displayName?: string, slug?: string }>}
 */
export async function fetchTenantBranding() {
	const response = await fetch(TENANT_URL, { credentials: 'same-origin' });
	let body;
	try {
		body = await response.json();
	} catch {
		body = undefined;
	}
	if (!response.ok) {
		throw new ApiError(
			{ method: 'GET', url: TENANT_URL },
			{ url: response.url, status: response.status, statusText: response.statusText, body },
			response.statusText || `HTTP ${response.status}`,
		);
	}
	return body;
}

/**
 * Runes-based tenant state singleton, mirroring `auth.svelte.js`. Holds the
 * public branding returned by GET /api/my-tenant (`{ displayName, slug }` —
 * the backend exposes no id or logo) plus a resolution status. The actual
 * fetch is driven from the root layout bootstrap, not this module.
 *
 * status:
 * - `loading`  → initial; resolution in progress.
 * - `resolved` → a known tenant; `displayName`/`slug` populated.
 * - `notFound` → unknown/deleted/malformed subdomain (API 404); layout redirects.
 * - `reserved` → apex/www/status host; render marketing, no tenant.
 * - `error`    → resolution failed for a non-404 reason (500, network, CORS);
 *   layout shows a retryable error instead of hanging on 'loading'.
 */
class TenantState {
	#displayName = $state(null);
	#slug = $state(null);
	#status = $state('loading');

	get displayName() {
		return this.#displayName;
	}

	get slug() {
		return this.#slug;
	}

	get status() {
		return this.#status;
	}

	isResolved = $derived(this.#status === 'resolved');
	isLoading = $derived(this.#status === 'loading');
	isNotFound = $derived(this.#status === 'notFound');
	isReserved = $derived(this.#status === 'reserved');
	isError = $derived(this.#status === 'error');

	/** Populate from a successful GET /api/my-tenant response. */
	resolve({ displayName, slug } = {}) {
		this.#displayName = displayName ?? null;
		this.#slug = slug ?? null;
		this.#status = 'resolved';
	}

	/** Mark the host as an unknown/absent tenant (API 404). */
	setNotFound() {
		this.#displayName = null;
		this.#slug = null;
		this.#status = 'notFound';
	}

	/** Mark the host as a reserved/apex host serving the marketing view. */
	setReserved() {
		this.#displayName = null;
		this.#slug = null;
		this.#status = 'reserved';
	}

	/** Mark resolution as failed for a non-404 reason (retryable). */
	setError() {
		this.#displayName = null;
		this.#slug = null;
		this.#status = 'error';
	}

	/** Reset to the initial loading status so the layout $effect refetches. */
	retry() {
		this.#displayName = null;
		this.#slug = null;
		this.#status = 'loading';
	}
}

export const tenant = new TenantState();

// Bootstrap the reserved/marketing category synchronously at module init so the
// layout never flashes the tenant app shell on an apex host. The API-backed
// resolution for tenant candidates is driven from the layout `$effect`.
if (browser && hostCategory(window.location.hostname) === 'reserved') {
	tenant.setReserved();
}
