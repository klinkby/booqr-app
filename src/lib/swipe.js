// A horizontal touch gesture only counts as a swipe past this distance (px)…
const MIN_SWIPE_PX = 50;
// …and only when it dominates the vertical movement by this factor, so scrolling
// the page never navigates the calendar.
const DOMINANCE = 1.5;

/**
 * Maps a touch gesture's total movement to a swipe direction:
 * `-1` swipe left (next), `1` swipe right (previous), `0` not a swipe.
 *
 * @param {number} dx horizontal movement in px (negative = left)
 * @param {number} dy vertical movement in px
 * @returns {-1 | 0 | 1}
 */
export function swipeDirection(dx, dy) {
	if (Math.abs(dx) < MIN_SWIPE_PX) return 0;
	if (Math.abs(dx) < Math.abs(dy) * DOMINANCE) return 0;
	return dx < 0 ? -1 : 1;
}

// Gestures starting on these never swipe: events are draggable, the toolbar and
// form controls have their own behavior.
const SWIPE_EXCLUDE = '.ec-event, .ec-toolbar, button, a, select, input, textarea';

/**
 * Svelte action: calls `onSwipe(direction)` when a horizontal touch swipe ends on
 * `node` (`-1` left, `1` right). `touchstart`/`touchcancel` are passive so page
 * scrolling is never blocked; a recognized swipe preventDefaults `touchend`
 * and swallows one trailing click at capture phase, so the swipe's synthetic
 * click can't also trigger a click handler (e.g. the calendar's dateClick).
 *
 * @param {HTMLElement} node
 * @param {(direction: -1 | 1) => void} onSwipe
 */
export function swipe(node, onSwipe) {
	let start = null;
	const onStart = (e) => {
		start =
			e.touches.length === 1 && !e.target.closest(SWIPE_EXCLUDE)
				? { x: e.touches[0].clientX, y: e.touches[0].clientY }
				: null;
	};
	const onEnd = (e) => {
		if (!start) return;
		const t = e.changedTouches[0];
		const direction = swipeDirection(t.clientX - start.x, t.clientY - start.y);
		start = null;
		if (direction === 0) return;
		e.preventDefault();
		node.addEventListener('click', (ev) => ev.stopPropagation(), { capture: true, once: true });
		onSwipe(direction);
	};
	const onCancel = () => (start = null);
	node.addEventListener('touchstart', onStart, { passive: true });
	node.addEventListener('touchend', onEnd); // not passive: may preventDefault()
	node.addEventListener('touchcancel', onCancel, { passive: true });
	return {
		destroy() {
			node.removeEventListener('touchstart', onStart);
			node.removeEventListener('touchend', onEnd);
			node.removeEventListener('touchcancel', onCancel);
		},
	};
}
