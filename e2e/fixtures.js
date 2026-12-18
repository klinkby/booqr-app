// Spec files import `test` and `expect` from here, not from '@playwright/test', so the
// coverage fixture below runs for every test.
import { test as base, expect } from '@playwright/test';
import { COVERAGE, coverageReport } from './coverage.js';

export const test = base.extend({
	coverage: [
		async ({ page }, use) => {
			if (!COVERAGE) return use();
			await page.coverage.startJSCoverage({ resetOnNavigation: false });
			await use();
			await coverageReport().add(await page.coverage.stopJSCoverage());
		},
		{ auto: true },
	],
});

export { expect };
