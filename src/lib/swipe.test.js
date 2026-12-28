import { describe, expect, it } from 'vitest';
import { swipeDirection } from './swipe.js';

describe('swipeDirection', () => {
	it.each([
		[-120, 10, -1], // swipe left
		[120, 10, 1], // swipe right
		[-50, 0, -1], // exactly the threshold counts
		[50, 0, 1],
		[-49, 0, 0], // below the threshold
		[49, 0, 0],
		[0, 0, 0],
		[-100, 80, 0], // too vertical: scrolling, not swiping
		[100, 80, 0],
		[-100, 66, -1], // 100 >= 1.5 * 66 dominates
		[-100, 67, 0], // just under the dominance factor
	])('dx=%d dy=%d -> %d', (dx, dy, expected) => {
		expect(swipeDirection(dx, dy)).toBe(expected);
	});
});
