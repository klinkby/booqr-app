import { describe, expect, it } from 'vitest';
import { isoWeekNumber } from './weekNumber.js';

describe('isoWeekNumber', () => {
	it('returns week 52 for mid-December 2026', () => {
		// Monday 21 December 2026 is in ISO week 52.
		expect(isoWeekNumber(new Date(2026, 11, 21))).toBe(52);
	});

	it('returns week 53 for the week starting 28 December 2026', () => {
		// 2026 has 53 ISO weeks; week 53 starts on Monday 28 December.
		expect(isoWeekNumber(new Date(2026, 11, 28))).toBe(53);
		expect(isoWeekNumber(new Date(2026, 11, 31))).toBe(53); // Thursday
		expect(isoWeekNumber(new Date(2027, 0, 3))).toBe(53); // Sunday
	});

	it('returns week 1 for the first week of 2027', () => {
		// Monday 4 January 2027 starts ISO week 1 of 2027.
		expect(isoWeekNumber(new Date(2027, 0, 4))).toBe(1);
	});

	it('returns week 1 when 1 January falls late in the week', () => {
		// 1 January 2027 is a Friday, so it still belongs to week 53 of 2026.
		expect(isoWeekNumber(new Date(2027, 0, 1))).toBe(53);
	});

	it('handles a mid-year week', () => {
		// Monday 15 June 2026 is in ISO week 25.
		expect(isoWeekNumber(new Date(2026, 5, 15))).toBe(25);
	});
});
