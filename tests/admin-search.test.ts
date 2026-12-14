import { isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));

const db = vi.hoisted(() => ({
	roles: ['admin'] as string[],
	projectCalls: [] as unknown[],
	userCalls: [] as unknown[],
	teamCalls: [] as unknown[]
}));

vi.mock('../src/lib/server/prisma.ts', () => ({
	getPrisma: () => ({
		teamMember: {
			findUnique: async () => ({ roles: db.roles }),
			findMany: async (args: unknown) => {
				db.teamCalls.push(args);
				return [{ slackUserId: 'UUSER001', roles: ['reviewer'] }];
			}
		},
		project: {
			findMany: async (args: unknown) => {
				db.projectCalls.push(args);
				return [
					{
						id: 12,
						name: 'open-notes',
						kind: 'software',
						tier: 'tier2',
						isHidden: false,
						deletedAt: null,
						createdAt: new Date('2026-12-01T00:00:00Z'),
						user: { firstName: 'ada', lastName: 'lovelace', slackId: 'UUSER001' },
						_count: { ships: 2 }
					}
				];
			}
		},
		user: {
			findMany: async (args: unknown) => {
				db.userCalls.push(args);
				return [
					{
						id: 7,
						firstName: 'ada',
						lastName: 'lovelace',
						slackId: 'UUSER001',
						slackUsername: 'ada',
						githubUsername: 'adalovelace',
						verificationStatus: 'verified',
						yswsEligible: true,
						shopUnlocked: true,
						createdAt: new Date('2026-11-20T00:00:00Z'),
						_count: { projects: 3 }
					}
				];
			}
		}
	})
}));

import { load } from '../src/routes/(app)/admin/search/+page.server.ts';

function event(query = '', slackId: string | null = 'UADMIN001') {
	return {
		locals: {
			user: slackId ? { id: 1, slackId, firstName: 'admin', lastName: 'user' } : null
		},
		url: new URL(`https://site.example/admin/search${query}`)
	} as never;
}

describe('/admin/search', () => {
	beforeEach(() => {
		db.roles = ['admin'];
		db.projectCalls = [];
		db.userCalls = [];
		db.teamCalls = [];
	});

	it('returns 404 for logged out or non-adminPages staff', async () => {
		for (const [who, roles] of [
			[null, []],
			['UREV001', ['reviewer']],
			['UNONE01', []]
		] as const) {
			db.roles = [...roles];
			let caught: unknown;
			try {
				await load(event('?q=test', who));
			} catch (err) {
				caught = err;
			}
			expect(isHttpError(caught, 404)).toBe(true);
		}
	});

	it('does not query projects or users when q is empty', async () => {
		const res = await load(event(''));
		expect(res.q).toBe('');
		expect(res.projects).toEqual([]);
		expect(res.users).toEqual([]);
		expect(db.projectCalls).toHaveLength(0);
		expect(db.userCalls).toHaveLength(0);
	});

	it('searches both projects and users by default and maps results', async () => {
		const res = await load(event('?q=ada'));
		expect(db.projectCalls).toHaveLength(1);
		expect(db.userCalls).toHaveLength(1);
		expect(res.projects).toEqual([
			{
				id: 12,
				name: 'open-notes',
				kind: 'software',
				tier: 2,
				hidden: false,
				deleted: false,
				makerName: 'ada lovelace',
				makerSlackId: 'UUSER001',
				shipCount: 2,
				createdAt: '2026-12-01T00:00:00.000Z'
			}
		]);
		expect(res.users).toEqual([
			{
				id: 7,
				name: 'ada lovelace',
				slackId: 'UUSER001',
				slackUsername: 'ada',
				githubUsername: 'adalovelace',
				verificationStatus: 'verified',
				yswsEligible: true,
				shopUnlocked: true,
				projectCount: 3,
				roles: ['reviewer'],
				createdAt: '2026-11-20T00:00:00.000Z'
			}
		]);
	});

	it('respects type=projects and type=users scope filters', async () => {
		await load(event('?q=ada&type=projects'));
		expect(db.projectCalls).toHaveLength(1);
		expect(db.userCalls).toHaveLength(0);

		db.projectCalls = [];
		db.userCalls = [];

		await load(event('?q=ada&type=users'));
		expect(db.projectCalls).toHaveLength(0);
		expect(db.userCalls).toHaveLength(1);
	});

	it('only includes email in user search when personalInfo is granted', async () => {
		db.roles = ['team'];
		await load(event('?q=ada@example.com&type=users'));
		const teamWhere = (db.userCalls[0] as { where: { OR: Record<string, unknown>[] } }).where.OR;
		expect(teamWhere.some((clause) => 'email' in clause)).toBe(false);

		db.userCalls = [];
		db.roles = ['fulfillment'];
		await load(event('?q=ada@example.com&type=users'));
		const fulfillWhere = (db.userCalls[0] as { where: { OR: Record<string, unknown>[] } }).where.OR;
		expect(fulfillWhere.some((clause) => 'email' in clause)).toBe(true);
	});
});
