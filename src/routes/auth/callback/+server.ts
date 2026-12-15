import { dev } from '$app/env';
import { error, redirect } from '@sveltejs/kit';
import { getHcaConfig } from '#lib/server/auth/config.ts';
import { finishLogin } from '#lib/server/auth/flow.ts';
import type { RequestHandler } from './$types';

// hack club auth sends people back here with ?code= and ?state=
export const GET: RequestHandler = async ({ url, cookies, locals }) => {
	const config = getHcaConfig();
	if (!config) error(503, 'logging in isnt open yet');

	redirect(
		303,
		await finishLogin({ url, cookies, config, secure: !dev, currentUser: locals.user })
	);
};
