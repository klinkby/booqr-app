import { MARKETING_URL } from './tenant.svelte.js';

// User guide on the marketing site (booqr-www content/guide/): one page per role, one section per screen (id = slug).
const CUSTOMER = `${MARKETING_URL}/guide/`;
const EMPLOYEE = `${MARKETING_URL}/guide/employee/`;
const ADMIN = `${MARKETING_URL}/guide/admin/`;

// Literal path segments; anything else in a route is an id and is keyed as ':id'.
const LITERALS = new Set([
	'admin',
	'advanced',
	'book',
	'done',
	'conflict',
	'confirm',
	'bookings',
	'contacts',
	'services',
	'locations',
	'log',
	'plan',
	'login',
	'profile',
	'change-password',
	'new',
]);

// Route pattern -> [guide page, section slug]. Keep in sync with the routes under src/routes/.
const ROUTES = {
	'': [CUSTOMER, 'home'],
	'book/done': [CUSTOMER, 'book-done'],
	'book/:id': [CUSTOMER, 'book-service-times'],
	'book/:id/conflict': [CUSTOMER, 'book-service-conflict'],
	'book/:id/confirm': [CUSTOMER, 'book-service-confirm'],
	login: [CUSTOMER, 'login'],
	'change-password': [CUSTOMER, 'change-password'],
	profile: [CUSTOMER, 'profile'],
	'admin/plan': [EMPLOYEE, 'admin-plan'],
	'admin/plan/:id': [EMPLOYEE, 'admin-plan'],
	'admin/contacts': [EMPLOYEE, 'admin-contacts'],
	'admin/contacts/new': [EMPLOYEE, 'admin-contacts-new'],
	'admin/contacts/:id': [EMPLOYEE, 'admin-contacts-edit'],
	'admin/contacts/:id/bookings': [EMPLOYEE, 'admin-contact-bookings'],
	'admin/services': [ADMIN, 'admin-services'],
	'admin/services/new': [ADMIN, 'admin-services-new'],
	'admin/services/:id': [ADMIN, 'admin-services-edit'],
	'admin/locations': [ADMIN, 'admin-locations'],
	'admin/locations/new': [ADMIN, 'admin-locations-new'],
	'admin/locations/:id': [ADMIN, 'admin-locations-edit'],
	'admin/log': [ADMIN, 'admin-log'],
	'admin/advanced': [ADMIN, 'admin-advanced'],
};

/**
 * Full URL of the user-guide section matching an app route.
 * `anchor` overrides the section slug on the booking wizard (`book/<id>`), where in-page steps set it.
 */
export function guideUrl(url, { isLoggedIn = false, anchor = null } = {}) {
	const segments = url.pathname.split('/').filter(Boolean);
	const key = segments.map((s) => (LITERALS.has(s) ? s : ':id')).join('/');
	const route = ROUTES[key];
	if (!route) return CUSTOMER;

	const [page, slug] = route;
	if (key === 'book/:id') return `${page}#${anchor ?? slug}`;
	if (key === 'book/:id/confirm' && !isLoggedIn) return `${page}#${slug}-auth-gate`;
	if (key === 'change-password' && url.searchParams.has('action')) return `${page}#${slug}-change`;
	return `${page}#${slug}`;
}
