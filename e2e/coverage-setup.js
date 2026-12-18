import { appendFile, readFile } from 'node:fs/promises';
import { COVERAGE, coverageReport } from './coverage.js';

/** globalSetup: drop coverage cached by an earlier run. */
export default async function setup() {
	if (!COVERAGE) return;
	coverageReport().cleanCache();
	// Returned function runs as teardown, after every worker has added its coverage.
	return async () => {
		await coverageReport().generate();
		if (process.env.GITHUB_STEP_SUMMARY) {
			// Totals up front, the long per-file table collapsed (GitHub needs the blank line after <summary>).
			const [totals, perFile] = await Promise.all(
				['summary', 'details'].map((k) => readFile(`coverage/coverage-${k}.md`, 'utf8')),
			);
			const perFileTable = perFile.replace(/^##.*\n/, '');
			await appendFile(
				process.env.GITHUB_STEP_SUMMARY,
				`${totals}\n\n<details><summary>Per file</summary>\n\n${perFileTable}\n</details>\n`,
			);
		}
	};
}
