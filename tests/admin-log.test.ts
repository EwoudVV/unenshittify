import { isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => db.client }));
// slack names: none unless a test sets some, so people show by the name the site has for them
const slack = vi.hoisted(() => ({
	profiles: new Map<string, { name: string; avatar: string | null }>(),
	asked: [] as string[][]
}));
vi.mock('../src/lib/server/slackProfiles.ts', () => ({
	slackProfiles: async (ids: string[]) => {
		slack.asked.push([...ids]);
		return slack.profiles;
	}
}));

import { load } from '../src/routes/(app)/admin/log/+page.server.ts';

const ADMIN = 'UADMIN0001';

interface Row {
	id: number;
	createdAt: Date;
	actorType: string;
	actorId: string;
	action: string;
	targetType: string;
	targetId: string;
	projectId: number | null;
	details: unknown;
}

function row(id: number, fields: Partial<Row> = {}): Row {
	return {
		id,
		createdAt: new Date(Date.UTC(2026, 11, 6, 18, 4)),
		actorType: 'staff',
		actorId: ADMIN,
		action: 'team.roles',
		targetType: 'team_member',
		targetId: 'USAM000001',
		projectId: null,
		details: {},
		...fields
	};
}

/** audit_events, users and projects in memory, keeping what each query selected */
function fakeDb(rows: Row[], roles = ['admin']) {
	const selects: Record<string, Record<string, unknown>> = {};
	const users = [
		{ id: 1, slackId: ADMIN, firstName: 'ellie' },
		{ id: 2, slackId: null, firstName: 'kid' }
	];
	const client = {
		teamMember: { findUnique: async () => ({ roles }) },
		auditEvent: {
			findMany: async (args: {
				where: { id?: { lt: number } };
				take: number;
				select: Record<string, unknown>;
			}) => {
				selects.auditEvent = args.select;
				const lt = args.where.id?.lt ?? Infinity;
				return rows
					.filter((r) => r.id < lt)
					.sort((a, b) => b.id - a.id)
					.slice(0, args.take);
			}
		},
		user: {
			findMany: async (args: {
				where: { OR: [{ id: { in: number[] } }, { slackId: { in: string[] } }] };
				select: Record<string, unknown>;
			}) => {
				selects.user = args.select;
				const [byId, bySlack] = args.where.OR;
				return users.filter(
					(u) => byId.id.in.includes(u.id) || (u.slackId && bySlack.slackId.in.includes(u.slackId))
				);
			}
		},
		project: {
			findMany: async (args: {
				where: { id: { in: number[] } };
				select: Record<string, unknown>;
			}) => {
				selects.project = args.select;
				return [{ id: 7, name: 'tubeless' }].filter((p) => args.where.id.in.includes(p.id));
			}
		}
	};
	return { client, selects };
}

let db = fakeDb([]);

type LogData = {
	events: Record<string, unknown>[];
	paged: boolean;
	older: number | null;
};

async function open(query = ''): Promise<LogData> {
	const user = { id: 1, slackId: ADMIN, firstName: 'ellie' };
	const url = new URL(`https://site.example/admin/log${query}`);
	return (await load({ locals: { user }, url } as never)) as LogData;
}

describe('/admin/log', () => {
	beforeEach(() => {
		db = fakeDb([]);
		slack.profiles = new Map();
		slack.asked = [];
	});

	it('is a 404 for anyone without log or admin', async () => {
		for (const roles of [['reviewer'], ['team', 'fraud']]) {
			db = fakeDb([row(1)], roles);
			const err = await open().catch((e: unknown) => e);
			expect(isHttpError(err, 404), roles.join()).toBe(true);
		}
	});

	it('opens for someone with just the log role', async () => {
		db = fakeDb([row(1)], ['log']);
		expect((await open()).events).toHaveLength(1);
	});

	it('says who did what to which thing, with first names and project links', async () => {
		db = fakeDb([
			row(4, { actorType: 'user', actorId: '99', action: 'ship.create', targetType: 'ship' }),
			row(3, {
				actorType: 'user',
				actorId: '2',
				action: 'project.create',
				targetType: 'project',
				targetId: '7',
				projectId: 7,
				details: { name: 'tubeless', kind: 'software' }
			}),
			row(2, { details: { before: ['support'], after: ['support', 'reviewer'] } }),
			row(1, { actorType: 'bot', actorId: 'wipey', action: 'ticket.resolve', targetType: 'ticket' })
		]);
		const data = await open();
		expect(data.events[1]).toEqual({
			id: 3,
			at: '2026-12-06T18:04:00.000Z',
			when: 'dec 6, 18:04',
			who: 'kid',
			action: 'project.create',
			target: null,
			project: { id: 7, text: 'project tubeless' },
			details: '{"name":"tubeless","kind":"software"}'
		});
		expect(data.events.map((e) => e.who)).toEqual(['user 99', 'kid', 'ellie', 'wipey']);
		expect(data.events[2]).toMatchObject({
			target: 'team member USAM000001',
			project: null,
			details: '+reviewer'
		});
		expect(data.events[3].details).toBeNull();
	});

	it('uses the slack name for makers too, so one person reads the same in every row', async () => {
		db = fakeDb([
			row(3, { actorType: 'user', actorId: '2', action: 'project.create', targetType: 'project' }),
			row(2, { actorType: 'user', actorId: '1', action: 'project.create', targetType: 'project' }),
			row(1)
		]);
		slack.profiles = new Map([[ADMIN, { name: 'not so jolly duck', avatar: null }]]);
		const data = await open();
		// ellie made a project and changed roles: both rows say her slack name. kid has no slack id
		expect(data.events.map((e) => e.who)).toEqual([
			'kid',
			'not so jolly duck',
			'not so jolly duck'
		]);
		// and the team member whose roles changed, for their name
		expect(slack.asked).toEqual([[ADMIN, 'USAM000001']]);
	});

	it('only loads names, never addresses or birthdays', async () => {
		db = fakeDb([row(2, { projectId: 7 }), row(1, { actorType: 'user', actorId: '2' })]);
		await open();
		expect(Object.keys(db.selects.user).sort()).toEqual([
			'firstName',
			'id',
			'lastName',
			'slackAvatarUrl',
			'slackId',
			'slackUsername'
		]);
		expect(Object.keys(db.selects.project).sort()).toEqual(['id', 'name']);
	});

	it('shows 50 at a time, newest first, with an older link', async () => {
		db = fakeDb(Array.from({ length: 120 }, (_, i) => row(i + 1)));
		const first = await open();
		expect(first.events).toHaveLength(50);
		expect(first.events[0].id).toBe(120);
		expect(first).toMatchObject({ paged: false, older: 71 });

		const second = await open(`?before=${first.older}`);
		expect(second.events[0].id).toBe(70);
		expect(second).toMatchObject({ paged: true, older: 21 });

		const last = await open(`?before=${second.older}`);
		expect(last.events.map((e) => e.id)).toEqual(Array.from({ length: 20 }, (_, i) => 20 - i));
		expect(last.older).toBeNull();
	});

	it('cuts long details and treats a bad before as the newest page', async () => {
		db = fakeDb([row(1, { details: { note: 'x'.repeat(500) } })]);
		const data = await open('?before=abc');
		expect(data.paged).toBe(false);
		const details = data.events[0].details as string;
		expect(details).toHaveLength(200);
		expect(details.endsWith('…')).toBe(true);
		expect((await open('?before=99999999999')).paged).toBe(false);
	});
});
