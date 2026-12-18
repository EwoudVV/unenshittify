import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ dev: true }));

import { sanitizeNext } from '../src/lib/server/uiAuth.ts';

describe('/ui login: where it sends you after', () => {
	it('keeps real pages under /ui', () => {
		expect(sanitizeNext('/ui')).toBe('/ui');
		expect(sanitizeNext('/ui/buttons')).toBe('/ui/buttons');
		expect(sanitizeNext('/ui/buttons?tab=2#top')).toBe('/ui/buttons?tab=2#top');
	});

	it('never sends anyone to another site or outside /ui', () => {
		const attacks = [
			'/ui/..//evil.com',
			'/ui/../..//evil.com',
			'//evil.com',
			'/\\evil.com',
			'https://evil.com/ui',
			'javascript:alert(1)',
			'/uix',
			'/ui/../admin',
			'/ui%2F..%2F%2Fevil.com',
			'',
			null,
			undefined
		];
		for (const attack of attacks) {
			const out = sanitizeNext(attack);
			expect(out, String(attack)).toMatch(/^\/ui(\/|$|\?|#)/);
			expect(out.startsWith('//'), String(attack)).toBe(false);
			// a browser reading the redirect must stay on this site
			expect(new URL(out, 'https://unenshittify.example').host).toBe('unenshittify.example');
		}
	});
});

describe('visitor hash', () => {
	const saved = process.env.TELEMETRY_SECRET;
	afterEach(() => {
		process.env.TELEMETRY_SECRET = saved;
		vi.resetModules();
	});

	async function freshModule() {
		vi.resetModules();
		vi.doMock('#lib/server/auth/config.ts', () => ({ hasDatabase: () => false }));
		vi.doMock('#lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));
		return import('../src/lib/server/networkMetrics.ts');
	}

	it('is stable with the secret, different per visitor, and hides the ip', async () => {
		process.env.TELEMETRY_SECRET = 'x'.repeat(40);
		const { visitorHashFor } = await freshModule();
		const a = visitorHashFor('203.0.113.7', 'firefox');
		expect(visitorHashFor('203.0.113.7', 'firefox')).toBe(a);
		expect(visitorHashFor('203.0.113.8', 'firefox')).not.toBe(a);
		expect(a).not.toContain('203');
		expect(a).toHaveLength(22);

		// someone with the old public salt can't recreate it
		process.env.TELEMETRY_SECRET = 'y'.repeat(40);
		const other = await freshModule();
		expect(other.visitorHashFor('203.0.113.7', 'firefox')).not.toBe(a);
	});

	it('uses a random key when the secret is missing, and says so', async () => {
		delete process.env.TELEMETRY_SECRET;
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const one = (await freshModule()).visitorHashFor('203.0.113.7', 'firefox');
		const two = (await freshModule()).visitorHashFor('203.0.113.7', 'firefox');
		expect(one).not.toBe(two);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('TELEMETRY_SECRET'));
		warn.mockRestore();
	});
});
