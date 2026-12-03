import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { requireBackendAuth } from '#lib/server/apiAuth.ts';
import { ALL_ROLES, PrismaRoleStore } from '#lib/server/roles.ts';
import type { RequestHandler } from './$types';

const roleStore = new PrismaRoleStore();
const roleEnumSchema = z.enum(ALL_ROLES);

const updateMemberSchema = z.object({
	roles: z.array(roleEnumSchema).min(1, 'at least one role is required')
});

export const GET: RequestHandler = async ({ request, params }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const member = await roleStore.getMember(params.slackUserId);
	if (!member) {
		return json({ error: 'Member not found' }, { status: 404 });
	}
	return json({ member });
};

export const PATCH: RequestHandler = async ({ request, params }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const existing = await roleStore.getMember(params.slackUserId);
	if (!existing) {
		return json({ error: 'Member not found' }, { status: 404 });
	}

	const rawBody = await request.json().catch(() => null);
	const parsed = updateMemberSchema.safeParse(rawBody);
	if (!parsed.success) {
		return json({ error: parsed.error.issues[0]?.message ?? 'Invalid body' }, { status: 400 });
	}

	const member = await roleStore.upsertMember({
		slackUserId: existing.slackUserId,
		roles: parsed.data.roles
	});

	return json({ member });
};

export const DELETE: RequestHandler = async ({ request, params }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const removed = await roleStore.removeMember(params.slackUserId);
	if (!removed) {
		return json({ error: 'Member not found' }, { status: 404 });
	}
	return json({ ok: true });
};
