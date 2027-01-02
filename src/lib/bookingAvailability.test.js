import { describe, expect, it } from 'vitest';
import { BookingAvailability } from './bookingAvailability.js';

// These tests exercise the pure slot/vacancy arithmetic extracted from the
// booking wizard hook. Time-of-day grouping (`computeDaysWithSlots`,
// `computeSlotsForDate`, `todayStr`) goes through `DateUtils.toLocalDate`, which
// is local-timezone-dependent — those cases build their vacancies with the
// local `Date(y, m, d, h, min)` constructor and a local-midnight epoch so the
// assertions hold under any `TZ` the runner uses. The ms-only methods
// (`slotsForVacancy`, `computeCandidateVacancies`) compare epoch values
// directly and are timezone-independent.

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const STEP = 15 * MINUTE_MS; // the default booking step

/** Epoch ms for a local wall-clock time — mirrors how vacancy ISO strings land after `new Date(...)`. */
const localMs = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min, 0, 0).getTime();

const vac = (startMs, endMs) => ({
	startTime: new Date(startMs).toISOString(),
	endTime: new Date(endMs).toISOString(),
});

describe('slotsForVacancy', () => {
	const at = (h, min = 0) => localMs(2026, 6, 1, h, min);
	/** Start times as local "HH:MM" strings, so failures read clearly. */
	const hhmm = (slots) =>
		slots.map((d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);

	it('enumerates every step start that leaves room for the duration', () => {
		const start = at(9);
		const end = start + HOUR_MS; // one-hour window
		const slots = BookingAvailability.slotsForVacancy(vac(start, end), 30 * MINUTE_MS, 0, STEP);
		// 30-min service in a 60-min window: 09:00, 09:15, 09:30 (09:45 would end 10:15 > 10:00)
		expect(slots.map((d) => d.getTime())).toEqual([start, start + STEP, start + 2 * STEP]);
	});

	it('returns no slots when the duration exceeds the window', () => {
		const start = at(9);
		expect(BookingAvailability.slotsForVacancy(vac(start, start + STEP), HOUR_MS, 0, STEP)).toEqual([]);
	});

	it('starts at the first whole step at or after minStartMs, counted from the vacancy start', () => {
		const start = at(9);
		const end = start + 2 * HOUR_MS;
		const minStart = at(9, 20); // step 30 counted from 09:00 -> 09:30, not the clock grid
		const slots = BookingAvailability.slotsForVacancy(vac(start, end), 30 * MINUTE_MS, minStart, 30 * MINUTE_MS);
		expect(slots[0].getTime()).toBe(at(9, 30));
	});

	it('offers a vacancy that starts off the quarter hour from its own start (10:10, step 15)', () => {
		const slots = BookingAvailability.slotsForVacancy(vac(at(10, 10), at(11, 10)), 30 * MINUTE_MS, 0, STEP);
		expect(hhmm(slots)).toEqual(['10:10', '10:25', '10:40']);
	});

	describe('step 60 on a vacancy 10:15-16:15', () => {
		const day = vac(at(10, 15), at(16, 15));

		it('nothing booked: 10:15, 11:15 ... and never 11:00', () => {
			const slots = BookingAvailability.slotsForVacancy(day, HOUR_MS, at(10), 60 * MINUTE_MS);
			expect(hhmm(slots)).toEqual(['10:15', '11:15', '12:15', '13:15', '14:15', '15:15']);
		});

		it('after a 45-minute booking at 10:15 the rest starts at 11:00, then on the hour', () => {
			const rest = vac(at(11), at(16, 15));
			const slots = BookingAvailability.slotsForVacancy(rest, HOUR_MS, at(10), 60 * MINUTE_MS);
			expect(hhmm(slots)).toEqual(['11:00', '12:00', '13:00', '14:00', '15:00']);
		});

		it('at 10:40 with nothing booked the first time is 11:15', () => {
			const slots = BookingAvailability.slotsForVacancy(day, HOUR_MS, at(10, 40), 60 * MINUTE_MS);
			expect(hhmm(slots)).toEqual(['11:15', '12:15', '13:15', '14:15', '15:15']);
		});
	});

	it('steps of 45 minutes count from the vacancy start', () => {
		const slots = BookingAvailability.slotsForVacancy(vac(at(10), at(12)), 30 * MINUTE_MS, 0, 45 * MINUTE_MS);
		expect(hhmm(slots)).toEqual(['10:00', '10:45', '11:30']); // 11:30 + 30 min ends exactly at 12:00
	});

	it('a step that is not positive gives no slots instead of looping', () => {
		const v = vac(at(9), at(11));
		expect(BookingAvailability.slotsForVacancy(v, 30 * MINUTE_MS, 0, 0)).toEqual([]);
		expect(BookingAvailability.slotsForVacancy(v, 30 * MINUTE_MS, 0, -STEP)).toEqual([]);
		expect(BookingAvailability.slotsForVacancy(v, 30 * MINUTE_MS, 0, Number.NaN)).toEqual([]);
	});
});

describe('computeServiceEmployees', () => {
	const employees = [{ id: 1 }, { id: 2 }, { id: 3 }];

	it('returns [] when service is nullish', () => {
		expect(BookingAvailability.computeServiceEmployees(null, employees)).toEqual([]);
	});

	it('filters to employees listed on the service, matching across string/number ids', () => {
		const service = { employees: ['1', 3] };
		expect(BookingAvailability.computeServiceEmployees(service, employees)).toEqual([{ id: 1 }, { id: 3 }]);
	});

	it('treats a missing employees array as empty', () => {
		expect(BookingAvailability.computeServiceEmployees({}, employees)).toEqual([]);
	});
});

describe('computeCandidateVacancies', () => {
	const now = localMs(2026, 6, 1, 8, 0);
	const service = { employees: ['10'] };
	const futureStart = now + HOUR_MS;
	const base = { employeeId: 10, bookingId: null };
	const vac = (over) => ({
		...base,
		startTime: new Date(futureStart).toISOString(),
		endTime: new Date(futureStart + HOUR_MS).toISOString(),
		...over,
	});

	it('returns [] when service is nullish or duration is non-positive', () => {
		expect(BookingAvailability.computeCandidateVacancies(null, [vac()], 1000, now)).toEqual([]);
		expect(BookingAvailability.computeCandidateVacancies(service, [vac()], 0, now)).toEqual([]);
	});

	it('keeps an unbooked, future, long-enough vacancy for a listed employee', () => {
		expect(BookingAvailability.computeCandidateVacancies(service, [vac()], 30 * 60 * 1000, now)).toHaveLength(1);
	});

	it('drops already-booked vacancies (bookingId set)', () => {
		expect(
			BookingAvailability.computeCandidateVacancies(service, [vac({ bookingId: 5 })], 30 * 60 * 1000, now),
		).toEqual([]);
	});

	it('drops vacancies for an employee not on the service', () => {
		expect(
			BookingAvailability.computeCandidateVacancies(service, [vac({ employeeId: 99 })], 30 * 60 * 1000, now),
		).toEqual([]);
	});

	it('drops vacancies that have already ended', () => {
		const past = vac({
			startTime: new Date(now - 2 * HOUR_MS).toISOString(),
			endTime: new Date(now - HOUR_MS).toISOString(),
		});
		expect(BookingAvailability.computeCandidateVacancies(service, [past], 30 * 60 * 1000, now)).toEqual([]);
	});

	it('drops vacancies shorter than the service duration', () => {
		const short = vac({ endTime: new Date(futureStart + 10 * 60 * 1000).toISOString() });
		expect(BookingAvailability.computeCandidateVacancies(service, [short], 30 * 60 * 1000, now)).toEqual([]);
	});
});

describe('computeDaysWithSlots', () => {
	it('returns an empty map for a non-positive duration', () => {
		expect(BookingAvailability.computeDaysWithSlots([{}], 0, 0, STEP).size).toBe(0);
	});

	it('collects the local dates of every vacancy that yields a slot', () => {
		const day1 = localMs(2026, 6, 1, 9, 0);
		const day3 = localMs(2026, 6, 3, 9, 0);
		const vacancies = [
			{ startTime: new Date(day1).toISOString(), endTime: new Date(day1 + HOUR_MS).toISOString() },
			{ startTime: new Date(day3).toISOString(), endTime: new Date(day3 + HOUR_MS).toISOString() },
		];
		const map = BookingAvailability.computeDaysWithSlots(vacancies, 30 * 60 * 1000, 0, STEP);
		expect([...map.keys()].sort()).toEqual(['2026-06-01', '2026-06-03']);
	});

	it('counts the bookable 15-minute starts per day', () => {
		const a = localMs(2026, 6, 1, 9, 0);
		const b = localMs(2026, 6, 1, 11, 0);
		const map = BookingAvailability.computeDaysWithSlots(
			[vac(a, a + HOUR_MS), vac(b, b + HOUR_MS)],
			30 * 60 * 1000,
			0,
			STEP,
		);
		expect(map.get('2026-06-01')).toBe(6); // 09:00/15/30 + 11:00/15/30
	});
});

describe('firstDateInMonth', () => {
	it('returns the first date in the month, or null', () => {
		const dates = ['2026-11-28', '2026-12-03', '2026-12-10'];
		expect(BookingAvailability.firstDateInMonth(dates, '2026-12')).toBe('2026-12-03');
		expect(BookingAvailability.firstDateInMonth(dates, '2027-01')).toBeNull();
	});
});

describe('availabilityLevel', () => {
	it('maps fewer than 2 slots to low', () => {
		expect(BookingAvailability.availabilityLevel(0)).toBe('low');
		expect(BookingAvailability.availabilityLevel(1)).toBe('low');
		expect(BookingAvailability.availabilityLevel()).toBe('low');
	});

	it('maps 2 or more slots to high', () => {
		expect(BookingAvailability.availabilityLevel(2)).toBe('high');
		expect(BookingAvailability.availabilityLevel(10)).toBe('high');
	});
});

describe('computeSlotsForDate', () => {
	it('returns [] for empty dateStr or non-positive duration', () => {
		expect(BookingAvailability.computeSlotsForDate([{}], '', 1000, 0, STEP)).toEqual([]);
		expect(BookingAvailability.computeSlotsForDate([{}], '2026-06-01', 0, 0, STEP)).toEqual([]);
	});

	it('returns only the requested date, sorted ascending, with correct slot metadata', () => {
		const dayStart = localMs(2026, 6, 1, 9, 0);
		const otherDay = localMs(2026, 6, 2, 9, 0);
		const duration = 30 * 60 * 1000;
		const vacancies = [
			{
				id: 'v2',
				employeeId: 10,
				locationId: 20,
				startTime: new Date(otherDay).toISOString(),
				endTime: new Date(otherDay + HOUR_MS).toISOString(),
			},
			{
				id: 'v1',
				employeeId: 11,
				locationId: 21,
				startTime: new Date(dayStart).toISOString(),
				endTime: new Date(dayStart + HOUR_MS).toISOString(),
			},
		];
		const slots = BookingAvailability.computeSlotsForDate(vacancies, '2026-06-01', duration, 0, STEP);
		expect(slots).toHaveLength(3); // 09:00, 09:15, 09:30
		expect(slots.every((s) => s.vacancyId === 'v1')).toBe(true);
		expect(slots[0]).toMatchObject({ vacancyId: 'v1', employeeId: 11, locationId: 21 });
		expect(slots[0].startTime.getTime()).toBe(dayStart);
		expect(slots[0].endTime.getTime()).toBe(dayStart + duration);
		// ascending
		expect(slots[1].startTime.getTime()).toBe(dayStart + STEP);
		expect(slots[2].startTime.getTime()).toBe(dayStart + 2 * STEP);
	});
});
