import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { createRegistrationOptions, hasPasskeyRegProof } from '#lib/server/passkeys.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url }) => {
	const { user } = await requireStaff(locals, 'admin');
	if (!hasPasskeyRegProof(user.id)) {
		return json(
			{
				ok: false,
				error: 're-verify with Hack Club Auth first.',
				requiresHcaReauth: true
			},
			{ status: 403 }
		);
	}
	const options = await createRegistrationOptions(user, url);
	return json(options, { headers: { 'cache-control': 'no-store' } });
};
