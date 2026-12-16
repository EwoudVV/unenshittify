import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { createAuthOptions } from '#lib/server/passkeys.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url }) => {
	const { user } = await requireStaff(locals, 'admin');
	const result = await createAuthOptions(user, url);
	return json(result, {
		status: result.ok ? 200 : 400,
		headers: { 'cache-control': 'no-store' }
	});
};
