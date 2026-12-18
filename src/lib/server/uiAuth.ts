import crypto from 'node:crypto';

export const UI_COOKIE_NAME = 'ui_dev_auth';
export const UI_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export function getUiPassword(): string {
	return (process.env.UI_DEV_PASSWORD ?? '').trim();
}

function sha256(value: string): Buffer {
	return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function timingSafeMatch(a: string, b: string): boolean {
	return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function sign(payload: string, secret: string): string {
	return crypto.createHmac('sha256', sha256(secret)).update(payload, 'utf8').digest('base64url');
}

export function verifyUiPassword(provided: string): boolean {
	const expected = getUiPassword();
	if (!expected || !provided) return false;
	return timingSafeMatch(provided, expected);
}

export function createUiSessionToken(): string {
	const secret = getUiPassword();
	if (!secret) {
		throw new Error('UI_DEV_PASSWORD is not configured');
	}
	const issuedAt = Math.floor(Date.now() / 1000).toString(36);
	const payload = `v1.${issuedAt}`;
	return `${payload}.${sign(payload, secret)}`;
}

export function isUiSessionValid(token: string | undefined): boolean {
	const secret = getUiPassword();
	if (!secret || !token) return false;

	const parts = token.split('.');
	if (parts.length !== 3 || parts[0] !== 'v1') return false;

	const issuedAt = Number.parseInt(parts[1], 36);
	if (!Number.isFinite(issuedAt)) return false;

	const ageSeconds = Math.floor(Date.now() / 1000) - issuedAt;
	if (ageSeconds < 0 || ageSeconds > UI_SESSION_MAX_AGE_SECONDS) return false;

	const payload = `${parts[0]}.${parts[1]}`;
	const expectedSig = sign(payload, secret);
	return timingSafeMatch(parts[2], expectedSig);
}

const SAME_SITE = 'http://same-site.invalid';

/**
 * where to go after logging in to the kit: only a page under /ui on this site. the path is
 * resolved first, so tricks like /ui/..//evil.com or /ui\\evil.com can't turn into another site
 */
export function sanitizeNext(next: string | null | undefined): string {
	if (!next) return '/ui';
	let url: URL;
	try {
		url = new URL(next, SAME_SITE);
	} catch {
		return '/ui';
	}
	if (url.origin !== SAME_SITE) return '/ui';
	if (url.pathname !== '/ui' && !url.pathname.startsWith('/ui/')) return '/ui';
	return `${url.pathname}${url.search}${url.hash}`;
}
