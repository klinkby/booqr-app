<!--
  Presentational language toggle link.
  Shows the alternate language name in that language's own text,
  so users can always find it regardless of the current language.
  Its flag is monochrome until the button is hovered, focused or pressed.
-->
<script>
	let { current, alternate, ontoggle } = $props();

	const labels = { da: 'Dansk', en: 'English' };
</script>

<button
	type="button"
	class="group inline-flex items-center gap-1 font-semibold text-gray-600 hover:text-gray-900"
	lang={alternate}
	aria-label={current === 'da' ? 'Switch to English' : 'Skift til dansk'}
	onclick={ontoggle}
>
	<svg
		class="h-3 w-4 rounded-xs grayscale-80 transition group-hover:grayscale-0 group-focus-visible:grayscale-0 group-active:grayscale-0"
		viewBox="0 0 60 42"
		preserveAspectRatio="none"
		aria-hidden="true"
	>
		{#if alternate === 'da'}
			<path fill="#c8102e" d="M0 0h60v42H0z" />
			<path fill="#fff" d="M18 0h8v42h-8z M0 17h60v8H0z" />
		{:else}
			<path fill="#012169" d="M0 0h60v42H0z" />
			<path stroke="#fff" stroke-width="8" d="M0 0l60 42M60 0L0 42" />
			<path stroke="#c8102e" stroke-width="3" d="M0 0l60 42M60 0L0 42" />
			<path stroke="#fff" stroke-width="14" d="M30 0v42M0 21h60" />
			<path stroke="#c8102e" stroke-width="8" d="M30 0v42M0 21h60" />
		{/if}
	</svg>
	{labels[alternate]}
</button>
