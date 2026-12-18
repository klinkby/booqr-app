import adapter from '@sveltejs/adapter-static';
import { connect } from 'node:http2';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { defineConfig, loadEnv } from 'vite';

const LOCAL_API_TARGET = 'http://localhost:8080';
const USE_LOCAL_API = !!process.env.API_LOCAL;

const H1_HEADERS = new Set(['host', 'connection', 'transfer-encoding', 'keep-alive', 'upgrade']);

/**
 * The API resolves the tenant from the host, so the dev proxy targets a tenant subdomain
 * (www is reserved). Set DEV_TENANT in the gitignored .env, e.g. DEV_TENANT=my-tenant.
 */
function apiTarget(mode) {
	const { DEV_TENANT: tenant } = loadEnv(mode, process.cwd(), 'DEV_');
	if (!/^[a-z0-9-]+$/.test(tenant ?? '')) {
		throw new Error('Set DEV_TENANT to a booqr.dk subdomain in .env to proxy /api in dev.');
	}
	return `https://${tenant}.booqr.dk`;
}

/** Proxies an incoming HTTP/1.1 request to the upstream over HTTP/2. */
const proxyToH2 = (target) => (req, res) => {
	const client = connect(target);
	const headers = { ':path': req.originalUrl, ':method': req.method };
	for (const [k, v] of Object.entries(req.headers)) {
		if (!H1_HEADERS.has(k)) headers[k] = v;
	}
	const h2req = client.request(headers);
	req.pipe(h2req);
	h2req.on('response', (h2headers) => {
		const outHeaders = {};
		for (const [k, v] of Object.entries(h2headers)) {
			if (!k.startsWith(':')) outHeaders[k] = v;
		}
		res.writeHead(h2headers[':status'], outHeaders);
	});
	h2req.pipe(res);
	h2req.on('end', () => client.close());
	h2req.on('error', (err) => {
		if (!res.headersSent) res.writeHead(502);
		res.end(err.message);
		client.close();
	});
};

export default defineConfig(({ mode }) => ({
	build: {
		target: 'es2022',
		minify: 'oxc',
		// E2E coverage maps V8 byte ranges back to sources (e2e/coverage.js).
		sourcemap: !!process.env.COVERAGE,
	},
	oxc: {
		target: 'es2022',
	},
	server: USE_LOCAL_API ? { proxy: { '/api': { target: LOCAL_API_TARGET, changeOrigin: true } } } : undefined,
	plugins: [
		USE_LOCAL_API
			? null
			: {
					name: 'h2-proxy',
					configureServer(server) {
						server.middlewares.use('/api', proxyToH2(apiTarget(mode)));
					},
				},
		{
			// The library's Svelte entry imports its CSS unlayered, which beats Tailwind utilities.
			// Swap it for our copy in layer(components). docs/design.md › Calendar
			name: 'layered-event-calendar-css',
			enforce: 'pre',
			resolveId(source, importer) {
				if (source === './styles/index.css' && importer?.includes('/@event-calendar/core/src/')) {
					return fileURLToPath(new URL('./src/lib/components/calendar.css', import.meta.url));
				}
			},
		},
		tailwindcss(),
		sveltekit({
			adapter: adapter({ fallback: 'index.html' }),
			csp: {
				directives: {
					'default-src': ['self'],
					'frame-src': ['none'],
					'img-src': ['self', 'data:'],
					'object-src': ['none'],
					'script-src': ['self'],
					'style-src': ['self'],
					// SvelteKit's own #svelte-announcer carries a static style attribute that it does not hash itself.
					// Re-derive on @sveltejs/kit upgrades: e2e/csp.test.js fails with the new hash in the message.
					'style-src-attr': ['unsafe-hashes', 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo='],
				},
			},
		}),
		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			strategy: ['localStorage', 'preferredLanguage', 'baseLocale'],
		}),
	],
}));
