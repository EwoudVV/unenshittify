import type { Role } from '@prisma/client';
import { error } from '@sveltejs/kit';
import type { SessionUser } from './auth/session.ts';
import { getPrisma } from './prisma.ts';

/** what someone on the team can do, from their roles in team_members (docs/submissions.md) */
export interface StaffAccess {
	roles: Role[];
	/** support, reviewers, fraud and admins: the quick check */
	quickCheck: boolean;
	/** support and admins: support tickets and queue */
	support: boolean;
	/** reviewers and admins: real reviews */
	review: boolean;
	/** fraud and admins: hiding fraud or test projects */
	fraud: boolean;
	/** fulfillment and admins: addresses and birthdays */
	personalInfo: boolean;
	/** log and admins: everything staff did */
	log: boolean;
	/** team and admins: adding people and changing roles */
	team: boolean;
	/** fulfillment and admins: the shop orders and the items editor */
	fulfillment: boolean;
	/** team, log, fulfillment and admins: the /admin page that links to those */
	adminPages: boolean;
	/** admins: everything, and the only ones who can hand out admin */
	admin: boolean;
}

export type StaffNeed = Exclude<keyof StaffAccess, 'roles'>;

export function accessFor(roles: readonly Role[]): StaffAccess {
	const isAdmin = roles.includes('admin');
	const has = (role: Role) => isAdmin || roles.includes(role);
	return {
		roles: [...roles],
		quickCheck: has('support') || has('reviewer') || has('fraud'),
		support: has('support'),
		review: has('reviewer'),
		fraud: has('fraud'),
		personalInfo: has('fulfillment'),
		log: has('log'),
		team: has('team'),
		fulfillment: has('fulfillment'),
		adminPages: has('team') || has('log') || has('fulfillment'),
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
