/**
 * ISO 8601 week number for a local date. Week 1 is the week with the year's
 * first Thursday; weeks start on Monday. 2026 has a week 53 (it starts on
 * Monday 28 December 2026).
 *
 * @param {Date} d local date
 * @returns {number} 1-53
 */
export function isoWeekNumber(d) {
	// Move to the Thursday of this week (ISO weeks are keyed on their Thursday).
	const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + 3);
	// Week 1 contains the year's first Thursday, i.e. 4 January.
	const firstThursday = new Date(thursday.getFullYear(), 0, 4);
	const firstThursdayMonday = new Date(
		firstThursday.getFullYear(),
		firstThursday.getMonth(),
		firstThursday.getDate() - ((firstThursday.getDay() + 6) % 7),
	);
	return 1 + Math.round((thursday - firstThursdayMonday) / (7 * 24 * 3600 * 1000));
}
