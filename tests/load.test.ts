import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';

const ENABLED = process.env.LOAD_TEST === '1';
const BASE_URL = (process.env.LOAD_TEST_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');
const COOKIE = process.env.LOAD_TEST_COOKIE || '';
const MAX_WARM_TTFB_MS = Number(process.env.LOAD_TEST_MAX_TTFB_MS || 100);

interface Sample {
	status: number;
	ttfb: number;
	total: number;
	bytes: number;
}

async function hit(path: string, auth = false): Promise<Sample> {
	const t0 = performance.now();
	const res = await fetch(`${BASE_URL}${path}`, {
		headers: auth && COOKIE ? { cookie: COOKIE } : {},
		redirect: 'manual'
	});
	const ttfb = performance.now() - t0;
	const buf = await res.arrayBuffer();
	const total = performance.now() - t0;
	return { status: res.status, ttfb, total, bytes: buf.byteLength };
}

async function warmAvgTtfb(path: string, auth = false, rounds = 3): Promise<Sample[]> {
	// One warm-up request to avoid dev-mode cold compilation
	await hit(path, auth);
	const samples: Sample[] = [];
	for (let i = 0; i < rounds; i++) {
		samples.push(await hit(path, auth));
	}
	return samples;
}

describe.skipIf(!ENABLED)('live load tests', () => {
	const publicRoutes = ['/', '/docs', '/api/health', '/api/rsvps/stats'];
	const authRoutes = [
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
		'/admin/team',
		'/settings',
		'/api/shop/balance',
		'/api/emojis?q=yay'
	];

	for (const route of publicRoutes) {
		it(`serves public ${route} under ${MAX_WARM_TTFB_MS}ms warm TTFB`, async () => {
			const samples = await warmAvgTtfb(route, false);
			const avgTtfb = samples.reduce((s, r) => s + r.ttfb, 0) / samples.length;
			for (const s of samples) {
				expect(s.status).toBe(200);
			}
			expect(avgTtfb).toBeLessThan(MAX_WARM_TTFB_MS);
		});
	}

	it('handles a burst of 20 concurrent requests to public endpoints', async () => {
		await Promise.all(publicRoutes.map((r) => hit(r, false)));
		const burst = await Promise.all(
			Array.from({ length: 20 }, (_, i) => hit(publicRoutes[i % publicRoutes.length], false))
		);
		for (const s of burst) {
			expect(s.status).toBe(200);
		}
		const sorted = burst.map((s) => s.ttfb).sort((a, b) => a - b);
		const p95 = sorted[Math.floor(sorted.length * 0.95)];
		expect(p95).toBeLessThan(MAX_WARM_TTFB_MS * 2);
	});

	describe.skipIf(!COOKIE)('authenticated & staff routes', () => {
		for (const route of authRoutes) {
			it(`serves ${route} under ${MAX_WARM_TTFB_MS}ms warm TTFB`, async () => {
				const samples = await warmAvgTtfb(route, true);
				const avgTtfb = samples.reduce((s, r) => s + r.ttfb, 0) / samples.length;
				for (const s of samples) {
					expect(s.status).toBe(200);
				}
				expect(avgTtfb).toBeLessThan(MAX_WARM_TTFB_MS);
			});
		}
	});
});
