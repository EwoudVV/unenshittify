import type { Role } from '@prisma/client';
import { error } from '@sveltejs/kit';
import type { SessionUser } from './auth/session.ts';
import { getPrisma } from './prisma.ts';

/** what someone on the team can do, from their roles in team_members (docs/submissions.md) */
export interface StaffAccess {
	roles: Role[];
	/** support, reviewers and admins: the quick check */
	quickCheck: boolean;
	/** reviewers and admins: real reviews */
	review: boolean;
	/** fulfillment and admins: addresses and birthdays */
	personalInfo: boolean;
	/** admins: roles, the log, everything */
	admin: boolean;
}

export type StaffNeed = 'quickCheck' | 'review' | 'personalInfo' | 'admin';

export function accessFor(roles: readonly Role[]): StaffAccess {
	const isAdmin = roles.includes('admin');
	const has = (role: Role) => isAdmin || roles.includes(role);
	return {
		roles: [...roles],
		quickCheck: has('support') || has('reviewer'),
		review: has('reviewer'),
		personalInfo: has('fulfillment'),
		admin: isAdmin
	};
}

/** a logged in person's staff access, looked up by the slack id from hack club auth */
export async function staffAccess(user: SessionUser | null): Promise<StaffAccess> {
	if (!user?.slackId) return accessFor([]);
	const member = await getPrisma().teamMember.findUnique({
		where: { slackUserId: user.slackId },
		select: { roles: true }
	});
	return accessFor(member?.roles ?? []);
}

/**
 * for staff pages. anyone without the role, logged out included, gets a plain 404:
 * the spec says staff pages shouldnt even show that they exist
 */
export async function requireStaff(
	locals: App.Locals,
	need: StaffNeed
): Promise<{ user: SessionUser; access: StaffAccess }> {
	const user = locals.user;
	if (!user) error(404, 'Not found');
	const access = await staffAccess(user);
	if (!access[need]) error(404, 'Not found');
	return { user, access };
}
