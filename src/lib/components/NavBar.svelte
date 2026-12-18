<script>
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import favicon from '#lib/assets/favicon.svg';
	import { buttonSecondary } from '#lib/ui.js';
	import Icon from './Icon.svelte';

	let { links = [], brandName = 'App', onlogout = undefined, helpUrl = undefined } = $props();
	let isOpen = $state(false);
	// Signed out the menu would hold only Sign in, so on mobile that link replaces the menu button.
	let soloLink = $derived(links.length === 1 && !onlogout ? links[0] : null);

	const ITEM = 'rounded-md px-3 py-2 text-sm font-semibold';
	const LINK = `${ITEM} text-gray-600 hover:bg-gray-100 hover:text-gray-900`;
	const CURRENT = `${ITEM} bg-indigo-50 text-indigo-700`;
	const ACTION = `inline-flex items-center gap-1.5 ${LINK}`;

	const isActive = (href) => {
		const resolved = resolve(href);
		const current = page.url.pathname;
		return href === '/' || href === '' ? current === resolved : current.startsWith(resolved);
	};
</script>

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
						{#each links as { name, href, icon: iconName } (href)}
							<li>
								<a
									href={resolve(href)}
									aria-current={isActive(href) ? 'page' : undefined}
									class="{isActive(href) ? CURRENT : LINK} {iconName ? 'inline-flex items-center gap-1.5' : ''}"
								>
									{#if iconName}<Icon name={iconName} />{/if}
									{name}
								</a>
							</li>
						{/each}
						{#if onlogout}
							<li class="ml-2 border-l border-gray-200 pl-3">
								<button type="button" onclick={onlogout} class={ACTION}>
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
						aria-label={m.navToggleMenu()}
						class="-mr-2 rounded-md p-2 text-gray-600 hover:bg-gray-100 md:hidden"
					>
						<Icon name={isOpen ? 'close' : 'menu'} class="size-6" />
					</button>
				{/if}
			</div>
		</div>

		{#if isOpen && !soloLink}
			<div class="border-t border-gray-200 py-3 md:hidden">
				<ul class="space-y-1">
					{#each links as { name, href, icon: iconName } (href)}
						<li>
							<a
								href={resolve(href)}
								aria-current={isActive(href) ? 'page' : undefined}
								onclick={() => (isOpen = false)}
								class="{iconName ? 'flex items-center gap-1.5' : 'block'} {isActive(href) ? CURRENT : LINK}"
							>
								{#if iconName}<Icon name={iconName} />{/if}
								{name}
							</a>
						</li>
					{/each}
					{#if onlogout}
						<li>
							<button
								type="button"
								onclick={() => {
									isOpen = false;
									onlogout();
								}}
								class="{ACTION} w-full"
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
