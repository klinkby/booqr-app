/** `scrollTo`/`scrollIntoView` behaviour: smooth unless the user prefers reduced motion. */
export function scrollBehavior() {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
