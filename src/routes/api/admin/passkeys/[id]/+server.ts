import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { logEvent } from '#lib/server/audit.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const { user } = await requireStaff(locals, 'admin');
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
