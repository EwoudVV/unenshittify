import { dev } from '$app/env';
import { error, redirect } from '@sveltejs/kit';
import { getHackatimeConfig } from '#lib/server/auth/config.ts';
import { finishHackatimeLink } from '#lib/server/auth/hackatimeLink.ts';
import type { RequestHandler } from './$types';

// hackatime sends people back here with ?code= and ?state=
export const GET: RequestHandler = async ({ url, cookies, locals }) => {
	const config = getHackatimeConfig();
	if (!config) error(503, 'linking hackatime isnt open yet');

	const user = locals.user;
	if (!user) redirect(303, '/account');

	redirect(
		303,
		await finishHackatimeLink({
			url,
			cookies,
			config,
			secure: !dev,
			userId: user.id
		})
	);
};
