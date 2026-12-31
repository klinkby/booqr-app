import { describe, expect, it, vi } from 'vitest';

// Mock the generated Paraglide messages so `formatDuration`'s branch choice is
// what's asserted, not the generated locale output. The shapes mirror the real
// templates in messages/en.json.
vi.mock('#lib/paraglide/messages.js', () => ({
	m: {
		durationMinutes: ({ minutes }) => `${minutes} min`,
		durationHours: ({ hours }) => `${hours} h`,
		durationHoursMinutes: ({ hours, minutes }) => `${hours} h ${minutes} min`,
	},
}));

const { DateUtils } = await import('./dateUtils.js');

describe('formatDayMonth', () => {
	it('formats as "day. month"', () => {
		expect(DateUtils.formatDayMonth(new Date(2026, 11, 10), 'en')).toBe('10. December');
		expect(DateUtils.formatDayMonth(new Date(2026, 11, 10), 'da')).toBe('10. december');
	});
});

describe('parseDurationSeconds', () => {
	it('returns 0 for nullish / empty input', () => {
		expect(DateUtils.parseDurationSeconds(null)).toBe(0);
		expect(DateUtils.parseDurationSeconds(undefined)).toBe(0);
		expect(DateUtils.parseDurationSeconds('')).toBe(0);
	});

	it('parses HH:MM:SS including seconds', () => {
		expect(DateUtils.parseDurationSeconds('01:10:10')).toBe(3600 + 600 + 10);
	});

	it('treats missing trailing parts as zero', () => {
		expect(DateUtils.parseDurationSeconds('00:30')).toBe(1800); // HH:MM
		expect(DateUtils.parseDurationSeconds('02')).toBe(7200); // HH only
	});

	it('returns 0 when any part is non-numeric', () => {
		expect(DateUtils.parseDurationSeconds('01:xx:00')).toBe(0);
	});
});

describe('formatDuration', () => {
	it('shows minutes only when under an hour', () => {
		expect(DateUtils.formatDuration('00:30:00')).toBe('30 min');
	});

	it('shows hours only when on a whole hour', () => {
		expect(DateUtils.formatDuration('02:00:00')).toBe('2 h');
	});

	it('shows hours and minutes together', () => {
		expect(DateUtils.formatDuration('01:10:00')).toBe('1 h 10 min');
	});

	it('rounds seconds to the nearest minute', () => {
		expect(DateUtils.formatDuration('00:00:50')).toBe('1 min'); // 50s -> 1 min
	});
});

describe('formatMinutes', () => {
	it('formats whole minutes like formatDuration', () => {
		expect(DateUtils.formatMinutes(45)).toBe('45 min');
		expect(DateUtils.formatMinutes(60)).toBe('1 h');
		expect(DateUtils.formatMinutes(90)).toBe('1 h 30 min');
	});
});

describe('formatHours', () => {
	it('formats minutes as hours with at most one decimal', () => {
		expect(DateUtils.formatHours(800, 'en')).toBe('13.3');
		expect(DateUtils.formatHours(1200, 'en')).toBe('20');
		expect(DateUtils.formatHours(800, 'da')).toBe('13,3');
	});
});

describe('isoWeek', () => {
	it('returns week 52 for late December 2025', () => {
		expect(DateUtils.isoWeek('2025-12-28')).toBe(52);
	});

	it('returns week 53 for the last week of 2026', () => {
		expect(DateUtils.isoWeek('2026-12-28')).toBe(53);
		expect(DateUtils.isoWeek('2026-12-31')).toBe(53);
	});

	it('puts 1 January 2027 in week 53 and 4 January 2027 in week 1', () => {
		expect(DateUtils.isoWeek('2027-01-01')).toBe(53);
		expect(DateUtils.isoWeek('2027-01-04')).toBe(1);
	});

	it('returns week 1 for the first days of January 2026', () => {
		expect(DateUtils.isoWeek('2026-01-01')).toBe(1);
	});
});

describe('toLocalDate / toLocalTime', () => {
	it('formats a Date to zero-padded local Y-M-D and HH:MM', () => {
		const d = new Date(2026, 0, 5, 7, 3); // local Jan 5 2026 07:03
		expect(DateUtils.toLocalDate(d)).toBe('2026-01-05');
		expect(DateUtils.toLocalTime(d)).toBe('07:03');
	});
});

describe('utcToLocalIso', () => {
	it('renders a UTC instant in local time with a T separator', () => {
		// Build the local wall-clock expectation from the same instant so the
		// assertion is timezone-independent.
		const instant = new Date(2026, 5, 1, 14, 45);
		const utc = instant.toISOString();
		expect(DateUtils.utcToLocalIso(utc)).toBe(`${DateUtils.toLocalDate(instant)}T${DateUtils.toLocalTime(instant)}`);
	});
});

describe('formatHmm', () => {
	it('drops seconds and pads minutes', () => {
		expect(DateUtils.formatHmm('00:30:00')).toBe('0:30');
		expect(DateUtils.formatHmm('01:10:10')).toBe('1:10');
		expect(DateUtils.formatHmm('02:00:00')).toBe('2:00');
		expect(DateUtils.formatHmm('')).toBe('0:00');
	});
});

describe('hmmToDuration', () => {
	it('builds the API HH:MM:SS value', () => {
		expect(DateUtils.hmmToDuration('1:10')).toBe('01:10:00');
		expect(DateUtils.hmmToDuration('0:05')).toBe('00:05:00');
		expect(DateUtils.hmmToDuration('12:30')).toBe('12:30:00');
	});
	it('round-trips with formatHmm', () => {
		expect(DateUtils.formatHmm(DateUtils.hmmToDuration('1:45'))).toBe('1:45');
	});
});

describe('parseLocalDate', () => {
	it('parses a real date as local midnight', () => {
		const d = DateUtils.parseLocalDate('2026-01-15');
		expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 0, 15, 0, 0]);
	});

	it('accepts a leap day', () => {
		expect(DateUtils.parseLocalDate('2028-02-29')).not.toBeNull();
	});

	it('rejects impossible dates instead of rolling over', () => {
		expect(DateUtils.parseLocalDate('2026-02-31')).toBeNull();
		expect(DateUtils.parseLocalDate('2026-02-29')).toBeNull();
		expect(DateUtils.parseLocalDate('2026-13-01')).toBeNull();
		expect(DateUtils.parseLocalDate('2026-00-10')).toBeNull();
	});

	it('rejects malformed and empty input', () => {
		for (const value of [null, undefined, '', '2026-1-5', '15-01-2026', '2026-01-15T00:00', 'abc']) {
			expect(DateUtils.parseLocalDate(value)).toBeNull();
		}
	});
});

describe('formatLongDate', () => {
	it('formats a local date with weekday, day, month and year', () => {
		expect(DateUtils.formatLongDate('2026-11-25', 'en')).toBe('Wednesday, November 25, 2026');
		expect(DateUtils.formatLongDate('2026-11-25', 'da')).toBe('onsdag den 25. november 2026');
	});

	it('returns an empty string for an empty date', () => {
		expect(DateUtils.formatLongDate('', 'en')).toBe('');
	});
});

describe('formatMediumDate', () => {
	// Midday UTC lands on the same calendar day in every common timezone.
	it('formats an ISO timestamp as a medium date', () => {
		expect(DateUtils.formatMediumDate('2027-02-25T12:00:00Z', 'en')).toBe('Feb 25, 2027');
		expect(DateUtils.formatMediumDate('2027-02-25T12:00:00Z', 'da')).toBe('25. feb. 2027');
	});

	it('returns an empty string for an empty or invalid timestamp', () => {
		expect(DateUtils.formatMediumDate('', 'en')).toBe('');
		expect(DateUtils.formatMediumDate('not a date', 'en')).toBe('');
	});
});

describe('formatDateTime', () => {
	const iso = new Date(2026, 11, 8, 14, 30, 5).toISOString();

	it('uses colons in Danish time, not ICU dots', () => {
		expect(DateUtils.formatDateTime(iso, 'da')).toBe('08.12.2026 14:30:05');
	});

	it('keeps the English 12-hour clock', () => {
		expect(DateUtils.formatDateTime(iso, 'en')).toMatch(/^12\/8\/26 2:30:05\sPM$/);
	});

	it('returns empty for missing or invalid input', () => {
		expect(DateUtils.formatDateTime(null, 'da')).toBe('');
		expect(DateUtils.formatDateTime('not-a-date', 'da')).toBe('');
	});
});

describe('weekRange', () => {
	// Built from local dates so the assertions hold in any timezone.
	const iso = (y, mo, d, h = 0) => new Date(y, mo, d, h).toISOString();

	it('spans local Monday midnight to the next Monday', () => {
		const range = { from: iso(2026, 11, 7), to: iso(2026, 11, 14) };
		expect(DateUtils.weekRange(iso(2026, 11, 9, 9))).toEqual(range); // Wednesday
		expect(DateUtils.weekRange(iso(2026, 11, 7))).toEqual(range); // Monday midnight
		expect(DateUtils.weekRange(iso(2026, 11, 13, 23))).toEqual(range); // Sunday night
	});

	it('crosses a month boundary', () => {
		expect(DateUtils.weekRange(iso(2027, 0, 1, 10))).toEqual({ from: iso(2026, 11, 28), to: iso(2027, 0, 4) });
	});
});

describe('addDays', () => {
	it('moves by local calendar days, keeping the time of day', () => {
		const d = new Date(2026, 11, 18, 9, 30);
		expect(DateUtils.addDays(d, 28)).toEqual(new Date(2027, 0, 15, 9, 30));
		expect(DateUtils.addDays(d, -7)).toEqual(new Date(2026, 11, 11, 9, 30));
	});

	it('keeps local midnight across a DST change', () => {
		// Spans the last Sunday of March, when European clocks spring forward.
		expect(DateUtils.addDays(new Date(2026, 2, 23), 7)).toEqual(new Date(2026, 2, 30));
	});

	it('does not mutate its argument', () => {
		const d = new Date(2026, 11, 18);
		DateUtils.addDays(d, 1);
		expect(d).toEqual(new Date(2026, 11, 18));
	});
});

describe('isInRange', () => {
	const from = '2026-12-07T00:00:00.000Z';
	const to = '2026-12-14T00:00:00.000Z';

	it('includes the start and excludes the end', () => {
		expect(DateUtils.isInRange(from, from, to)).toBe(true);
		expect(DateUtils.isInRange('2026-12-09T09:00:00Z', from, to)).toBe(true);
		expect(DateUtils.isInRange(to, from, to)).toBe(false);
		expect(DateUtils.isInRange('2026-12-06T23:59:59Z', from, to)).toBe(false);
	});

	it('is false without a range', () => {
		expect(DateUtils.isInRange(from, null, to)).toBe(false);
		expect(DateUtils.isInRange(from, from, null)).toBe(false);
	});
});
