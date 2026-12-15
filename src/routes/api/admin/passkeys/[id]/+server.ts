import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { logEvent } from '#lib/server/audit.ts';
import {
	listUserPasskeys,
	verifyPasskeyAssertion,
	type AssertionPayload
} from '#lib/server/passkeys.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = async ({ locals, params, request, url }) => {
	const { user } = await requireStaff(locals, 'admin');
	const existing = await listUserPasskeys(user.id);
	if (!existing.some((pk) => pk.id === params.id)) {
		return json({ ok: false, error: 'passkey not found.' }, { status: 404 });
	}
	if (existing.length <= 1) {
		return json(
			{ ok: false, error: 'cannot delete your last passkey.' },
			{ status: 400 }
		);
	}

	const body = (await request.json().catch(() => null)) as { assertion?: AssertionPayload } | null;
	if (!body?.assertion) {
		return json(
			{ ok: false, error: 'passkey confirmation required to delete a passkey.' },
			{ status: 403 }
		);
	}
	const verified = await verifyPasskeyAssertion(user, url, body.assertion);
	if (!verified.ok) {
		return json(
			{ ok: false, error: verified.error ?? 'passkey verification failed.' },
			{ status: 403 }
		);
	}

	const deleted = await getPrisma().passkey.deleteMany({
		where: { id: params.id, userId: user.id }
	});
	if (deleted.count === 0) {
		return json({ ok: false, error: 'passkey not found.' }, { status: 404 });
	}
	await logEvent({
		actorType: 'staff',
		actorId: user.slackId || String(user.id),
		domain: 'admin',
		action: 'admin.passkey_delete',
		targetType: 'passkey',
		targetId: params.id.slice(0, 16)
	});
	return json({ ok: true });
};
