import type { Cookies } from '@sveltejs/kit';
import { Prisma } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const prisma = {
	user: { upsert: vi.fn() },
	session: {
		create: vi.fn(async () => ({})),
		findUnique: vi.fn(),
		update: vi.fn(async () => ({})),
		deleteMany: vi.fn(async () => ({ count: 1 }))
	}
};

vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => prisma }));
vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));

import { finishLogin, startLogin, STATE_COOKIE, NEXT_COOKIE } from '../src/lib/server/auth/flow.ts';
import {
	buildAuthorizeUrl,
	exchangeCode,
	fetchUserInfo,
	HCA_SCOPES,
	isYswsEligible,
	splitName,
	type HcaConfig
} from '../src/lib/server/auth/hca.ts';
import { safeNext } from '../src/lib/server/auth/next.ts';
import {
	hashSessionToken,
	newSessionToken,
	SESSION_COOKIE,
	validateSession
} from '../src/lib/server/auth/session.ts';
import { upsertUserFromHca } from '../src/lib/server/auth/users.ts';

const config: HcaConfig = {
	baseUrl: 'https://auth.example',
	clientId: 'client-123',
	clientSecret: 'secret-456'
};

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

const goodUser = {
	sub: 'ident!abc123',
	email: 'kid@example.com',
	name: 'Sam Rivera',
	given_name: 'Sam',
	family_name: 'Rivera',
	slack_id: 'U0123',
	verification_status: 'verified',
	ysws_eligible: true
};

/** a pretend hack club auth: the token and userinfo endpoints */
function fakeHca(opts: { tokenStatus?: number; userInfo?: unknown } = {}) {
	return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
		const url = String(input);
		if (url.endsWith('/oauth/token')) {
			const body = new URLSearchParams(String(init?.body));
			expect(body.get('client_secret')).toBe('secret-456');
			expect(body.get('grant_type')).toBe('authorization_code');
			return new Response(JSON.stringify({ access_token: 'at-1' }), {
				status: opts.tokenStatus ?? 200
			});
		}
		if (url.endsWith('/oauth/userinfo')) {
			expect(new Headers(init?.headers).get('authorization')).toBe('Bearer at-1');
			return new Response(JSON.stringify(opts.userInfo ?? goodUser));
		}
		return new Response('not found', { status: 404 });
	}) as unknown as typeof fetch;
}

afterEach(() => {
	vi.clearAllMocks();
	vi.restoreAllMocks();
});

describe('safeNext', () => {
	it('keeps paths on this site', () => {
		expect(safeNext('/projects?tab=ships#top')).toBe('/projects?tab=ships#top');
		expect(safeNext('/account')).toBe('/account');
	});

	it('refuses other sites, odd urls and the login itself', () => {
		for (const bad of [
			'https://evil.example',
			'//evil.example',
			'/\\evil.example',
			'javascript:alert(1)',
			'projects',
			'',
			null,
			'/auth/login',
			'/auth/callback?code=x'
		]) {
			expect(safeNext(bad)).toBe('/account');
		}
	});
});

describe('hack club auth helpers', () => {
	it('builds the authorize url with the scopes and state', () => {
		const url = new URL(buildAuthorizeUrl(config, 'https://site.example/auth/callback', 'st8'));
		expect(url.origin + url.pathname).toBe('https://auth.example/oauth/authorize');
		expect(url.searchParams.get('response_type')).toBe('code');
		expect(url.searchParams.get('client_id')).toBe('client-123');
		expect(url.searchParams.get('redirect_uri')).toBe('https://site.example/auth/callback');
		expect(url.searchParams.get('scope')).toBe(HCA_SCOPES);
		expect(url.searchParams.get('state')).toBe('st8');
		// the secret never goes in a url
		expect(url.toString()).not.toContain('secret-456');
	});

	it('only counts verified + ysws eligible as able to ship', () => {
		expect(isYswsEligible({ verification_status: 'verified', ysws_eligible: true })).toBe(true);
		expect(isYswsEligible({ verification_status: 'verified', ysws_eligible: false })).toBe(false);
		expect(isYswsEligible({ verification_status: 'pending', ysws_eligible: true })).toBe(false);
		expect(isYswsEligible({ verification_status: 'needs_submission', ysws_eligible: null })).toBe(
			false
		);
		expect(isYswsEligible({ verification_status: 'ineligible', ysws_eligible: false })).toBe(false);
		expect(isYswsEligible({})).toBe(false);
	});

	it('splits names, falling back to the full name', () => {
		expect(splitName({ given_name: 'Sam', family_name: 'Rivera' })).toEqual({
			first: 'Sam',
			last: 'Rivera'
		});
		expect(splitName({ name: 'Ada King Lovelace' })).toEqual({
			first: 'Ada',
			last: 'King Lovelace'
		});
		expect(splitName({})).toEqual({ first: '', last: '' });
	});

	it('exchanges the code and reads the profile', async () => {
		const fetchFn = fakeHca();
		const token = await exchangeCode(
			config,
			'code-1',
			'https://site.example/auth/callback',
			fetchFn
		);
		expect(token).toBe('at-1');
		const info = await fetchUserInfo(config, token, fetchFn);
		expect(info).toMatchObject({ sub: 'ident!abc123', slack_id: 'U0123' });
	});

	it('fails cleanly on a bad token response or a profile without sub', async () => {
		await expect(
			exchangeCode(config, 'code-1', 'https://x/auth/callback', fakeHca({ tokenStatus: 401 }))
		).rejects.toThrow('token exchange failed with 401');
		await expect(
			fetchUserInfo(config, 'at-1', fakeHca({ userInfo: { email: 'a@b.c' } }))
		).rejects.toThrow('userinfo had no sub or email');
	});
});

describe('login flow', () => {
	it('starts with a random state and remembers where to go', () => {
		const { cookies, set } = fakeCookies();
		const location = startLogin({
			origin: 'https://site.example',
			next: '/projects',
			cookies,
			config,
			secure: true
		});
		const state = new URL(location).searchParams.get('state');
		expect(state).toMatch(/^[A-Za-z0-9_-]{32}$/);
		expect(set.get(STATE_COOKIE)?.value).toBe(state);
		expect(set.get(STATE_COOKIE)?.opts).toMatchObject({
			httpOnly: true,
			sameSite: 'lax',
			path: '/auth'
		});
		expect(set.get(NEXT_COOKIE)?.value).toBe('/projects');
	});

	it('logs someone in: saves the user, makes a session, sets the cookie', async () => {
		prisma.user.upsert.mockResolvedValue({ id: 7 });
		const { cookies, set } = fakeCookies({ [STATE_COOKIE]: 'st8', [NEXT_COOKIE]: '/projects' });
		const url = new URL('https://site.example/auth/callback?code=code-1&state=st8');

		const next = await finishLogin({ url, cookies, config, secure: true, fetchFn: fakeHca() });

		expect(next).toBe('/projects');
		expect(prisma.user.upsert).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { hcaId: 'ident!abc123' },
				create: expect.objectContaining({
					hcaId: 'ident!abc123',
					firstName: 'Sam',
					lastName: 'Rivera',
					slackId: 'U0123',
					yswsEligible: true
				})
			})
		);
		const session = set.get(SESSION_COOKIE);
		expect(session?.opts).toMatchObject({
			httpOnly: true,
			sameSite: 'lax',
			secure: true,
			path: '/'
		});
		// the database gets the hash, never the token from the cookie
		const created = prisma.session.create.mock.calls[0][0] as {
			data: { id: string; userId: number };
		};
		expect(created.data.userId).toBe(7);
		expect(created.data.id).toBe(hashSessionToken(session!.value));
		expect(created.data.id).not.toBe(session!.value);
	});

	it('refuses a wrong or missing state', async () => {
		for (const jar of [{ [STATE_COOKIE]: 'other' }, {}]) {
			const { cookies, set } = fakeCookies(jar);
			const url = new URL('https://site.example/auth/callback?code=code-1&state=st8');
			const fetchFn = fakeHca();
			expect(await finishLogin({ url, cookies, config, secure: true, fetchFn })).toBe(
				'/account?error=expired'
			);
			expect(fetchFn).not.toHaveBeenCalled();
			expect(set.has(SESSION_COOKIE)).toBe(false);
		}
	});

	it('sends a cancelled login and a hca failure back to /account', async () => {
		const denied = fakeCookies({ [STATE_COOKIE]: 'st8' });
		expect(
			await finishLogin({
				url: new URL('https://site.example/auth/callback?error=access_denied&state=st8'),
				cookies: denied.cookies,
				config,
				secure: true
			})
		).toBe('/account?error=cancelled');

		vi.spyOn(console, 'error').mockImplementation(() => {});
		const broken = fakeCookies({ [STATE_COOKIE]: 'st8' });
		expect(
			await finishLogin({
				url: new URL('https://site.example/auth/callback?code=code-1&state=st8'),
				cookies: broken.cookies,
				config,
				secure: true,
				fetchFn: fakeHca({ tokenStatus: 500 })
			})
		).toBe('/account?error=failed');
		expect(broken.set.has(SESSION_COOKIE)).toBe(false);
	});
});

describe('sessions', () => {
	it('makes 32-byte tokens that hash the same way every time', () => {
		const token = newSessionToken();
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(hashSessionToken(token)).toBe(hashSessionToken(token));
		expect(hashSessionToken(token)).toMatch(/^[0-9a-f]{64}$/);
	});

	it('ignores junk cookies without asking the database', async () => {
		expect(await validateSession('not a token')).toBeNull();
		expect(prisma.session.findUnique).not.toHaveBeenCalled();
	});

	it('drops expired sessions and renews old ones', async () => {
		const token = newSessionToken();
		const user = { id: 7 };
		prisma.session.findUnique.mockResolvedValueOnce({
			id: hashSessionToken(token),
			expiresAt: new Date(Date.now() - 1000),
			user
		});
		expect(await validateSession(token)).toBeNull();
		expect(prisma.session.deleteMany).toHaveBeenCalled();

		prisma.session.findUnique.mockResolvedValueOnce({
			id: hashSessionToken(token),
			expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
			user
		});
		const renewed = await validateSession(token);
		expect(renewed?.renewed).toBe(true);
		expect(renewed!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000);

		prisma.session.findUnique.mockResolvedValueOnce({
			id: hashSessionToken(token),
			expiresAt: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
			user
		});
		expect((await validateSession(token))?.renewed).toBe(false);
	});
});

describe('users', () => {
	it('logs someone in without their slack id when another user already has it', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		prisma.user.upsert
			.mockRejectedValueOnce(
				new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
					code: 'P2002',
					clientVersion: 'test',
					meta: { target: ['slack_id'] }
				})
			)
			.mockResolvedValueOnce({ id: 9 });

		const user = await upsertUserFromHca(goodUser);
		expect(user).toEqual({ id: 9 });
		const retry = prisma.user.upsert.mock.calls[1][0] as { create: { slackId: unknown } };
		expect(retry.create.slackId).toBeNull();
	});
});
