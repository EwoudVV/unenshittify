import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { createRegistrationOptions } from '#lib/server/passkeys.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url }) => {
	const { user } = await requireStaff(locals, 'admin');
	const options = await createRegistrationOptions(user, url);
	return json(options, { headers: { 'cache-control': 'no-store' } });
};
