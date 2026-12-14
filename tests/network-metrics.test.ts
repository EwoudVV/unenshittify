import { describe, expect, it } from 'vitest';
import { getNetworkStats, recordNetworkRequest } from '../src/lib/server/networkMetrics.ts';

describe('networkMetrics', () => {
	it('records requests and aggregates traffic sources, countries, and status codes', () => {
		recordNetworkRequest({
			path: '/projects/42',
			method: 'GET',
			status: 200,
			durationMs: 24,
			referer: 'https://github.com/hackclub/forge',
			siteOrigin: 'https://unenshittify.hackclub.com',
			headers: new Headers({
				'cf-ipcountry': 'IN',
				'user-agent': 'vitest-agent-1'
			}),
			clientIp: '203.0.113.10'
		});

		recordNetworkRequest({
			path: '/shop',
			method: 'POST',
			status: 404,
			durationMs: 12,
			referer: null,
			siteOrigin: 'https://unenshittify.hackclub.com',
			headers: new Headers({
				'user-agent': 'vitest-agent-2'
			}),
			clientIp: '127.0.0.1'
		});

		const stats = getNetworkStats('24h');
		expect(stats.series).toHaveLength(24);
		expect(stats.totals.requests).toBeGreaterThanOrEqual(2);
		expect(stats.totals.uniqueVisitors).toBeGreaterThanOrEqual(2);
		expect(stats.topSources.some((s) => s.source === 'github.com')).toBe(true);
		expect(stats.topSources.some((s) => s.source === 'direct')).toBe(true);
		expect(stats.countries.some((c) => c.code === 'IN' && c.name === 'India')).toBe(true);
		expect(stats.countries.some((c) => c.code === 'LOCAL')).toBe(true);
		expect(stats.statusGroups.s2xx).toBeGreaterThanOrEqual(1);
		expect(stats.statusGroups.s4xx).toBeGreaterThanOrEqual(1);
		expect(stats.topRoutes.some((r) => r.path === '/projects/:id')).toBe(true);
	});
});
