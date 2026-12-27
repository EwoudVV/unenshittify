import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { grantPasskeyRegProof } from '#lib/server/passkeys.ts';
import { buildAuthorizeUrl, exchangeCode, fetchUserInfo, HcaError, type HcaConfig } from './hca.ts';
import { safeNext } from './next.ts';
import { claimApprovedPitches } from '../pitches/store.ts';
import { createSession, setSessionCookie, type SessionUser } from './session.ts';
import { upsertUserFromHca } from './users.ts';

/** both only live for the 10 minutes between /auth/login and /auth/callback */
export const STATE_COOKIE = 'hca_state';
export const NEXT_COOKIE = 'hca_next';
export const PASSKEY_REAUTH_COOKIE = 'hca_passkey_reauth';

function flowCookie(secure: boolean) {
	return { path: '/auth', httpOnly: true, sameSite: 'lax' as const, secure, maxAge: 10 * 60 };
}

/** the callback hca sends people back to. it has to match one saved on the hca app */
export function callbackUrl(origin: string): string {
	return `${origin}/auth/callback`;
}

/** remembers a random state (and where to go after) in cookies, returns hca's login page */
export function startLogin(opts: {
	origin: string;
	next: string | null;
	cookies: Cookies;
	config: HcaConfig;
	secure: boolean;
}): string {
	const state = randomBytes(24).toString('base64url');
	opts.cookies.delete(PASSKEY_REAUTH_COOKIE, flowCookie(opts.secure));
	opts.cookies.set(STATE_COOKIE, state, flowCookie(opts.secure));
	opts.cookies.set(NEXT_COOKIE, safeNext(opts.next), flowCookie(opts.secure));
	return buildAuthorizeUrl(opts.config, callbackUrl(opts.origin), state);
}

/** starts an HCA re-auth specifically for adding a passkey without altering the user's session */
export function startPasskeyReauth(opts: {
	origin: string;
	userId: number;
	cookies: Cookies;
	config: HcaConfig;
	secure: boolean;
}): string {
	const state = randomBytes(24).toString('base64url');
	opts.cookies.set(STATE_COOKIE, state, flowCookie(opts.secure));
	opts.cookies.set(PASSKEY_REAUTH_COOKIE, String(opts.userId), flowCookie(opts.secure));
	opts.cookies.set(NEXT_COOKIE, '/settings/security', flowCookie(opts.secure));
	return buildAuthorizeUrl(opts.config, callbackUrl(opts.origin), state);
}

function sameState(expected: string | undefined, got: string | null): boolean {
	if (!expected || !got) return false;
	const a = Buffer.from(expected);
	const b = Buffer.from(got);
	return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * /auth/callback: checks the state, trades the code for their hca profile, saves the user,
 * logs them in, and returns where to send them. any problem goes to /account with an error.
 * If PASSKEY_REAUTH_COOKIE is set, grants passkey registration proof without touching the session.
 */
export async function finishLogin(opts: {
	url: URL;
	cookies: Cookies;
	config: HcaConfig;
	secure: boolean;
	currentUser?: SessionUser | null;
	fetchFn?: typeof fetch;
}): Promise<string> {
	const { url, cookies, config, secure, currentUser } = opts;
	const expected = cookies.get(STATE_COOKIE);
	const next = safeNext(cookies.get(NEXT_COOKIE));
	const reauthUserId = cookies.get(PASSKEY_REAUTH_COOKIE);
	cookies.delete(STATE_COOKIE, flowCookie(secure));
	cookies.delete(NEXT_COOKIE, flowCookie(secure));
	cookies.delete(PASSKEY_REAUTH_COOKIE, flowCookie(secure));

	const isPasskeyReauth = Boolean(reauthUserId);

	// they pressed deny on hca's page, or hca had a problem
	const hcaError = url.searchParams.get('error');
	if (hcaError) {
		if (isPasskeyReauth) {
			return `/settings/security?passkey_reauth=${hcaError === 'access_denied' ? 'cancelled' : 'failed'}`;
		}
		return `/account?error=${hcaError === 'access_denied' ? 'cancelled' : 'failed'}`;
	}

	// no state cookie (took over 10 minutes, or a link from somewhere else) or a different one
	const code = url.searchParams.get('code');
	if (!code || !sameState(expected, url.searchParams.get('state'))) {
		return isPasskeyReauth ? '/settings/security?passkey_reauth=expired' : '/account?error=expired';
	}

	try {
		const accessToken = await exchangeCode(config, code, callbackUrl(url.origin), opts.fetchFn);
		const info = await fetchUserInfo(config, accessToken, opts.fetchFn);

		if (isPasskeyReauth) {
			if (!currentUser || String(currentUser.id) !== reauthUserId) {
				return '/settings/security?passkey_reauth=failed';
			}
			const matched = await upsertUserFromHca(info, { fetchFn: opts.fetchFn });
			if (matched.id !== currentUser.id) {
				return '/settings/security?passkey_reauth=mismatch';
			}
			grantPasskeyRegProof(currentUser.id);
			return '/settings/security?passkey_reauth=ok';
		}

		const user = await upsertUserFromHca(info, { fetchFn: opts.fetchFn });
		// a tier 4 pitch can be approved before they ever sign in. now it gets its project
		if (user.slackId) await claimApprovedPitches(user.slackId);
		const session = await createSession(user.id);
		setSessionCookie(cookies, session.token, session.expiresAt, secure);
		return next;
	} catch (err) {
		console.error('hack club login failed:', err instanceof HcaError ? err.message : err);
		return isPasskeyReauth ? '/settings/security?passkey_reauth=failed' : '/account?error=failed';
	}
}
