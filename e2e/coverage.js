// E2E code coverage (Chromium V8), on only when COVERAGE is set: `npm run test:e2e:coverage`.
// The fixture in fixtures.js adds each test's coverage; the globalSetup teardown writes the reports.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { CoverageReport } from 'monocart-coverage-reports';

export const COVERAGE = !!process.env.COVERAGE;

const ORIGIN = 'http://localhost:4173/';
/** The file in build/ that the preview server serves at `url`. */
const buildPath = (url) => `build/${new URL(url).pathname.slice(1)}`;

/** @type {import('monocart-coverage-reports').CoverageReportOptions} */
const options = {
	name: 'Booqr E2E coverage',
	outputDir: './coverage',
	// Only the app's bundles that have a source map (Paraglide's message chunks have none).
	entryFilter: (entry) => entry.url.startsWith(ORIGIN) && existsSync(`${buildPath(entry.url)}.map`),
	// Read maps from build/ on disk rather than over HTTP, so the preview server's lifetime doesn't matter.
	sourceMapResolver: (url, fallback) =>
		url.startsWith(ORIGIN) ? readFile(buildPath(url), 'utf8').catch(() => undefined) : fallback(url),
	// Report on our own sources only; generated code and libraries are not ours to cover.
	sourceFilter: {
		'**/node_modules/**': false,
		'**/src/lib/api/**': false,
		'**/src/lib/paraglide/**': false,
		'**/*.svg': false,
		'src/**': true,
	},
	reports: [
		// Overview table in the terminal, a browsable HTML report, lcov for Codecov.
		'console-summary',
		'v8',
		'lcovonly',
		// Totals and per-file tables for the GitHub Actions job summary (coverage-setup.js).
		...(process.env.GITHUB_STEP_SUMMARY ? ['markdown-summary', 'markdown-details'] : []),
	],
};

export const coverageReport = () => new CoverageReport(options);
