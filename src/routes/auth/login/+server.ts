import { dev } from '$app/env';
import { error, redirect } from '@sveltejs/kit';
import { getHcaConfig } from '#lib/server/auth/config.ts';
import { startLogin } from '#lib/server/auth/flow.ts';
import { safeNext } from '#lib/server/auth/next.ts';
import type { RequestHandler } from './$types';

// sends people to hack club auth to log in. ?next=/some/page is where they end up after
export const GET: RequestHandler = ({ url, cookies, locals }) => {
	const next = url.searchParams.get('next');
	const resync = url.searchParams.get('resync') === '1';
	if (locals.user && !resync) redirect(303, safeNext(next));

	const config = getHcaConfig();
	if (!config) error(503, 'logging in isnt open yet');

	const location = startLogin({ origin: url.origin, next, cookies, config, secure: !dev });
	// sveltekit only redirects to another site when it's named. hack club auth is the only one
	redirect(303, location, { external: [new URL(config.baseUrl).origin] });
};
