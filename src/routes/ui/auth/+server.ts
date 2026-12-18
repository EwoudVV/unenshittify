import { dev } from '$app/env';
import { error, json, redirect } from '@sveltejs/kit';
import {
	createUiSessionToken,
	getUiPassword,
	UI_COOKIE_NAME,
	UI_SESSION_MAX_AGE_SECONDS,
	sanitizeNext,
	verifyUiPassword
} from '#lib/server/uiAuth.ts';
import type { RequestHandler } from './$types';

const UI_AUTH_WINDOW_MS = 60_000;
const UI_AUTH_MAX_ATTEMPTS = 10;
const uiAuthAttempts = new Map<string, number[]>();
/** past this many addresses, old ones are dropped so the map can't grow forever */
const UI_AUTH_MAX_TRACKED = 5000;

function isUiAuthRateLimited(ip: string): boolean {
	const now = Date.now();
	if (uiAuthAttempts.size > UI_AUTH_MAX_TRACKED) {
		for (const [key, times] of uiAuthAttempts) {
			if (times.every((t) => now - t >= UI_AUTH_WINDOW_MS)) uiAuthAttempts.delete(key);
		}
		if (uiAuthAttempts.size > UI_AUTH_MAX_TRACKED) uiAuthAttempts.clear();
	}
	const recent = (uiAuthAttempts.get(ip) ?? []).filter((t) => now - t < UI_AUTH_WINDOW_MS);
	if (recent.length >= UI_AUTH_MAX_ATTEMPTS) {
		uiAuthAttempts.set(ip, recent);
		return true;
	}
	recent.push(now);
	uiAuthAttempts.set(ip, recent);
	return false;
}

export const POST: RequestHandler = async ({ request, cookies, getClientAddress }) => {
	const contentType = request.headers.get('content-type') ?? '';
	const isJson = contentType.includes('application/json');

	if (!getUiPassword()) {
		if (isJson) {
			return json({ error: 'Not found' }, { status: 404 });
		}
		error(404, 'Not found');
	}

	const clientIp = (() => {
		try {
			return getClientAddress();
		} catch {
			return 'unknown';
		}
	})();
	if (isUiAuthRateLimited(clientIp)) {
		if (isJson) {
			return json({ error: 'Too many attempts. Try again in a minute.' }, { status: 429 });
		}
		error(429, 'Too many attempts. Try again in a minute.');
	}

	let password = '';
	let next = '/ui';

	if (isJson) {
		const body = (await request.json().catch(() => ({}))) as { password?: unknown; next?: unknown };
		password = typeof body.password === 'string' ? body.password : '';
		next = sanitizeNext(typeof body.next === 'string' ? body.next : null);
	} else {
		const form = await request.formData();
		const rawPass = form.get('password');
		const rawNext = form.get('next');
		password = typeof rawPass === 'string' ? rawPass : '';
		next = sanitizeNext(typeof rawNext === 'string' ? rawNext : null);
	}

	if (!verifyUiPassword(password)) {
		if (isJson) {
			return json({ error: 'Incorrect password' }, { status: 401 });
		}
		const target = new URL(next, 'http://localhost');
		target.searchParams.set('authError', '1');
		redirect(303, `${target.pathname}${target.search}`);
	}

	cookies.set(UI_COOKIE_NAME, createUiSessionToken(), {
		path: '/ui',
		httpOnly: true,
		sameSite: 'lax',
		secure: !dev,
		maxAge: UI_SESSION_MAX_AGE_SECONDS
	});

	if (isJson) {
		return json({ ok: true });
	}
	redirect(303, next);
};
