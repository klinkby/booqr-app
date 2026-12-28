import { describe, expect, it } from 'vitest';
import { swipeDirection } from './swipe.js';

describe('swipeDirection', () => {
	it.each([
		[-50, 0, -1], // exactly the threshold, left
		[50, 0, 1], // right
		[-49, 0, 0], // below the threshold
		[49, 0, 0],
		[-100, 66, -1], // dominates the vertical movement
		[-100, 67, 0], // too vertical: scrolling
	])('dx=%d dy=%d -> %d', (dx, dy, expected) => {
		expect(swipeDirection(dx, dy)).toBe(expected);
	});
});
