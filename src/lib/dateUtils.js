import { m } from '#lib/paraglide/messages.js';

export class DateUtils {
	static #pad(n) {
		return String(n).padStart(2, '0');
	}

	static toLocalDate(d) {
		return `${d.getFullYear()}-${DateUtils.#pad(d.getMonth() + 1)}-${DateUtils.#pad(d.getDate())}`;
	}

	/**
	 * Parses a `YYYY-MM-DD` string as local midnight. Returns `null` unless the
	 * date really exists — `new Date('2026-02-31T00:00')` silently rolls over
	 * to 3 March, so the result must round-trip back to the input.
	 *
	 * @param {string | null | undefined} value
	 * @returns {Date | null}
	 */
	static parseLocalDate(value) {
		if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
		const d = new Date(`${value}T00:00`);
		return DateUtils.toLocalDate(d) === value ? d : null;
	}

	/** "10. December" — the day format used across the booking flow. */
	static formatDayMonth(d, locale) {
		return `${d.getDate()}. ${d.toLocaleDateString(locale, { month: 'long' })}`;
	}

	/** "Wednesday, November 25, 2026" from a local `YYYY-MM-DD`; '' when empty. Side-panel date line. */
	static formatLongDate(date, locale) {
		if (!date) return '';
		return new Date(date + 'T00:00').toLocaleDateString(locale, {
			weekday: 'long',
			year: 'numeric',
			month: 'long',
			day: 'numeric',
		});
	}

	/** "Feb 25, 2027" / "25. feb. 2027" from an ISO timestamp; '' when empty or invalid. */
	static formatMediumDate(iso, locale) {
		const d = iso ? new Date(iso) : null;
		if (!d || Number.isNaN(d.getTime())) return '';
		return d.toLocaleDateString(locale, { dateStyle: 'medium' });
	}

	static #dateTimeFormats = new Map();

	/**
	 * Short date + time with seconds, e.g. "08.12.2026 14:30:05" (da) or
	 * "12/8/26 2:30:05 PM" (en). ICU's Danish default separates time fields
	 * with dots ("14.30.05") and puts ", " before the time; for every locale the
	 * date and time are joined by a single space and hour/minute/second by colons. The formatter is cached per locale since this runs per
	 * table cell. '' for a missing or invalid timestamp.
	 */
	static formatDateTime(iso, locale) {
		const d = iso ? new Date(iso) : null;
		if (!d || Number.isNaN(d.getTime())) return '';
		let fmt = DateUtils.#dateTimeFormats.get(locale);
		if (!fmt) {
			fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'medium' });
			DateUtils.#dateTimeFormats.set(locale, fmt);
		}
		const parts = fmt.formatToParts(d);
		const isTimeField = (p) => p?.type === 'hour' || p?.type === 'minute' || p?.type === 'second';
		return parts
			.map((p, i) => {
				if (p.type !== 'literal') return p.value;
				if (parts[i + 1]?.type === 'hour') return ' ';
				return isTimeField(parts[i - 1]) && isTimeField(parts[i + 1]) ? ':' : p.value;
			})
			.join('');
	}

	static toLocalTime(d) {
		return `${DateUtils.#pad(d.getHours())}:${DateUtils.#pad(d.getMinutes())}`;
	}

	/**
	 * The Monday-first week containing `iso`, local midnight to the next Monday's,
	 * as the UTC ISO strings the plan calendar puts in `?from=&to=`.
	 *
	 * @param {string} iso
	 * @returns {{ from: string, to: string }}
	 */
	static weekRange(iso) {
		const d = new Date(iso);
		const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
		const next = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
		return { from: monday.toISOString(), to: next.toISOString() };
	}

	/**
	 * `d` moved by `n` local calendar days, keeping its time of day (DST-safe:
	 * a day is not always 24 hours).
	 *
	 * @param {Date} d
	 * @param {number} n
	 * @returns {Date}
	 */
	static addDays(d, n) {
		const r = new Date(d);
		r.setDate(r.getDate() + n);
		return r;
	}

	/** Whether `iso` falls in `[from, to)`; false when either bound is missing. */
	static isInRange(iso, from, to) {
		const t = new Date(iso).getTime();
		return !!from && !!to && t >= new Date(from).getTime() && t < new Date(to).getTime();
	}

	/** The current instant as a UTC ISO string, e.g. for an API `FromTime` of "now". */
	static nowUtcIso() {
		return new Date().toISOString();
	}

	static utcToLocalIso(utcString) {
		const d = new Date(utcString);
		return `${DateUtils.toLocalDate(d)}T${DateUtils.toLocalTime(d)}`;
	}

	/**
	 * Parses an API duration string ("HH:MM:SS", seconds included — live data
	 * uses values like "01:10:10") into total whole seconds. Used wherever the
	 * duration feeds into slot arithmetic, where dropping seconds would let a
	 * service's true length undershoot the grid.
	 *
	 * @param {string | null | undefined} duration
	 * @returns {number}
	 */
	static parseDurationSeconds(duration) {
		if (!duration) return 0;
		const parts = duration.split(':').map(Number);
		if (parts.some((n) => Number.isNaN(n))) return 0;
		const [hours = 0, minutes = 0, seconds = 0] = parts;
		return hours * 3600 + minutes * 60 + seconds;
	}

	/**
	 * Formats a duration for display in hours and minutes only — never
	 * seconds, per the wizard spec ("30 min", "1 h 10 min").
	 *
	 * @param {string | null | undefined} duration
	 * @returns {string}
	 */
	static formatDuration(duration) {
		return DateUtils.formatMinutes(Math.round(DateUtils.parseDurationSeconds(duration) / 60));
	}

	/**
	 * Formats a whole number of minutes like `formatDuration` ("45 min", "1 h 10 min").
	 *
	 * @param {number} totalMinutes
	 * @returns {string}
	 */
	static formatMinutes(totalMinutes) {
		const hours = Math.floor(totalMinutes / 60);
		const minutes = totalMinutes % 60;
		if (hours === 0) return m.durationMinutes({ minutes });
		if (minutes === 0) return m.durationHours({ hours });
		return m.durationHoursMinutes({ hours, minutes });
	}

	/**
	 * Formats minutes as localized hours with at most one decimal, e.g. `13,3` (da) or `13.3` (en).
	 *
	 * @param {number} minutes
	 * @param {string} locale
	 * @returns {string}
	 */
	static formatHours(minutes, locale) {
		return (minutes / 60).toLocaleString(locale, { maximumFractionDigits: 1 });
	}

	/**
	 * ISO 8601 week number of a `YYYY-MM-DD` date.
	 *
	 * @param {string} isoDate
	 * @returns {number}
	 */
	static isoWeek(isoDate) {
		const d = new Date(isoDate);
		d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); // the Thursday of that week decides its year
		return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
	}

	/**
	 * Formats an API duration (`HH:MM:SS`) as `H:mm`, rounding to whole minutes.
	 *
	 * @param {string | null | undefined} duration
	 * @returns {string} e.g. `0:30`, `1:10`
	 */
	static formatHmm(duration) {
		const totalMinutes = Math.round(DateUtils.parseDurationSeconds(duration) / 60);
		return `${Math.floor(totalMinutes / 60)}:${String(totalMinutes % 60).padStart(2, '0')}`;
	}

	/**
	 * Converts `H:mm` input to the API's `HH:MM:SS` duration.
	 *
	 * @param {string} hmm e.g. `1:10`
	 * @returns {string} e.g. `01:10:00`
	 */
	static hmmToDuration(hmm) {
		const [hours = '0', minutes = '0'] = hmm.trim().split(':');
		return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}:00`;
	}
}
