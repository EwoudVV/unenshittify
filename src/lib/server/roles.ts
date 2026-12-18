import type { Role, TeamMember } from '@prisma/client';
import { invalidateStaffAccessCache } from './access.ts';
import { getPrisma } from './prisma.ts';

export const ALL_ROLES = [
	'support',
	'reviewer',
	'fraud',
	'fulfillment',
	'log',
	'team',
	'admin'
] as const satisfies readonly Role[];

/** Roles allowed to resolve/reopen support tickets on behalf of the team. */
export const SUPPORT_CAPABLE_ROLES: ReadonlySet<Role> = new Set<Role>(['support', 'admin']);

export function normalizeRoles(roles: Role[]): Role[] {
	return [...new Set(roles)];
}

export function memberHasSupportAccess(member: Pick<TeamMember, 'roles'> | null): boolean {
	if (!member) return false;
	return member.roles.some((role) => SUPPORT_CAPABLE_ROLES.has(role));
}

export interface RoleStore {
	hasSupportAccess(slackUserId: string): Promise<boolean>;
	getMember(slackUserId: string): Promise<TeamMember | null>;
	listMembers(roleFilter?: Role): Promise<TeamMember[]>;
	upsertMember(input: { slackUserId: string; roles: Role[] }): Promise<TeamMember>;
	removeMember(slackUserId: string): Promise<boolean>;
}

export class PrismaRoleStore implements RoleStore {
	async getMember(slackUserId: string): Promise<TeamMember | null> {
		return getPrisma().teamMember.findUnique({ where: { slackUserId } });
	}

	async hasSupportAccess(slackUserId: string): Promise<boolean> {
		const member = await this.getMember(slackUserId);
		return memberHasSupportAccess(member);
	}

	async listMembers(roleFilter?: Role): Promise<TeamMember[]> {
		return getPrisma().teamMember.findMany({
			where: roleFilter ? { roles: { has: roleFilter } } : undefined,
			orderBy: { slackUserId: 'asc' }
		});
	}

	async upsertMember(input: { slackUserId: string; roles: Role[] }): Promise<TeamMember> {
		const uniqueRoles = normalizeRoles(input.roles);
		const member = await getPrisma().teamMember.upsert({
			where: { slackUserId: input.slackUserId },
			update: { roles: uniqueRoles },
			create: {
				slackUserId: input.slackUserId,
				roles: uniqueRoles
			}
		});
		invalidateStaffAccessCache(input.slackUserId);
		return member;
	}

	async removeMember(slackUserId: string): Promise<boolean> {
		const res = await getPrisma().teamMember.deleteMany({ where: { slackUserId } });
		invalidateStaffAccessCache(slackUserId);
		return res.count > 0;
	}
}
