<script>
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { AuthenticationService, TenantService, ApiError } from '#lib/api/index.js';
	import { auth, NavBar, LanguageToggle, locale, tenant, MARKETING_URL, guideUrl } from '#lib';
	import { buttonPrimary, pageHeading } from '#lib/ui.js';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { QueryClientProvider } from '@tanstack/svelte-query';
	import { setContext } from 'svelte';
	import { queryClient } from '#lib/queryClient.js';
	import { queryKeys } from '#lib/queryKeys.js';
	import { getLocale, getTextDirection } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';

	let { children } = $props();

	// Pages with in-page steps (the booking wizard) set the guide section slug they are showing via this context.
	let helpAnchor = $state(null);
	setContext('helpAnchor', (slug) => (helpAnchor = slug));
	let helpUrl = $derived(guideUrl(page.url, { isLoggedIn: auth.isLoggedIn, anchor: helpAnchor }));

	const SKIP_LINK =
		'sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-indigo-700 focus:shadow-lg focus:ring-1 focus:ring-gray-900/10';
	const FOOTER_LINK = 'underline decoration-gray-300 underline-offset-2 hover:text-gray-900 hover:decoration-gray-500';

	$effect(() => {
		const locale = getLocale();
		document.documentElement.lang = locale;
		document.documentElement.dir = getTextDirection(locale);
	});

	// Genuine tenant-not-found: 404 with a ProblemDetails `type` ending in the
	// slug …/problems/tenant-not-found. Require an explicit `type` (mirrors
	// isTenantMismatch in queryClient.js): a bare 404 from a CDN/proxy/gateway is
	// a transient failure, so a valid tenant is never ejected off the app.
	function isTenantNotFound(err) {
		return (
			err instanceof ApiError &&
			err.status === 404 &&
			typeof err.body?.type === 'string' &&
			err.body.type.endsWith('/problems/tenant-not-found')
		);
	}

	// Tenant bootstrap (client-only; ssr = false). Reserved/apex hosts are
	// categorised synchronously at tenant module init (status 'reserved') and
	// serve the marketing view without touching the API. Every other host is a
	// tenant candidate whose validity is decided ONLY by GET /api/my-tenant —
	// never assume a subdomain is valid client-side.
	// fetchQuery (not createQuery: QueryClientProvider mounts only once resolved)
	// retries transient failures with backoff, paused while offline. The result
	// is copied into the `tenant` singleton so queryClient.clear() can't affect it.
	$effect(() => {
		if (tenant.status !== 'loading') return;
		(async () => {
			try {
				const branding = await queryClient.fetchQuery({
					queryKey: queryKeys.tenant.all,
					queryFn: () => TenantService.getTenant(),
					retry: (failureCount, error) => failureCount < 2 && !isTenantNotFound(error),
					staleTime: 0, // "Try again" must always refetch, never reuse a cached value.
				});
				tenant.resolve(branding);
			} catch (err) {
				// Tenant-not-found: redirect the browser to the marketing site with a
				// full-page navigation (goto is same-origin only) and do NOT render the
				// tenant app shell — guarded below so there is no flash of tenant UI.
				if (isTenantNotFound(err)) {
					tenant.setNotFound();
					window.location.assign(MARKETING_URL);
					return;
				}
				// Any other failure (500, network, CORS, bare 404) persisted through the
				// retries: show an error UI instead of hanging on 'loading' forever. Do
				// not re-throw — this runs in a fire-and-forget IIFE and a throw would
				// only become an uncaught rejection.
				tenant.setError();
			}
		})();
	});

	// Per-tenant branding: fall back to the app name until resolved.
	let brandName = $derived(tenant.displayName ?? m.marketingHeading());

	let segments = $derived(page.url.pathname.split('/').filter(Boolean));

	// admin/<resource>/<id|new> create/edit form routes.
	const ADMIN_FORMS = new Set(['contacts', 'services', 'locations']);
	const isAdminForm = (seg) => seg.length === 3 && seg[0] === 'admin' && ADMIN_FORMS.has(seg[1]);

	function titleFromPath(seg) {
		if (!seg.length) return null;

		if (isAdminForm(seg)) {
			const entry = {
				contacts: { create: m.titleCreateContact(), edit: m.titleEditContact() },
				services: { create: m.titleCreateService(), edit: m.titleEditService() },
				locations: { create: m.titleCreateLocation(), edit: m.titleEditLocation() },
			}[seg[1]];
			return seg[2] === 'new' ? entry.create : entry.edit;
		}

		// admin/contacts/<id>/bookings — matched on the full route shape, not the last segment.
		if (seg.length === 4 && seg[0] === 'admin' && seg[1] === 'contacts' && seg[3] === 'bookings') {
			return m.titleUpcomingAppointments();
		}

		// Other admin pages are titled by their section (e.g. admin/plan/<bookingId> → Plan).
		return (
			{
				login: m.titleSignIn(),
				profile: m.titleMyProfile(),
				'change-password': m.titleChangePassword(),
				plan: m.titlePlan(),
				contacts: m.titleContacts(),
				services: m.titleServices(),
				locations: m.titleLocations(),
				log: m.titleLog(),
			}[seg[0] === 'admin' ? seg[1] : seg.at(-1)] ?? null
		);
	}

	let pageTitle = $derived(titleFromPath(segments));

	// Single-column pages (centred max-w-2xl): the home page and the customer booking flow
	// (design.md › Booking flow), plus form pages (design.md › Forms).
	let isFormPage = $derived(
		segments.length === 0 ||
			segments[0] === 'book' ||
			isAdminForm(segments) ||
			(segments.length === 1 && ['login', 'change-password'].includes(segments[0])),
	);

	let links = $derived([
		...(auth.isEmployee
			? [
					{ name: m.navPlan(), href: '/admin/plan' },
					{ name: m.navContacts(), href: '/admin/contacts' },
				]
			: []),
		// Services, locations and the activity log are admin-only: the API rejects employees.
		...(auth.isAdmin
			? [
					{ name: m.navServices(), href: '/admin/services' },
					{ name: m.navLocations(), href: '/admin/locations' },
					{ name: m.navLog(), href: '/admin/log' },
				]
			: []),
		...(auth.isLoggedIn ? [{ name: m.navMyProfile(), href: '/profile' }] : []),
		...(auth.isLoggedIn ? [] : [{ name: m.navSignIn(), href: '/login', icon: 'signIn' }]),
	]);

	async function handleLogout() {
		try {
			await AuthenticationService.logout();
		} catch {
			// Continue with logout even if API call fails
		} finally {
			auth.clear();
			queryClient.clear();
			goto(resolve('/'));
		}
	}
</script>

<svelte:head>
	<link href={favicon} rel="icon" />
	<title>{pageTitle ? `${pageTitle} · ${brandName}` : brandName}</title>
</svelte:head>

{#if tenant.isReserved}
	<!-- Reserved/apex host (booqr.dk, www, status): marketing/onboarding view,
	     not the booking app. Its own single <main>/<h1>. -->
	<div class="flex min-h-dvh flex-col bg-gray-50">
		<a class={SKIP_LINK} href="#main-content">{m.skipToMainContent()}</a>
		<main class="mx-auto w-full max-w-2xl flex-1 px-4 py-16 text-center sm:px-6" id="main-content">
			<h1 class="text-4xl font-bold tracking-tight text-gray-900">{m.marketingHeading()}</h1>
			<p class="mt-4 text-xl text-gray-700">{m.marketingTagline()}</p>
			<p class="mt-6 text-gray-500">{m.marketingBody()}</p>
		</main>
	</div>
{:else if tenant.isResolved}
	<QueryClientProvider client={queryClient}>
		<!-- Skip link for keyboard users -->
		<div class="flex min-h-dvh flex-col bg-gray-50">
			<a class={SKIP_LINK} href="#main-content">{m.skipToMainContent()}</a>

			<NavBar {brandName} {links} {helpUrl} onlogout={auth.isLoggedIn ? handleLogout : undefined} />

			<main class="flex-1" id="main-content">
				<div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
					<div class={isFormPage ? 'mx-auto max-w-2xl' : undefined}>
						{#if pageTitle}
							<h1 class="{pageHeading} mb-6">{pageTitle}</h1>
						{/if}
						{@render children()}
					</div>
				</div>
			</main>

			<footer class="border-t border-gray-200">
				<div
					class="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-4 text-xs text-gray-500 sm:px-6 lg:px-8"
				>
					<a class={FOOTER_LINK} href="{MARKETING_URL}/license" rel="external">© 2026 Klinkby</a>
					<span aria-hidden="true" class="text-gray-300">·</span>
					<a class={FOOTER_LINK} href="{MARKETING_URL}/terms" rel="external">{m.termsAndConditions()}</a>
					<span aria-hidden="true" class="text-gray-300">·</span>
					<LanguageToggle current={locale.current} alternate={locale.alternate} ontoggle={() => locale.toggle()} />
				</div>
			</footer>
		</div>
	</QueryClientProvider>
{:else if tenant.isError}
	<!-- Resolution failure (500, network, CORS, bare 404) that persisted after
	     retries with backoff (paused while offline): retryable error instead of
	     hanging on the loading interstitial. Its own single <main>/<h1>. Retry
	     resets tenant status to 'loading', re-triggering the bootstrap $effect
	     above. -->
	<div class="flex min-h-dvh flex-col bg-gray-50">
		<a class={SKIP_LINK} href="#main-content">{m.skipToMainContent()}</a>
		<main class="mx-auto w-full max-w-2xl flex-1 px-4 py-16 text-center sm:px-6" id="main-content">
			<h1 class={pageHeading}>{m.tenantErrorHeading()}</h1>
			<p role="alert" class="mt-4 text-sm text-gray-500">{m.tenantErrorBody()}</p>
			<button class="{buttonPrimary} mt-6" type="button" onclick={() => tenant.retry()}>
				{m.tenantRetry()}
			</button>
		</main>
	</div>
{:else}
	<!-- Resolving (loading) or redirecting after tenant-not-found. Guard the
	     tenant app shell so it never flashes for an unknown subdomain. The
	     status is announced accessibly via role="status" / aria-live. -->
	<div class="flex min-h-dvh flex-col bg-gray-50">
		<main class="mx-auto w-full max-w-2xl flex-1 px-4 py-16 text-center sm:px-6" id="main-content">
			<h1 class="sr-only">{tenant.isNotFound ? m.tenantRedirecting() : m.tenantResolving()}</h1>
			<p role="status" aria-live="polite" class="text-sm text-gray-500">
				{tenant.isNotFound ? m.tenantRedirecting() : m.tenantResolving()}
			</p>
		</main>
	</div>
{/if}
