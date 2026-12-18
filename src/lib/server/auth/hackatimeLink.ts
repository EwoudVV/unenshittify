import { Prisma } from '@prisma/client';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import {
	buildHackatimeAuthorizeUrl,
	exchangeHackatimeCode,
	fetchHackatimeProfile,
	HackatimeOAuthError,
	type HackatimeOAuthConfig
} from '../hackatime.ts';
import { getPrisma } from '../prisma.ts';
import { safeNext } from './next.ts';
import { invalidateUserSessionCache } from './session.ts';

/** both only live for the 10 minutes between starting a link and the callback */
export const HACKATIME_STATE_COOKIE = 'hackatime_state';
export const HACKATIME_NEXT_COOKIE = 'hackatime_next';

function flowCookie(secure: boolean) {
	return { path: '/auth', httpOnly: true, sameSite: 'lax' as const, secure, maxAge: 10 * 60 };
}

/** the callback hackatime sends people back to. it has to match one saved on the oauth app */
export function hackatimeCallbackUrl(origin: string): string {
	return `${origin}/auth/hackatime/callback`;
}

/** remembers a random state (and where to go after) in cookies, returns hackatime's authorize page */
export function startHackatimeLink(opts: {
	origin: string;
	next: string | null;
	cookies: Cookies;
	config: HackatimeOAuthConfig;
	secure: boolean;
}): string {
	const state = randomBytes(24).toString('base64url');
	opts.cookies.set(HACKATIME_STATE_COOKIE, state, flowCookie(opts.secure));
	opts.cookies.set(
		HACKATIME_NEXT_COOKIE,
		safeNext(opts.next, '/projects'),
		flowCookie(opts.secure)
	);
	return buildHackatimeAuthorizeUrl(opts.config, hackatimeCallbackUrl(opts.origin), state);
}

function sameState(expected: string | undefined, got: string | null): boolean {
	if (!expected || !got) return false;
	const a = Buffer.from(expected);
	const b = Buffer.from(got);
	return a.length === b.length && timingSafeEqual(a, b);
}

/** what the projects page says after a link attempt */
export type HackatimeLinkNotice = 'linked' | 'cancelled' | 'expired' | 'taken' | 'failed';

/** adds the notice to where they were going, keeping its own query and hash */
function withNotice(path: string, notice: HackatimeLinkNotice): string {
	const url = new URL(path, 'http://site.invalid');
	url.searchParams.set('hackatime', notice);
	return `${url.pathname}${url.search}${url.hash}`;
}

function isHackatimeTaken(err: unknown): boolean {
	if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return false;
	const target = (err.meta as { target?: unknown } | undefined)?.target;
	const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
	return fields.some((f) => f.includes('hackatime'));
}

/**
 * /auth/hackatime/callback: checks the state, reads who the hackatime account is, saves its id
 * on the user and returns where to send them. the access token is thrown away right after.
 */
export async function finishHackatimeLink(opts: {
	url: URL;
	cookies: Cookies;
	config: HackatimeOAuthConfig;
	secure: boolean;
	userId: number;
	fetchFn?: typeof fetch;
}): Promise<string> {
	const { url, cookies, config } = opts;
	const expected = cookies.get(HACKATIME_STATE_COOKIE);
	const next = safeNext(cookies.get(HACKATIME_NEXT_COOKIE), '/projects');
	cookies.delete(HACKATIME_STATE_COOKIE, flowCookie(opts.secure));
	cookies.delete(HACKATIME_NEXT_COOKIE, flowCookie(opts.secure));

	// they pressed deny on hackatime's page, or hackatime had a problem
	const hackatimeError = url.searchParams.get('error');
	if (hackatimeError) {
		return withNotice(next, hackatimeError === 'access_denied' ? 'cancelled' : 'failed');
	}

	// no state cookie (took over 10 minutes, or a link from somewhere else) or a different one
	const code = url.searchParams.get('code');
	if (!code || !sameState(expected, url.searchParams.get('state'))) {
		return withNotice(next, 'expired');
	}

	try {
		const accessToken = await exchangeHackatimeCode(
			config,
			code,
			hackatimeCallbackUrl(url.origin),
			opts.fetchFn
		);
		const profile = await fetchHackatimeProfile(config, accessToken, opts.fetchFn);
		await getPrisma().user.update({
			where: { id: opts.userId },
			data: { hackatimeId: profile.id }
		});
		// the cached session still has the old user, so the page wouldnt see the link yet
		invalidateUserSessionCache(opts.userId);
		return withNotice(next, 'linked');
	} catch (err) {
		if (isHackatimeTaken(err)) return withNotice(next, 'taken');
		console.error('hackatime link failed:', err instanceof HackatimeOAuthError ? err.message : err);
		return withNotice(next, 'failed');
	}
}
