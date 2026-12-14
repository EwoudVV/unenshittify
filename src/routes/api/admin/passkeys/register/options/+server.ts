import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import {
	createRegistrationOptions,
	grantPasskeyRegProof,
	listUserPasskeys,
	verifyPasskeyAssertion,
	type AssertionPayload
} from '#lib/server/passkeys.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	const { user } = await requireStaff(locals, 'admin');
	const existing = await listUserPasskeys(user.id);
	if (existing.length > 0) {
		const body = (await request.json().catch(() => null)) as { assertion?: AssertionPayload } | null;
		if (!body?.assertion) {
			return json(
				{ ok: false, error: 'verify an existing passkey first.', requiresExistingPasskey: true },
				{ status: 403 }
			);
		}
		const verified = await verifyPasskeyAssertion(user, url, body.assertion);
		if (!verified.ok) {
			return json(
				{ ok: false, error: verified.error ?? 'existing passkey verification failed.' },
				{ status: 403 }
			);
		}
		grantPasskeyRegProof(user.id);
	}
	const options = await createRegistrationOptions(user, url);
	return json(options, { headers: { 'cache-control': 'no-store' } });
};
