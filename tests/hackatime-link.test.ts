import type { Cookies } from '@sveltejs/kit';
import { Prisma } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const prisma = { user: { update: vi.fn() } };

vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => prisma }));

import {
	finishHackatimeLink,
	HACKATIME_NEXT_COOKIE,
	HACKATIME_STATE_COOKIE,
	hackatimeCallbackUrl,
	startHackatimeLink
} from '../src/lib/server/auth/hackatimeLink.ts';
import type { HackatimeOAuthConfig } from '../src/lib/server/hackatime.ts';

const config: HackatimeOAuthConfig = {
	baseUrl: 'https://hackatime.example',
	clientId: 'client-1',
	clientSecret: 'shh'
};
const redirectUri = 'https://site.example/auth/hackatime/callback';

/** just enough of sveltekit's cookies to see what the flow sets and deletes */
function fakeCookies(initial: Record<string, string> = {}) {
	const jar = new Map(Object.entries(initial));
	const set = new Map<string, { value: string; opts: Record<string, unknown> }>();
	const cookies = {
		get: (name: string) => jar.get(name),
		getAll: () => [...jar].map(([name, value]) => ({ name, value })),
		set: (name: string, value: string, opts: Record<string, unknown>) => {
			jar.set(name, value);
			set.set(name, { value, opts });
		},
		delete: (name: string) => {
			jar.delete(name);
		},
		serialize: () => ''
	};
	return { cookies: cookies as unknown as Cookies, jar, set };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** a pretend hackatime oauth: the token and profile endpoints */
function fakeHackatime(opts: { tokenStatus?: number; profile?: unknown } = {}) {
	return vi.fn(async (input: string | URL | Request) => {
		const url = String(input);
		if (url.endsWith('/oauth/token')) {
			return json({ access_token: 'ht-1' }, opts.tokenStatus ?? 200);
		}
		if (url.endsWith('/api/v1/authenticated/me')) {
			return json(opts.profile ?? { id: 123, slack_id: 'U0123' });
		}
		return new Response('not found', { status: 404 });
	}) as unknown as typeof fetch;
}

afterEach(() => {
	vi.clearAllMocks();
	vi.restoreAllMocks();
});

describe('hackatime link flow', () => {
	it('starts with a random state and remembers where to go', () => {
		const { cookies, set } = fakeCookies();
		const location = startHackatimeLink({
			origin: 'https://site.example',
			next: '/projects',
			cookies,
			config,
			secure: true
		});

		const url = new URL(location);
		const state = url.searchParams.get('state');
		expect(state).toMatch(/^[A-Za-z0-9_-]{32}$/);
		expect(url.searchParams.get('redirect_uri')).toBe(redirectUri);
		expect(set.get(HACKATIME_STATE_COOKIE)?.value).toBe(state);
		expect(set.get(HACKATIME_STATE_COOKIE)?.opts).toMatchObject({
			httpOnly: true,
			sameSite: 'lax',
			path: '/auth'
		});
		expect(set.get(HACKATIME_NEXT_COOKIE)?.value).toBe('/projects');
	});

	it('only keeps next paths on this site', () => {
		const { cookies, set } = fakeCookies();
		startHackatimeLink({
			origin: 'https://site.example',
			next: 'https://evil.example',
			cookies,
			config,
			secure: true
		});
		expect(set.get(HACKATIME_NEXT_COOKIE)?.value).toBe('/projects');
	});

	it('saves the hackatime id and goes back to the page', async () => {
		prisma.user.update.mockResolvedValue({ id: 7 });
		const { cookies } = fakeCookies({
			[HACKATIME_STATE_COOKIE]: 'st8',
			[HACKATIME_NEXT_COOKIE]: '/projects'
		});
		const next = await finishHackatimeLink({
			url: new URL('https://site.example/auth/hackatime/callback?code=code-1&state=st8'),
			cookies,
			config,
			secure: true,
			userId: 7,
			fetchFn: fakeHackatime()
		});

		expect(next).toBe('/projects?hackatime=linked');
		expect(prisma.user.update).toHaveBeenCalledWith({
			where: { id: 7 },
			data: { hackatimeId: '123' }
		});
	});

	it('refuses a wrong or missing state without asking hackatime', async () => {
		for (const jar of [{ [HACKATIME_STATE_COOKIE]: 'other' }, {}]) {
			const { cookies } = fakeCookies(jar);
			const fetchFn = fakeHackatime();
			const next = await finishHackatimeLink({
				url: new URL('https://site.example/auth/hackatime/callback?code=code-1&state=st8'),
				cookies,
				config,
				secure: true,
				userId: 7,
				fetchFn
			});
			expect(next).toBe('/projects?hackatime=expired');
			expect(fetchFn).not.toHaveBeenCalled();
		}
	});

	it('says when the hackatime account is already on another user', async () => {
		prisma.user.update.mockRejectedValueOnce(
			new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
				code: 'P2002',
				clientVersion: 'test',
				meta: { target: ['hackatime_id'] }
			})
		);
		const { cookies } = fakeCookies({ [HACKATIME_STATE_COOKIE]: 'st8' });
		const next = await finishHackatimeLink({
			url: new URL('https://site.example/auth/hackatime/callback?code=code-1&state=st8'),
			cookies,
			config,
			secure: true,
			userId: 7,
			fetchFn: fakeHackatime()
		});
		expect(next).toBe('/projects?hackatime=taken');
	});

	it('sends a cancelled or failed link back with a notice', async () => {
		const denied = fakeCookies({ [HACKATIME_STATE_COOKIE]: 'st8' });
		expect(
			await finishHackatimeLink({
				url: new URL('https://site.example/auth/hackatime/callback?error=access_denied&state=st8'),
				cookies: denied.cookies,
				config,
				secure: true,
				userId: 7
			})
		).toBe('/projects?hackatime=cancelled');

		vi.spyOn(console, 'error').mockImplementation(() => {});
		const broken = fakeCookies({ [HACKATIME_STATE_COOKIE]: 'st8' });
		expect(
			await finishHackatimeLink({
				url: new URL('https://site.example/auth/hackatime/callback?code=code-1&state=st8'),
				cookies: broken.cookies,
				config,
				secure: true,
				userId: 7,
				fetchFn: fakeHackatime({ tokenStatus: 500 })
			})
		).toBe('/projects?hackatime=failed');
	});
});
