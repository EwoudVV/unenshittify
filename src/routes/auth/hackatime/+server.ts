import { dev } from '$app/env';
import { error, redirect } from '@sveltejs/kit';
import { getHackatimeConfig } from '#lib/server/auth/config.ts';
import { startHackatimeLink } from '#lib/server/auth/hackatimeLink.ts';
import { safeNext } from '#lib/server/auth/next.ts';
import type { RequestHandler } from './$types';

// sends people to hackatime to link their account. ?next=/some/page is where they end up after
export const GET: RequestHandler = ({ url, cookies, locals }) => {
	const next = url.searchParams.get('next');
	if (!locals.user) {
		redirect(303, `/auth/login?next=${encodeURIComponent(safeNext(next, '/projects'))}`);
	}

	const config = getHackatimeConfig();
	if (!config) error(503, 'linking hackatime isnt open yet');

	const location = startHackatimeLink({ origin: url.origin, next, cookies, config, secure: !dev });
	// sveltekit only redirects to another site when it's named. hackatime is the only one
	redirect(303, location, { external: [new URL(config.baseUrl).origin] });
};
