import { describe, it, expect } from 'vitest';
import { isoWeekNumber } from './weekNumber.js';

describe('isoWeekNumber', () => {
	it('returns week 52 for late December 2025', () => {
		expect(isoWeekNumber(new Date(2025, 11, 28))).toBe(52);
	});

	it('returns week 53 for the last week of 2026', () => {
		expect(isoWeekNumber(new Date(2026, 11, 28))).toBe(53);
		expect(isoWeekNumber(new Date(2026, 11, 31))).toBe(53);
	});

	it('returns week 1 for early January 2027', () => {
		expect(isoWeekNumber(new Date(2027, 0, 1))).toBe(53);
		expect(isoWeekNumber(new Date(2027, 0, 4))).toBe(1);
	});

	it('returns week 1 for the first days of January 2026', () => {
		expect(isoWeekNumber(new Date(2026, 0, 1))).toBe(1);
	});
});
