import { performance } from 'node:perf_hooks';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');
const COOKIE = process.env.COOKIE || '';
const ROUNDS = Math.max(1, Number(process.env.ROUNDS || 3));
const MAX_TTFB_MS = Number(process.env.MAX_TTFB_MS || 100);

const PUBLIC_ROUTES = ['/', '/docs', '/api/health', '/api/rsvps/stats'];
const AUTH_ROUTES = [
	'/home',
	'/projects',
	'/projects/new',
	'/shop',
	'/shop/orders',
	'/shop/requests',
	'/review',
	'/fulfillment',
	'/fulfillment/items',
	'/support',
	'/support/tickets',
	'/admin',
	'/admin/log',
	'/admin/logs',
	'/admin/search?q=Loadtest',
	'/admin/team',
	'/settings',
	'/settings/services',
	'/api/shop/balance',
	'/api/emojis?q=yay'
];

const routes = [
	...PUBLIC_ROUTES.map((path) => ({ path, auth: false })),
	...(COOKIE ? AUTH_ROUTES.map((path) => ({ path, auth: true })) : [])
];

async function hit(path, auth) {
	const t0 = performance.now();
	const res = await fetch(`${BASE}${path}`, {
		headers: auth && COOKIE ? { cookie: COOKIE } : {},
		redirect: 'manual'
	});
	const ttfb = performance.now() - t0;
	const buf = await res.arrayBuffer();
	const total = performance.now() - t0;
	return { status: res.status, ttfb, total, bytes: buf.byteLength };
}

console.log(`Load test -> ${BASE} (rounds=${ROUNDS}, maxTTFB=${MAX_TTFB_MS}ms, auth=${Boolean(COOKIE)})`);
console.log(
	'PATH'.padEnd(28),
	'CODE',
	'AVG_TTFB'.padStart(9),
	'MAX_TTFB'.padStart(9),
	'AVG_TOT'.padStart(9),
	'SIZE_KB'.padStart(8)
);
console.log('-'.repeat(72));

let failed = 0;
for (const r of routes) {
	// Warm up once
	await hit(r.path, r.auth);
	const samples = [];
	for (let i = 0; i < ROUNDS; i++) samples.push(await hit(r.path, r.auth));

	const avgTtfb = samples.reduce((s, x) => s + x.ttfb, 0) / samples.length;
	const maxTtfb = Math.max(...samples.map((x) => x.ttfb));
	const avgTotal = samples.reduce((s, x) => s + x.total, 0) / samples.length;
	const kb = samples[0].bytes / 1024;
	const status = samples[samples.length - 1].status;

	const badStatus = status >= 400;
	const tooSlow = avgTtfb >= MAX_TTFB_MS;
	if (badStatus || tooSlow) failed++;

	console.log(
		r.path.padEnd(28),
		String(status).padStart(4),
		avgTtfb.toFixed(1).padStart(9),
		maxTtfb.toFixed(1).padStart(9),
		avgTotal.toFixed(1).padStart(9),
		kb.toFixed(1).padStart(8),
		badStatus ? 'FAIL(status)' : tooSlow ? 'FAIL(slow)' : ''
	);
}

console.log('-'.repeat(72));
if (failed > 0) {
	console.error(`FAILED: ${failed} route(s) exceeded threshold or returned >= 400`);
	process.exit(1);
}
console.log(`PASSED: all ${routes.length} routes returned <400 and avg TTFB < ${MAX_TTFB_MS}ms`);
