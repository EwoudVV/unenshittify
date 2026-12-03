import { building } from '$app/env';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { startSweeping } from '#lib/server/invite.ts';

// runs once when the server starts
export const init: ServerInit = () => {
	if (!building) startSweeping();
};

// runs on every request
export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	// no other site can show this page in a frame (and trick people into clicking rsvp there)
	response.headers.set('content-security-policy', "frame-ancestors 'none'");
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	return response;
};
