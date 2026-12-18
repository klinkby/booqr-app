import { scrollBehavior } from './motion.js';

// Below `lg` the `sidePanel` token makes a panel a bottom sheet over the page.
const SHEET_QUERY = '(max-width: 1023.98px)';

/**
 * Svelte action for a `sidePanel` element. While it is a bottom sheet (below `lg`), opening it:
 * - moves focus into it (give it `tabindex="-1"`), so screen readers hear what opened;
 * - pads the page by the sheet's height, so content can scroll clear of it;
 * - centres `target()` (the element the sheet is about) in the band between the sticky
 *   `#site-header` and the sheet, re-centring as the sheet grows (details loading) until
 *   the user scrolls themselves.
 * A new `key` (another item opened in the same sheet) starts over.
 *
 * @param {HTMLElement} node
 * @param {{ key: unknown, target: () => Element | null | undefined }} params
 */
export function bottomSheet(node, params) {
	let stop = open(node, params);
	return {
		update(next) {
			const reopen = next.key !== params.key;
			params = next;
			if (reopen) {
				stop();
				stop = open(node, params);
			}
		},
		destroy: () => stop(),
	};
}

function open(node, params) {
	if (!window.matchMedia(SHEET_QUERY).matches) return () => {};
	let userScrolled = false;
	let frame = 0;
	const onUserScroll = () => (userScrolled = true);
	const userEvents = ['wheel', 'touchmove', 'keydown'];

	function centre() {
		document.body.style.paddingBottom = `${node.offsetHeight}px`;
		const target = params.target();
		if (userScrolled || !target) return;
		const top = document.getElementById('site-header')?.getBoundingClientRect().bottom ?? 0;
		const bottom = node.getBoundingClientRect().top;
		const rect = target.getBoundingClientRect();
		const delta = rect.top + rect.height / 2 - (top + bottom) / 2;
		if (Math.abs(delta) >= 2) window.scrollTo({ top: window.scrollY + delta, behavior: scrollBehavior() });
	}
	// Next frame: the target has its selected styling and the sheet its new height.
	const observer = new ResizeObserver(() => {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(centre);
	}); // also fires once on observe

	node.focus({ preventScroll: true });
	observer.observe(node);
	for (const type of userEvents) window.addEventListener(type, onUserScroll, { passive: true });
	return () => {
		cancelAnimationFrame(frame);
		observer.disconnect();
		for (const type of userEvents) window.removeEventListener(type, onUserScroll);
		document.body.style.paddingBottom = '';
	};
}
