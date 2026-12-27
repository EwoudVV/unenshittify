import { Prisma, type Role } from '@prisma/client';
import { isActionFailure, isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => db.client }));
// slack names: none unless a test sets some, so the database names show
const slack = vi.hoisted(() => ({
	profiles: new Map<string, { name: string; avatar: string | null }>()
}));
vi.mock('../src/lib/server/slackProfiles.ts', () => ({
	slackProfiles: async () => slack.profiles
}));

import {
	type Actor,
	cantEditReason,
	cantRemoveReason,
	grantableRoles,
	nextRoles,
	parseAddForm,
	parseRemoveForm,
	parseRolesForm,
	readRoles
} from '../src/lib/server/team.ts';
import { actions, load } from '../src/routes/(app)/admin/team/+page.server.ts';

const ADMIN = 'UADMIN0001';
const SAM = 'USAM000001';
const NEW = 'U07ABC1234';
// someone with team but not admin, like a helper who onboards reviewers
const LEAD = 'ULEAD00001';
const ALEX = 'UALEX00001';

const ADMIN_ACTOR: Actor = { slackId: ADMIN, roles: ['support', 'admin'] };
const LEAD_ACTOR: Actor = { slackId: LEAD, roles: ['support', 'reviewer', 'team'] };

function formOf(fields: Record<string, string | string[]>): FormData {
	const form = new FormData();
	for (const [key, value] of Object.entries(fields)) {
		for (const v of Array.isArray(value) ? value : [value]) form.append(key, v);
	}
	return form;
}

describe('reading the role boxes', () => {
	it('keeps the ticked roles in checkbox order, each once', () => {
		expect(readRoles(formOf({ roles: ['admin', 'support', 'admin'] }))).toEqual({
			ok: true,
			roles: ['support', 'admin']
		});
		expect(readRoles(formOf({}))).toEqual({ ok: true, roles: [] });
	});

	it('refuses a role we dont have instead of dropping it', () => {
		for (const roles of [['support', 'owner'], ['Admin'], ['']]) {
			expect(readRoles(formOf({ roles }))).toEqual({
				ok: false,
				error: 'thats not one of the roles'
			});
		}
		const form = new FormData();
		form.append('roles', new File(['admin'], 'admin.txt'));
		expect(readRoles(form).ok).toBe(false);
	});
});

describe('changing roles', () => {
	it('lets an admin change anyones roles, other admins included', () => {
		expect(
			parseRolesForm(formOf({ slackId: SAM, roles: ['reviewer', 'admin'] }), ADMIN_ACTOR)
		).toEqual({
			ok: true,
			data: { slackId: SAM, roles: ['reviewer', 'admin'] }
		});
		expect(parseRolesForm(formOf({ slackId: SAM, roles: ['support'] }), ADMIN_ACTOR).ok).toBe(true);
	});

	it('lets admins change their own roles, as long as admin stays', () => {
		const parsed = parseRolesForm(
			formOf({ slackId: ADMIN, roles: ['admin', 'reviewer'] }),
			ADMIN_ACTOR
		);
		expect(parsed).toEqual({ ok: true, data: { slackId: ADMIN, roles: ['reviewer', 'admin'] } });
	});

	it('refuses an admin taking admin away from themselves', () => {
		const parsed = parseRolesForm(formOf({ slackId: ADMIN, roles: ['support'] }), ADMIN_ACTOR);
		expect(!parsed.ok && parsed.errors.roles).toBe('you cant take admin away from yourself');
	});

	it('only reads the boxes, the page checks that someone keeps a role', () => {
		expect(parseRolesForm(formOf({ slackId: SAM }), ADMIN_ACTOR)).toEqual({
			ok: true,
			data: { slackId: SAM, roles: [] }
		});
	});

	it('only stops admins from dropping their own admin', () => {
		const lead = parseRolesForm(formOf({ slackId: LEAD, roles: ['support'] }), LEAD_ACTOR);
		expect(lead.ok).toBe(true);
	});

	it('refuses unknown roles', () => {
		const parsed = parseRolesForm(
			formOf({ slackId: SAM, roles: ['support', 'owner'] }),
			ADMIN_ACTOR
		);
		expect(!parsed.ok && parsed.errors.roles).toBe('thats not one of the roles');
	});
});

describe('adding someone', () => {
	it('takes a slack id and at least one role', () => {
		expect(parseAddForm(formOf({ slackId: `  ${NEW} `, roles: ['reviewer'] }))).toEqual({
			ok: true,
			data: { slackId: NEW, roles: ['reviewer'] }
		});
		for (const slackId of ['U012345', `U${'1'.repeat(15)}`]) {
			expect(parseAddForm(formOf({ slackId, roles: ['support'] })).ok, slackId).toBe(true);
		}
	});

	it('refuses anything that isnt a slack user id', () => {
		const bad = ['ellie', 'u07abc1234', 'U01234', `U${'1'.repeat(16)}`, 'W07ABC1234', 'U07 ABC123'];
		for (const slackId of bad) {
			const parsed = parseAddForm(formOf({ slackId, roles: ['support'] }));
			expect(!parsed.ok && parsed.errors.slackId, slackId).toBe(
				'thats not a slack id. they look like U0123ABCDE'
			);
		}
		const empty = parseAddForm(formOf({ slackId: ' ', roles: ['support'] }));
		expect(!empty.ok && empty.errors.slackId).toBe('whats their slack id?');
	});

	it('needs a role, and gives back what was sent for the form', () => {
		const parsed = parseAddForm(formOf({ slackId: NEW }));
		expect(parsed).toEqual({
			ok: false,
			errors: { roles: 'tick at least one role' },
			values: { slackId: NEW, roles: [] }
		});
		const unknown = parseAddForm(formOf({ slackId: NEW, roles: ['owner'] }));
		expect(!unknown.ok && unknown.errors.roles).toBe('thats not one of the roles');
	});
});

describe('removing someone', () => {
	it('refuses removing yourself', () => {
		const parsed = parseRemoveForm(formOf({ slackId: ADMIN }), ADMIN);
		expect(!parsed.ok && parsed.errors.slackId).toBe('you cant remove yourself');
	});

	it('lets you remove anyone else', () => {
		expect(parseRemoveForm(formOf({ slackId: SAM }), ADMIN)).toEqual({
			ok: true,
			data: { slackId: SAM }
		});
	});
});

describe('who can hand out what', () => {
	it('lets admins hand out anything, team only what they have, and nobody else anything', () => {
		expect(grantableRoles(['admin'])).toEqual([
			'support',
			'reviewer',
			'pitch_reviewer',
			'fraud',
			'fulfillment',
			'log',
			'team',
			'admin'
		]);
		expect(grantableRoles(['support', 'reviewer', 'team'])).toEqual([
			'support',
			'reviewer',
			'team'
		]);
		expect(grantableRoles(['support', 'reviewer', 'log'])).toEqual([]);
	});

	it('never lets team hand out admin, even next to other roles', () => {
		const next = nextRoles(LEAD_ACTOR, ['support'], ['support', 'admin']);
		expect(next).toEqual({ ok: false, error: 'only admins can hand out admin' });
		expect(nextRoles(LEAD_ACTOR, [], ['fulfillment'])).toEqual({
			ok: false,
			error: 'you can only hand out roles you have, not fulfillment'
		});
	});

	it('keeps roles team cant hand out as they were', () => {
		expect(nextRoles(LEAD_ACTOR, ['support', 'fulfillment'], ['reviewer'])).toEqual({
			ok: true,
			roles: ['reviewer', 'fulfillment']
		});
		expect(nextRoles(ADMIN_ACTOR, ['support', 'fulfillment'], ['reviewer'])).toEqual({
			ok: true,
			roles: ['reviewer']
		});
	});

	it('only lets team change people who arent admins and arent themselves', () => {
		expect(cantEditReason(LEAD_ACTOR, SAM, ['support'])).toBeNull();
		expect(cantEditReason(LEAD_ACTOR, ADMIN, ['admin'])).toBe(
			'only admins can change an admins roles'
		);
		expect(cantEditReason(LEAD_ACTOR, LEAD, LEAD_ACTOR.roles)).toBe(
			'ask an admin to change your own roles'
		);
		expect(cantEditReason(ADMIN_ACTOR, ADMIN, ['admin'])).toBeNull();
	});

	it('only lets team remove people whose roles they could all hand out', () => {
		expect(cantRemoveReason(LEAD_ACTOR, SAM, ['support', 'reviewer'])).toBeNull();
		expect(cantRemoveReason(LEAD_ACTOR, ALEX, ['support', 'fulfillment'])).toBe(
			'they have roles you cant hand out, ask an admin'
		);
		expect(cantRemoveReason(LEAD_ACTOR, ADMIN, ['admin'])).toBe('only admins can remove an admin');
		expect(cantRemoveReason(ADMIN_ACTOR, ADMIN, ['admin'])).toBe('you cant remove yourself');
		expect(cantRemoveReason(ADMIN_ACTOR, ALEX, ['admin'])).toBeNull();
	});
});

interface FakeUser {
	id: number;
	slackId: string;
	firstName: string;
	lastName: string;
}

/**
 * team_members, users and audit_events in memory. the changes and the events can only be
 * saved through the transaction client, so anything saved outside the transaction throws
 */
function fakeDb(members: Record<string, Role[]>, users: FakeUser[] = []) {
	const team = new Map(Object.entries(members));
	const events: Record<string, unknown>[] = [];
	const userSelects: Record<string, unknown>[] = [];

	type Where = { where: { slackUserId: string } };
	const teamMember = {
		findUnique: async ({ where }: Where) => {
			const roles = team.get(where.slackUserId);
			return roles ? { slackUserId: where.slackUserId, roles: [...roles] } : null;
		},
		findMany: async () =>
			[...team].map(([slackUserId, roles]) => ({ slackUserId, roles: [...roles] }))
	};

	const tx = {
		teamMember: {
			...teamMember,
			create: async ({ data }: { data: { slackUserId: string; roles: Role[] } }) => {
				if (team.has(data.slackUserId)) {
					throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
						code: 'P2002',
						clientVersion: 'test'
					});
				}
				team.set(data.slackUserId, data.roles);
				return data;
			},
			update: async ({ where, data }: Where & { data: { roles: Role[] } }) => {
				team.set(where.slackUserId, data.roles);
				return { slackUserId: where.slackUserId, roles: data.roles };
			},
			delete: async ({ where }: Where) => {
				team.delete(where.slackUserId);
				return { slackUserId: where.slackUserId };
			}
		},
		auditEvent: {
			create: async ({ data }: { data: Record<string, unknown> }) => {
				events.push(data);
				return data;
			}
		}
	};

	const client = {
		teamMember,
		user: {
			findMany: async (args: {
				where: { slackId: { in: string[] } };
				select: Record<string, unknown>;
			}) => {
				userSelects.push(args.select);
				return users.filter((user) => args.where.slackId.in.includes(user.slackId));
			}
		},
		$transaction: async <T>(fn: (client: typeof tx) => Promise<T>) => fn(tx)
	};

	return { client, team, events, userSelects };
}

let db = fakeDb({});

function locals(slackId: string | null) {
	return {
		user: {
			id: 1,
			firstName: 'ellie',
			lastName: 'v',
			email: 'ellie@example.com',
			slackId,
			verificationStatus: 'verified',
			yswsEligible: false
		}
	};
}

function event(slackId: string | null) {
	return { locals: locals(slackId), url: new URL('https://site.example/admin/team') } as never;
}

function post(action: string, fields: Record<string, string | string[]>, slackId = ADMIN) {
	const request = new Request(`https://site.example/admin/team?/${action}`, {
		method: 'POST',
		body: formOf(fields)
	});
	return { locals: locals(slackId), request, url: new URL(request.url) } as never;
}

/** runs a handler and returns what it threw (sveltekit errors are throws) */
async function thrown(fn: () => unknown): Promise<unknown> {
	try {
		await fn();
	} catch (err) {
		return err;
	}
	throw new Error('expected the handler to throw');
}

type Failure = { status: number; data: { errors: Record<string, string> } };

describe('/admin/team', () => {
	beforeEach(() => {
		db = fakeDb({ [ADMIN]: ['admin', 'support'], [SAM]: ['support'] }, [
			{ id: 2, slackId: SAM, firstName: 'sam', lastName: 'lee' }
		]);
	});

	it('is a 404 for anyone without team or admin, logged out included', async () => {
		db.team.set('UREVIEW001', ['reviewer']);
		db.team.set('ULOGGER001', ['log', 'fraud']);
		for (const slackId of ['UREVIEW001', 'ULOGGER001', 'UNOBODY001', null]) {
			expect(isHttpError(await thrown(() => load(event(slackId))), 404)).toBe(true);
			const add = post('add', { slackId: NEW, roles: ['admin'] }, slackId as string);
			expect(isHttpError(await thrown(() => actions.add(add)), 404)).toBe(true);
		}
		const loggedOut = { locals: { user: null } } as never;
		expect(isHttpError(await thrown(() => load(loggedOut)), 404)).toBe(true);
		expect(db.team.has(NEW)).toBe(false);
	});

	it('lists everyone, with a name for whoever has logged in, and only loads names', async () => {
		const data = await load(event(ADMIN));
		expect(data).toEqual({
			me: ADMIN,
			grantable: [
				'support',
				'reviewer',
				'pitch_reviewer',
				'fraud',
				'fulfillment',
				'log',
				'team',
				'admin'
			],
			members: [
				{
					slackId: SAM,
					name: 'sam lee',
					avatar: null,
					roles: ['support'],
					locked: null,
					removable: true
				},
				{
					slackId: ADMIN,
					name: null,
					avatar: null,
					roles: ['support', 'admin'],
					locked: null,
					removable: false
				}
			]
		});
		expect(Object.keys(db.userSelects[0]).sort()).toEqual([
			'firstName',
			'lastName',
			'slackAvatarUrl',
			'slackId',
			'slackUsername'
		]);
	});

	it('uses slack names and pictures when slack has them, also for people who never logged in', async () => {
		slack.profiles = new Map([
			[ADMIN, { name: 'not so jolly duck', avatar: 'https://a.example/d.png' }]
		]);
		try {
			const data = await load(event(ADMIN));
			expect(data.members).toContainEqual({
				slackId: ADMIN,
				name: 'not so jolly duck',
				avatar: 'https://a.example/d.png',
				roles: ['support', 'admin'],
				locked: null,
				removable: false
			});
		} finally {
			slack.profiles = new Map();
		}
	});

	it('saves new roles and logs before and after with them', async () => {
		const result = await actions.roles(
			post('roles', { slackId: SAM, roles: ['reviewer', 'support'] })
		);
		expect(result).toEqual({ action: 'roles', slackId: SAM });
		expect(db.team.get(SAM)).toEqual(['support', 'reviewer']);
		expect(db.events).toEqual([
			{
				actorType: 'staff',
				actorId: ADMIN,
				domain: 'team',
				action: 'team.roles',
				targetType: 'team_member',
				targetId: SAM,
				details: { before: ['support'], after: ['support', 'reviewer'] }
			}
		]);
	});

	it('logs nothing when the roles are the same', async () => {
		const result = await actions.roles(
			post('roles', { slackId: ADMIN, roles: ['support', 'admin'] })
		);
		expect(result).toEqual({ action: 'roles', slackId: ADMIN });
		expect(db.events).toEqual([]);
	});

	it('refuses self-demotion and leaves everything as it was', async () => {
		const result = (await actions.roles(
			post('roles', { slackId: ADMIN, roles: ['support'] })
		)) as Failure;
		expect(isActionFailure(result)).toBe(true);
		expect(result.status).toBe(400);
		expect(result.data.errors.roles).toBe('you cant take admin away from yourself');
		expect(db.team.get(ADMIN)).toEqual(['admin', 'support']);
		expect(db.events).toEqual([]);
	});

	it('says so when someone is already off the team', async () => {
		const result = (await actions.roles(
			post('roles', { slackId: 'UGONE00001', roles: ['support'] })
		)) as Failure;
		expect(result.status).toBe(404);
		expect(result.data.errors.slackId).toBe('theyre not on the team anymore');
		expect(db.events).toEqual([]);
	});

	it('adds someone once, and logs it', async () => {
		const result = await actions.add(post('add', { slackId: NEW, roles: ['reviewer'] }));
		expect(result).toEqual({ action: 'add', slackId: NEW });
		expect(db.team.get(NEW)).toEqual(['reviewer']);
		expect(db.events).toMatchObject([
			{ action: 'team.add', targetId: NEW, details: { before: [], after: ['reviewer'] } }
		]);

		const again = (await actions.add(post('add', { slackId: NEW, roles: ['admin'] }))) as Failure;
		expect(again.status).toBe(400);
		expect(again.data.errors.slackId).toBe('theyre already on the team, change their roles above');
		expect(db.team.get(NEW)).toEqual(['reviewer']);
		expect(db.events).toHaveLength(1);
	});

	it('removes someone and logs the roles they had', async () => {
		const result = await actions.remove(post('remove', { slackId: SAM }));
		expect(result).toEqual({ action: 'remove', slackId: SAM });
		expect(db.team.has(SAM)).toBe(false);
		expect(db.events).toMatchObject([
			{ action: 'team.remove', targetId: SAM, details: { before: ['support'], after: [] } }
		]);
	});

	it('refuses removing yourself', async () => {
		const result = (await actions.remove(post('remove', { slackId: ADMIN }))) as Failure;
		expect(result.status).toBe(400);
		expect(result.data.errors.slackId).toBe('you cant remove yourself');
		expect(db.team.has(ADMIN)).toBe(true);
		expect(db.events).toEqual([]);
	});
	it('allows clearing all roles on a member', async () => {
		const result = await actions.roles(post('roles', { slackId: SAM }));
		expect(result).toEqual({ action: 'roles', slackId: SAM });
		expect(db.team.get(SAM)).toEqual([]);
	});
});

describe('/admin/team for someone with team but not admin', () => {
	beforeEach(() => {
		db = fakeDb({
			[ADMIN]: ['admin', 'support'],
			[LEAD]: ['support', 'reviewer', 'team'],
			[SAM]: ['support'],
			[ALEX]: ['support', 'fulfillment']
		});
	});

	it('shows only the boxes they can tick, and locks admins and their own row', async () => {
		const data = await load(event(LEAD));
		expect(data.grantable).toEqual(['support', 'reviewer', 'team']);
		const rows = Object.fromEntries(data.members.map((m) => [m.slackId, m]));
		expect(rows[ADMIN]).toMatchObject({
			locked: 'only admins can change an admins roles',
			removable: false
		});
		expect(rows[LEAD]).toMatchObject({
			locked: 'ask an admin to change your own roles',
			removable: false
		});
		expect(rows[SAM]).toMatchObject({ locked: null, removable: true });
		expect(rows[ALEX]).toMatchObject({ locked: null, removable: false });
	});

	it('adds people with roles they have, never admin or roles they dont have', async () => {
		const ok = await actions.add(post('add', { slackId: NEW, roles: ['reviewer'] }, LEAD));
		expect(ok).toEqual({ action: 'add', slackId: NEW });
		expect(db.team.get(NEW)).toEqual(['reviewer']);
		expect(db.events).toMatchObject([{ actorId: LEAD, action: 'team.add', targetId: NEW }]);

		for (const [roles, message] of [
			[['admin'], 'only admins can hand out admin'],
			[['support', 'fulfillment'], 'you can only hand out roles you have, not fulfillment']
		] as const) {
			const other = 'U07ZZZ9999';
			const refused = (await actions.add(
				post('add', { slackId: other, roles: [...roles] }, LEAD)
			)) as Failure;
			expect(refused.status).toBe(403);
			expect(refused.data.errors.roles).toBe(message);
			expect(db.team.has(other)).toBe(false);
		}
		expect(db.events).toHaveLength(1);
	});

	it('cant change admins or themselves, or give anyone admin', async () => {
		const admin = (await actions.roles(
			post('roles', { slackId: ADMIN, roles: ['support'] }, LEAD)
		)) as Failure;
		expect(admin.status).toBe(403);
		expect(admin.data.errors.roles).toBe('only admins can change an admins roles');

		const self = (await actions.roles(
			post('roles', { slackId: LEAD, roles: ['support', 'reviewer', 'team'] }, LEAD)
		)) as Failure;
		expect(self.status).toBe(403);
		expect(self.data.errors.roles).toBe('ask an admin to change your own roles');

		const promote = (await actions.roles(
			post('roles', { slackId: SAM, roles: ['support', 'admin'] }, LEAD)
		)) as Failure;
		expect(promote.status).toBe(400);
		expect(promote.data.errors.roles).toBe('only admins can hand out admin');

		expect(db.team.get(ADMIN)).toEqual(['admin', 'support']);
		expect(db.team.get(SAM)).toEqual(['support']);
		expect(db.events).toEqual([]);
	});

	it('changes the roles they can hand out and keeps the rest', async () => {
		const result = await actions.roles(
			post('roles', { slackId: ALEX, roles: ['support', 'reviewer'] }, LEAD)
		);
		expect(result).toEqual({ action: 'roles', slackId: ALEX });
		expect(db.team.get(ALEX)).toEqual(['support', 'reviewer', 'fulfillment']);
		expect(db.events).toMatchObject([
			{
				actorId: LEAD,
				details: {
					before: ['support', 'fulfillment'],
					after: ['support', 'reviewer', 'fulfillment']
				}
			}
		]);
	});

	it('removes people whose roles they could all hand out, nobody else', async () => {
		expect(await actions.remove(post('remove', { slackId: SAM }, LEAD))).toEqual({
			action: 'remove',
			slackId: SAM
		});
		for (const [slackId, message] of [
			[ADMIN, 'only admins can remove an admin'],
			[ALEX, 'they have roles you cant hand out, ask an admin']
		] as const) {
			const refused = (await actions.remove(post('remove', { slackId }, LEAD))) as Failure;
			expect(refused.status).toBe(403);
			expect(refused.data.errors.slackId).toBe(message);
			expect(db.team.has(slackId)).toBe(true);
		}
		expect(db.events).toHaveLength(1);
	});
});
