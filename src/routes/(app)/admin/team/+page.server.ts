import { Prisma, type Role } from '@prisma/client';
import { error, fail } from '@sveltejs/kit';
import { invalidateStaffAccessCache, requireStaff } from '#lib/server/access.ts';
import { logEvent } from '#lib/server/audit.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { PrismaRoleStore } from '#lib/server/roles.ts';
import { slackProfiles } from '#lib/server/slackProfiles.ts';
import {
	type Actor,
	cantEditReason,
	cantRemoveReason,
	grantableRoles,
	NEED_A_ROLE,
	nextRoles,
	parseAddForm,
	parseRemoveForm,
	parseRolesForm,
	SLACK_USER_ID,
	sortRoles,
	type TeamErrors,
	type TeamValues
} from '#lib/server/team.ts';
import type { Actions, PageServerLoad } from './$types';

const roleStore = new PrismaRoleStore();

const NOT_ON_TEAM = 'theyre not on the team anymore';

type TeamAction = 'roles' | 'add' | 'addMember' | 'remove';

/** a form that needs fixing. the page shows it on that persons row, or on the add form */
function failed(
	status: number,
	action: TeamAction,
	slackId: string,
	errors: TeamErrors,
	values?: TeamValues
) {
	return fail(status, { action, slackId, errors, values });
}

/** it worked. the page says so on that persons row, or under the add form */
function done(action: TeamAction, slackId: string) {
	return { action, slackId };
}

/** whoever is changing the team: admins, or people with the team role. anyone else gets a 404 */
async function teamActor(locals: App.Locals): Promise<Actor> {
	const { user, access } = await requireStaff(locals, 'team');
	// roles are looked up by slack id, so anyone with team always has one
	if (!user.slackId) error(404, 'Not found');
	return { slackId: user.slackId, roles: access.roles };
}

/** the audit event for a change here: whose roles, and what they were before and after */
function logTeamEvent(
	tx: Prisma.TransactionClient,
	event: {
		actor: string;
		action: 'team.roles' | 'team.add' | 'team.remove';
		slackId: string;
		before: Role[];
		after: Role[];
	}
) {
	return logEvent(
		{
			actorType: 'staff',
			actorId: event.actor,
			domain: 'team',
			action: event.action,
			targetType: 'team_member',
			targetId: event.slackId,
			details: { before: event.before, after: event.after }
		},
		tx
	);
}

export const load: PageServerLoad = async ({ locals }) => {
	const actor = await teamActor(locals);
	const members = await roleStore.listMembers();
	// names for whoever has logged in. only names, this page never loads addresses or birthdays
	const users = await getPrisma().user.findMany({
		where: { slackId: { in: members.map((member) => member.slackUserId) } },
		select: {
			slackId: true,
			firstName: true,
			lastName: true,
			slackUsername: true,
			slackAvatarUrl: true
		}
	});
	const userBySlack = new Map(
		users
			.filter((u): u is typeof u & { slackId: string } => Boolean(u.slackId))
			.map((u) => [
				u.slackId,
				{
					name: `${u.firstName} ${u.lastName}`.trim(),
					slackUsername: u.slackUsername ?? null,
					avatar: u.slackAvatarUrl ?? null
				}
			])
	);

	// slack names and pictures for everyone, also people who never logged in to the site
	const profiles = await slackProfiles(members.map((member) => member.slackUserId));

	return {
		me: actor.slackId,
		// the boxes this person can tick. the rest show greyed out
		grantable: grantableRoles(actor.roles),
		members: members
			.map((member) => {
				const slack = profiles.get(member.slackUserId);
				const dbUser = userBySlack.get(member.slackUserId);
				return {
					slackId: member.slackUserId,
					name: slack?.name || dbUser?.name || null,
					...(dbUser?.slackUsername ? { slackUsername: dbUser.slackUsername } : {}),
					avatar: slack?.avatar ?? dbUser?.avatar ?? null,
					roles: sortRoles(member.roles),
					// why this person cant change their roles, if they cant
					locked: cantEditReason(actor, member.slackUserId, member.roles),
					removable: cantRemoveReason(actor, member.slackUserId, member.roles) === null
				};
			})
			.sort((a, b) => (a.name ?? a.slackId).localeCompare(b.name ?? b.slackId))
	};
};

export const actions: Actions = {
	roles: async ({ locals, request }) => {
		const actor = await teamActor(locals);
		const parsed = parseRolesForm(await request.formData(), actor);
		if (!parsed.ok) return failed(400, 'roles', parsed.values.slackId, parsed.errors);
		const { slackId, roles: ticked } = parsed.data;

		const outcome = await getPrisma().$transaction(async (tx) => {
			const member = await tx.teamMember.findUnique({
				where: { slackUserId: slackId },
				select: { roles: true }
			});
			if (!member) return { status: 404, errors: { slackId: NOT_ON_TEAM } } as const;
			const locked = cantEditReason(actor, slackId, member.roles);
			if (locked) return { status: 403, errors: { roles: locked } } as const;
			const next = nextRoles(actor, member.roles, ticked);
			if (!next.ok) return { status: 400, errors: { roles: next.error } } as const;
			const before = sortRoles(member.roles);
			const after = next.roles;
			// the same roles again changes nothing, so theres nothing to log
			if (before.join() === after.join()) return null;
			await tx.teamMember.update({ where: { slackUserId: slackId }, data: { roles: after } });
			await logTeamEvent(tx, {
				actor: actor.slackId,
				action: 'team.roles',
				slackId,
				before,
				after
			});
			return null;
		});
		if (outcome) return failed(outcome.status, 'roles', slackId, outcome.errors);
		// staff access is cached for a few seconds, so drop it now that their roles changed
		invalidateStaffAccessCache(slackId);
		return done('roles', slackId);
	},

	add: async ({ locals, request }) => {
		const actor = await teamActor(locals);
		const parsed = parseAddForm(await request.formData());
		if (!parsed.ok) return failed(400, 'add', parsed.values.slackId, parsed.errors, parsed.values);
		const { slackId } = parsed.data;
		// people with team can only add others with roles they have themselves
		const allowed = nextRoles(actor, [], parsed.data.roles);
		if (!allowed.ok) {
			return failed(
				403,
				'add',
				slackId,
				{ roles: allowed.error },
				{
					slackId,
					roles: parsed.data.roles
				}
			);
		}
		const roles = allowed.roles;

		try {
			await getPrisma().$transaction(async (tx) => {
				await tx.teamMember.create({ data: { slackUserId: slackId, roles } });
				await logTeamEvent(tx, {
					actor: actor.slackId,
					action: 'team.add',
					slackId,
					before: [],
					after: roles
				});
			});
		} catch (err) {
			// P2002 is the unique slack id: theyre on the team already
			if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
				const errors = { slackId: 'theyre already on the team, change their roles above' };
				return failed(400, 'add', slackId, errors, { slackId, roles });
			}
			throw err;
		}
		invalidateStaffAccessCache(slackId);
		return done('add', slackId);
	},

	addMember: async ({ locals, request }) => {
		const actor = await teamActor(locals);
		const form = await request.formData();
		const slackIds = Array.from(
			new Set(
				form
					.getAll('slackId')
					.filter((v): v is string => typeof v === 'string')
					.map((v) => v.trim().toUpperCase())
					.filter(Boolean)
			)
		);

		if (slackIds.length === 0) {
			return failed(
				400,
				'addMember',
				'',
				{ slackId: 'pick at least one user or enter a slack id' },
				{ slackId: '', roles: [] }
			);
		}
		const bad = slackIds.find((id) => !SLACK_USER_ID.test(id));
		if (bad) {
			return failed(
				400,
				'addMember',
				bad,
				{ slackId: 'thats not a slack id. they look like U0123ABCDE' },
				{ slackId: bad, roles: [] }
			);
		}

		const addedIds: string[] = [];
		await getPrisma().$transaction(async (tx) => {
			const existing = await tx.teamMember.findMany({
				where: { slackUserId: { in: slackIds } },
				select: { slackUserId: true }
			});
			const have = new Set(existing.map((e) => e.slackUserId));
			for (const slackId of slackIds) {
				if (have.has(slackId)) continue;
				await tx.teamMember.create({ data: { slackUserId: slackId, roles: [] } });
				await logTeamEvent(tx, {
					actor: actor.slackId,
					action: 'team.add',
					slackId,
					before: [],
					after: []
				});
				addedIds.push(slackId);
			}
		});

		if (addedIds.length === 0) {
			return failed(
				400,
				'addMember',
				slackIds[0],
				{ slackId: 'theyre already on the team — assign their roles in the table above' },
				{ slackId: slackIds[0], roles: [] }
			);
		}
		for (const id of addedIds) invalidateStaffAccessCache(id);
		return done('addMember', addedIds.join(', '));
	},

	remove: async ({ locals, request }) => {
		const actor = await teamActor(locals);
		const parsed = parseRemoveForm(await request.formData(), actor.slackId);
		if (!parsed.ok) return failed(400, 'remove', parsed.values.slackId, parsed.errors);
		const { slackId } = parsed.data;

		const outcome = await getPrisma().$transaction(async (tx) => {
			const member = await tx.teamMember.findUnique({
				where: { slackUserId: slackId },
				select: { roles: true }
			});
			if (!member) return { status: 404, errors: { slackId: NOT_ON_TEAM } } as const;
			const refused = cantRemoveReason(actor, slackId, member.roles);
			if (refused) return { status: 403, errors: { slackId: refused } } as const;
			await tx.teamMember.delete({ where: { slackUserId: slackId } });
			await logTeamEvent(tx, {
				actor: actor.slackId,
				action: 'team.remove',
				slackId,
				before: sortRoles(member.roles),
				after: []
			});
			return null;
		});
		if (outcome) return failed(outcome.status, 'remove', slackId, outcome.errors);
		invalidateStaffAccessCache(slackId);
		return done('remove', slackId);
	}
};
