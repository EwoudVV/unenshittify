import { dev } from '$app/env';
import { json, redirect } from '@sveltejs/kit';
import {
	createUiSessionToken,
	getUiPassword,
	UI_COOKIE_NAME,
	UI_SESSION_MAX_AGE_SECONDS,
	verifyUiPassword
} from '#lib/server/uiAuth.ts';
import type { RequestHandler } from './$types';

function sanitizeNext(next: string | null | undefined): string {
	if (!next || !next.startsWith('/ui') || next.startsWith('//')) {
		return '/ui';
	}
	return next;
}

export const POST: RequestHandler = async ({ request, cookies }) => {
	const contentType = request.headers.get('content-type') ?? '';
	const isJson = contentType.includes('application/json');

	if (!getUiPassword()) {
		if (isJson) {
			return json({ error: 'UI_DEV_PASSWORD is not configured' }, { status: 503 });
		}
		redirect(303, '/ui');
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
