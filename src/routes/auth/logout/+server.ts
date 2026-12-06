import { dev } from '$app/env';
import { redirect } from '@sveltejs/kit';
import { clearSessionCookie, deleteSession, SESSION_COOKIE } from '#lib/server/auth/session.ts';
import type { RequestHandler } from './$types';

// a form post, not a link, so another site can't log people out
export const POST: RequestHandler = async ({ cookies }) => {
	const token = cookies.get(SESSION_COOKIE);
	if (token) {
		try {
			await deleteSession(token);
		} catch (err) {
			console.error('logout: could not delete the session:', err);
		}
	}
	clearSessionCookie(cookies, !dev);
	redirect(303, '/');
};
