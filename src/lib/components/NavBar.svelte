<script>
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import favicon from '#lib/assets/favicon.svg';
	import { buttonSecondary, menuItem, menuItemCurrent, menuPanel } from '#lib/ui.js';
	import Icon from './Icon.svelte';

	let { links = [], settingsLinks = [], brandName = 'App', onlogout = undefined, helpUrl = undefined } = $props();
	let isOpen = $state(false);
	// Desktop gear popup: a disclosure of ordinary links, not an ARIA menu.
	let settingsOpen = $state(false);
	let settingsEl = $state(null);
	let gearEl = $state(null);
	// Signed out the menu would hold only Sign in, so on mobile that link replaces the menu button.
	let soloLink = $derived(links.length === 1 && !onlogout ? links[0] : null);

	const ITEM = 'flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold';
	const LINK = `${ITEM} text-gray-600 hover:bg-gray-100 hover:text-gray-900`;
	const CURRENT = `${ITEM} bg-indigo-50 text-indigo-700`;

	const isActive = (href) => {
		const resolved = resolve(href);
		const current = page.url.pathname;
		return href === '/' || href === '' ? current === resolved : current.startsWith(resolved);
	};
	let settingsActive = $derived(settingsLinks.some((link) => isActive(link.href)));

	// Optional `count` on a link: a badge plus screen reader text, nothing at zero.
	const countLabel = (count) => (count === 1 ? m.navNewTodayOne() : m.navNewToday({ count }));
	const countBadge = (count) => (count > 99 ? '99+' : String(count));
	let counted = $derived(links.filter((link) => link.count > 0));
	// The phone menu button's name lists the counted links, but only while the menu is closed.
	let toggleLabel = $derived(
		counted.length && !isOpen
			? [m.navToggleMenu(), ...counted.map((link) => `${link.name} ${countLabel(link.count)}`)].join(', ')
			: m.navToggleMenu(),
	);

	// Capture phase: Escape closes only the popup, not also a form or details panel behind it.
	function handleKeydown(e) {
		if (!settingsOpen || e.key !== 'Escape') return;
		e.stopPropagation();
		settingsOpen = false;
		gearEl?.focus();
	}

	function handleClickOutside(e) {
		if (settingsOpen && !settingsEl?.contains(e.target)) settingsOpen = false;
	}

	// Safari reports no relatedTarget when a button or link is clicked, so only a known outside target closes.
	function handleSettingsFocusout(e) {
		if (e.relatedTarget && !settingsEl?.contains(e.relatedTarget)) settingsOpen = false;
	}

	// Below md the gear is hidden, and the hidden popup would swallow Escape meant for the page.
	function handleResize() {
		if (!gearEl?.checkVisibility()) settingsOpen = false;
	}

	// Both menus close on every navigation: link clicks and browser back/forward alike.
	afterNavigate(() => {
		settingsOpen = false;
		isOpen = false;
	});
</script>

<svelte:window onkeydowncapture={handleKeydown} onclickcapture={handleClickOutside} onresize={handleResize} />

{#snippet navLink({ name, href, icon, count }, idle = LINK, current = CURRENT)}
	<a href={resolve(href)} aria-current={isActive(href) ? 'page' : undefined} class={isActive(href) ? current : idle}>
		{#if icon}<Icon name={icon} />{/if}
		{name}
		{#if count > 0}
			<span
				aria-hidden="true"
				data-testid="nav-count"
				class="-ml-0.5 inline-flex h-[18px] min-w-[18px] shrink-0 translate-y-1 items-center justify-center rounded-full bg-indigo-600 px-[5px] text-[11px] font-bold tabular-nums text-white"
			>
				{countBadge(count)}
			</span>
			<span class="sr-only">{countLabel(count)}</span>
		{/if}
	</a>
{/snippet}

<header id="site-header" class="sticky top-0 z-50 border-b border-gray-200 bg-white">
	<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
		<div class="flex h-16 items-center justify-between gap-6">
			<a
				href={resolve('/')}
				class="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
			>
				<img src={favicon} alt="" class="size-6 shrink-0" />
				<span class="min-w-0 truncate text-xl font-bold tracking-tight text-gray-900">{brandName}</span>
			</a>

			<div class="flex items-center gap-1">
				<nav aria-label={m.navMainLabel()} class="hidden md:block">
					<ul class="flex items-center gap-1">
						{#each links as link (link.href)}
							<li>
								{@render navLink(link)}
							</li>
						{/each}
						{#if settingsLinks.length}
							<li bind:this={settingsEl} class="relative" onfocusout={handleSettingsFocusout}>
								<button
									bind:this={gearEl}
									type="button"
									onclick={() => (settingsOpen = !settingsOpen)}
									aria-expanded={settingsOpen}
									aria-controls="nav-settings"
									aria-label={m.navSettings()}
									title={m.navSettings()}
									class={settingsActive ? CURRENT : LINK}
								>
									<Icon name="settings" class="size-5" />
								</button>
								{#if settingsOpen}
									<ul id="nav-settings" class="absolute top-full right-0 mt-1 {menuPanel}">
										{#each settingsLinks as link (link.href)}
											<li>
												{@render navLink(link, menuItem, menuItemCurrent)}
											</li>
										{/each}
									</ul>
								{/if}
							</li>
						{/if}
						{#if onlogout}
							<li class="ml-2 border-l border-gray-200 pl-3">
								<button type="button" onclick={onlogout} class={LINK}>
									<Icon name="signOut" />
									{m.signOut()}
								</button>
							</li>
						{/if}
					</ul>
				</nav>

				{#if helpUrl}
					<a
						href={helpUrl}
						target="_blank"
						rel="external noopener noreferrer"
						title={m.help()}
						class="rounded-md p-2 md:-mr-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
					>
						<Icon name="help" class="size-6" />
						<span class="sr-only">{m.help()} {m.opensInNewTab()}</span>
					</a>
				{/if}

				<!-- Below md the menu button (or the lone Sign in link) is rightmost, after help;
				     from md up it is hidden, so help is rightmost. -->
				{#if soloLink}
					<a href={resolve(soloLink.href)} class="{buttonSecondary} items-center gap-1.5 md:hidden">
						{#if soloLink.icon}<Icon name={soloLink.icon} />{/if}
						{soloLink.name}
					</a>
				{:else}
					<button
						type="button"
						onclick={() => (isOpen = !isOpen)}
						aria-expanded={isOpen}
						aria-label={toggleLabel}
						class="relative -mr-2 rounded-md p-2 text-gray-600 hover:bg-gray-100 md:hidden"
					>
						<Icon name={isOpen ? 'close' : 'menu'} class="size-6" />
						{#if counted.length && !isOpen}
							<span
								aria-hidden="true"
								data-testid="nav-count-dot"
								class="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-indigo-600 ring-2 ring-white"
							></span>
						{/if}
					</button>
				{/if}
			</div>
		</div>

		{#if isOpen && !soloLink}
			<div class="border-t border-gray-200 py-3 md:hidden">
				<ul class="space-y-1">
					{#each links as link (link.href)}
						<li>
							{@render navLink(link)}
						</li>
					{/each}
					{#if settingsLinks.length}
						<li class="my-2 border-y border-gray-200 py-2">
							<ul aria-label={m.navSettings()} class="space-y-1">
								{#each settingsLinks as link (link.href)}
									<li>
										{@render navLink(link)}
									</li>
								{/each}
							</ul>
						</li>
					{/if}
					{#if onlogout}
						<li>
							<button
								type="button"
								onclick={() => {
									isOpen = false;
									onlogout();
								}}
								class="{LINK} w-full"
							>
								<Icon name="signOut" />
								{m.signOut()}
							</button>
						</li>
					{/if}
				</ul>
			</div>
		{/if}
	</div>
</header>
