import { describe, expect, it } from 'vitest';
import { guideUrl } from './guideUrl.js';

const C = 'https://www.booqr.dk/guide/';
const E = 'https://www.booqr.dk/guide/employee/';
const A = 'https://www.booqr.dk/guide/admin/';
const at = (path, search = '') => new URL(`https://tenant.booqr.dk${path}${search}`);

describe('guideUrl', () => {
	it.each([
		['/', {}, `${C}#home`],
		['/book/done', {}, `${C}#book-done`],
		['/book/7/conflict', {}, `${C}#book-service-conflict`],
		['/book/7/confirm', { isLoggedIn: true }, `${C}#book-service-confirm`],
		['/book/7/confirm', {}, `${C}#book-service-confirm-auth-gate`],
		['/book/7', {}, `${C}#book-service-times`],
		['/login', {}, `${C}#login`],
		['/change-password', {}, `${C}#change-password`],
		['/change-password', { search: '?action=reset' }, `${C}#change-password-change`],
		['/profile', {}, `${C}#profile`],
		['/admin/plan', {}, `${E}#admin-plan`],
		['/admin/plan/662', {}, `${E}#admin-plan`],
		['/admin/contacts', {}, `${E}#admin-contacts`],
		['/admin/contacts/new', {}, `${E}#admin-contacts-new`],
		['/admin/contacts/42', {}, `${E}#admin-contacts-edit`],
		['/admin/contacts/42/bookings', {}, `${E}#admin-contact-bookings`],
		['/admin/services', {}, `${A}#admin-services`],
		['/admin/services/new', {}, `${A}#admin-services-new`],
		['/admin/services/3', {}, `${A}#admin-services-edit`],
		['/admin/locations', {}, `${A}#admin-locations`],
		['/admin/locations/new', {}, `${A}#admin-locations-new`],
		['/admin/locations/3', {}, `${A}#admin-locations-edit`],
		['/admin/advanced', {}, `${A}#admin-advanced`],
		['/admin/overview', {}, `${A}#admin-overview`],
		['/unknown/page', {}, C],
		['/admin', {}, C],
	])('%s -> %s', (path, { search, ...options }, expected) => {
		expect(guideUrl(at(path, search), options)).toBe(expected);
	});

	it('uses the anchor override on the booking wizard', () => {
		expect(guideUrl(at('/book/7'), { anchor: 'book-service-location' })).toBe(`${C}#book-service-location`);
	});

	it('ignores the anchor outside the booking wizard', () => {
		expect(guideUrl(at('/login'), { anchor: 'book-service-location' })).toBe(`${C}#login`);
	});
});
