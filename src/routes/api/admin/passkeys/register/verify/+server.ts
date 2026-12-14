import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { verifyAndSavePasskey, type RegistrationPayload } from '#lib/server/passkeys.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	const { user } = await requireStaff(locals, 'admin');
	const body = (await request.json().catch(() => null)) as RegistrationPayload | null;
	if (!body) {
		return json({ ok: false, error: 'invalid json body.' }, { status: 400 });
	}
	const result = await verifyAndSavePasskey(user, url, body);
	return json(result, { status: result.ok ? 200 : 400 });
};
