import { DateUtils } from '#lib/dateUtils.js';

/**
 * Pure, side-effect-free availability arithmetic for the customer booking
 * wizard (`/book/[serviceId]` steps 2–5). Extracted from `bookingData.svelte.js`
 * so the slot/vacancy math is unit-testable in isolation — the reactive hook
 * `useBookingData` composes these static methods inside its `$derived`s.
 *
 * The server splits a vacancy on booking, so `bookingId === null` plus a window
 * ≥ the service's duration is exactly "bookable" (see [[vacancy-split-on-booking]]).
 *
 * This file is deliberately plain `.js` (not `.svelte.js`): the `new Date` /
 * `new Set` values built here are fresh, immediately-consumed values, never
 * reactive state, so they must live outside `eslint-plugin-svelte`'s
 * prefer-svelte-reactivity scope.
 */
export class BookingAvailability {
	/** Local `Date` for the first day of the 'YYYY-MM' month string. */
	static monthStart(monthStr) {
		const [y, m] = monthStr.split('-').map(Number);
		return new Date(y, m - 1, 1);
	}

	/** First day of the month `n` months after `date` (n may be negative). */
	static addMonths(date, n) {
		return new Date(date.getFullYear(), date.getMonth() + n, 1);
	}

	/** Today's local date as 'YYYY-MM-DD'. */
	static todayStr() {
		return DateUtils.toLocalDate(new Date());
	}

	/**
	 * Every start time in `vacancy` that leaves room for `durationMs`, counted in whole `stepMs` steps
	 * from the vacancy's own start (never from the clock), and not before `minStartMs`.
	 * Mirrors StatisticsRepository.GetNextAvailable in booqr; if one changes the other must follow.
	 * A step that is not positive gives no slots.
	 */
	static slotsForVacancy(vacancy, durationMs, minStartMs, stepMs) {
		if (!(stepMs > 0)) return [];
		const vacStartMs = new Date(vacancy.startTime).getTime();
		const vacEndMs = new Date(vacancy.endTime).getTime();
		const steps = Math.ceil(Math.max(0, minStartMs - vacStartMs) / stepMs);
		const slots = [];
		for (let curMs = vacStartMs + steps * stepMs; curMs + durationMs <= vacEndMs; curMs += stepMs) {
			slots.push(new Date(curMs));
		}
		return slots;
	}

	/** Employees that can perform `service`, from the full `allEmployees` list. */
	static computeServiceEmployees(service, allEmployees) {
		if (!service) return [];
		const ids = new Set((service.employees ?? []).map(String));
		return allEmployees.filter((e) => ids.has(String(e.id)));
	}

	/** Bookable for this service, regardless of the user's location/employee choice yet. */
	static computeCandidateVacancies(service, vacancies, durationMs, nowMs) {
		if (!service || durationMs <= 0) return [];
		const employeeIds = new Set((service.employees ?? []).map(String));
		return vacancies.filter((v) => {
			if (v.bookingId !== null && v.bookingId !== undefined) return false;
			if (!employeeIds.has(String(v.employeeId))) return false;
			const endMs = new Date(v.endTime).getTime();
			if (endMs <= nowMs) return false;
			const startMs = new Date(v.startTime).getTime();
			return endMs - startMs >= durationMs;
		});
	}

	/** Map<'YYYY-MM-DD' (local), number> — bookable slot count for every day, across the fetched horizon, with at least one. */
	static computeDaysWithSlots(selectedVacancies, durationMs, nowMs, stepMs) {
		const map = new Map();
		if (durationMs <= 0) return map;
		for (const v of selectedVacancies) {
			for (const slot of BookingAvailability.slotsForVacancy(v, durationMs, nowMs, stepMs)) {
				const day = DateUtils.toLocalDate(slot);
				map.set(day, (map.get(day) ?? 0) + 1);
			}
		}
		return map;
	}

	/** First 'YYYY-MM-DD' in the sorted `dates` that falls in `month` ('YYYY-MM'), or null. */
	static firstDateInMonth(dates, month) {
		return dates.find((d) => d.startsWith(month)) ?? null;
	}

	/** Traffic-light level for a day's bookable slot count: 'low' (< 2) or 'high'. */
	static availabilityLevel(slots = 0) {
		return slots < 2 ? 'low' : 'high';
	}

	/** Concrete bookable slots on `dateStr` (local), sorted ascending by start time. */
	static computeSlotsForDate(selectedVacancies, dateStr, durationMs, nowMs, stepMs) {
		if (durationMs <= 0 || !dateStr) return [];
		const results = [];
		for (const v of selectedVacancies) {
			if (DateUtils.toLocalDate(new Date(v.startTime)) !== dateStr) continue;
			for (const slot of BookingAvailability.slotsForVacancy(v, durationMs, nowMs, stepMs)) {
				results.push({
					vacancyId: v.id,
					employeeId: v.employeeId,
					locationId: v.locationId,
					startTime: slot,
					endTime: new Date(slot.getTime() + durationMs),
				});
			}
		}
		results.sort((a, b) => a.startTime - b.startTime);
		return results;
	}
}
