import type { Role } from '@prisma/client';
import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { requireBackendAuth } from '#lib/server/apiAuth.ts';
import { ALL_ROLES, PrismaRoleStore } from '#lib/server/roles.ts';
import type { RequestHandler } from './$types';

const roleStore = new PrismaRoleStore();
const roleEnumSchema = z.enum(ALL_ROLES);

const upsertMemberSchema = z.object({
	slackUserId: z.string().trim().min(1, 'slackUserId is required'),
	roles: z.array(roleEnumSchema).min(1, 'at least one role is required').default(['support'])
});

export const GET: RequestHandler = async ({ request, url }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const rawRole = url.searchParams.get('role');
	let roleFilter: Role | undefined;
	if (rawRole !== null && rawRole !== '') {
		const parsed = roleEnumSchema.safeParse(rawRole);
		if (!parsed.success) {
			return json(
				{ error: `Invalid role. Allowed values: ${ALL_ROLES.join(', ')}` },
				{ status: 400 }
			);
		}
		roleFilter = parsed.data;
	}

	const members = await roleStore.listMembers(roleFilter);
	return json({ members, availableRoles: ALL_ROLES });
};

export const POST: RequestHandler = async ({ request }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const rawBody = await request.json().catch(() => null);
	const parsed = upsertMemberSchema.safeParse(rawBody);
	if (!parsed.success) {
		return json({ error: parsed.error.issues[0]?.message ?? 'Invalid body' }, { status: 400 });
	}

	const member = await roleStore.upsertMember({
		slackUserId: parsed.data.slackUserId,
		roles: parsed.data.roles
	});

	return json({ member }, { status: 201 });
};
