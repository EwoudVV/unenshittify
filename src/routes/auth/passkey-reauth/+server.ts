import { dev } from '$app/env';
import { error, redirect } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { getHcaConfig } from '#lib/server/auth/config.ts';
import { startPasskeyReauth } from '#lib/server/auth/flow.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url, cookies }) => {
	const { user } = await requireStaff(locals, 'admin');
	const config = getHcaConfig();
	if (!config) error(503, 'logging in isnt open yet');

	const location = startPasskeyReauth({
		origin: url.origin,
		userId: user.id,
		cookies,
		config,
		secure: !dev
	});
	redirect(302, location, { external: [new URL(config.baseUrl).origin] });
};
