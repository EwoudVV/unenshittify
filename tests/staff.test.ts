import type { Role, TeamMember } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { RoleStore } from '../src/lib/server/roles.ts';
import {
	SlackApiError,
	StaffChannel,
	StaffRoleStore,
	slackChannelMembers
} from '../src/lib/server/staff.ts';

/** a team_members table where everyone listed has the support role */
function table(supportIds: string[]): RoleStore {
	const member = (slackUserId: string) =>
		({ slackUserId, roles: ['support'] as Role[] }) as unknown as TeamMember;
	return {
		hasSupportAccess: async (slackUserId) => supportIds.includes(slackUserId),
		hasPitchReviewAccess: async () => false,
		getMember: async (slackUserId) =>
			supportIds.includes(slackUserId) ? member(slackUserId) : null,
		listMembers: async () => supportIds.map(member),
		upsertMember: async ({ slackUserId }) => member(slackUserId),
		removeMember: async () => false
	};
}

function setup(supportIds: string[], list: (channelId: string) => Promise<string[]>) {
	let now = 0;
	const warn = vi.fn();
	const lister = vi.fn(list);
	const channel = new StaffChannel('C_BTS', lister, { ttlMs: 1000, now: () => now, warn });
	const roles = new StaffRoleStore(table(supportIds), channel);
	return { roles, lister, warn, later: (ms: number) => (now += ms) };
}

describe('staff from team_members or the staff channel', () => {
	it('counts someone in team_members as staff, without asking slack', async () => {
		const { roles, lister } = setup(['U_TABLE'], async () => []);
		expect(await roles.hasSupportAccess('U_TABLE')).toBe(true);
		expect(lister).not.toHaveBeenCalled();
	});

	it('counts someone in the staff channel as staff, and keeps the list for a while', async () => {
		const { roles, lister, later } = setup([], async () => ['U_BTS']);
		expect(await roles.hasSupportAccess('U_BTS')).toBe(true);
		expect(await roles.hasSupportAccess('U_BTS')).toBe(true);
		expect(lister).toHaveBeenCalledTimes(1);
		later(1001);
		expect(await roles.hasSupportAccess('U_BTS')).toBe(true);
		expect(lister).toHaveBeenCalledTimes(2);
	});

	it("doesn't count someone in neither", async () => {
		const { roles } = setup(['U_TABLE'], async () => ['U_BTS']);
		expect(await roles.hasSupportAccess('U_RANDO')).toBe(false);
	});

	it('falls back to team_members alone when the channel lookup fails, warning once', async () => {
		const { roles, lister, warn, later } = setup(['U_TABLE'], async () => {
			throw new SlackApiError('missing_scope');
		});
		expect(await roles.hasSupportAccess('U_TABLE')).toBe(true);
		expect(await roles.hasSupportAccess('U_BTS')).toBe(false);
		later(1001);
		expect(await roles.hasSupportAccess('U_BTS')).toBe(false);
		expect(lister).toHaveBeenCalledTimes(2);
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain('missing_scope');
	});

	it('logs how many people are in the staff channel at startup, never their ids', async () => {
		const log = vi.fn();
		const channel = new StaffChannel('C_BTS', async () => ['U_A', 'U_B'], { log, warn: vi.fn() });
		await channel.warm();
		expect(log).toHaveBeenCalledWith('staff channel: 2 members');
	});
});

describe('reading the staff channel from slack', () => {
	it('reads every page and leaves the bot itself out', async () => {
		const calls: string[] = [];
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string | URL, init?: RequestInit) => {
				const method = String(url).split('/').pop();
				const cursor = new URLSearchParams(String(init?.body)).get('cursor');
				calls.push(cursor ? `${method} ${cursor}` : String(method));
				const body =
					method === 'auth.test'
						? { ok: true, user_id: 'U_BOT' }
						: cursor
							? { ok: true, members: ['U_C', 'U_BOT'], response_metadata: { next_cursor: '' } }
							: { ok: true, members: ['U_A', 'U_B'], response_metadata: { next_cursor: 'page2' } };
				return new Response(JSON.stringify(body));
			})
		);
		try {
			const list = slackChannelMembers('xoxb-test');
			expect(await list('C_BTS')).toEqual(['U_A', 'U_B', 'U_C']);
			expect(calls).toEqual(['auth.test', 'conversations.members', 'conversations.members page2']);
			// the bot's own id is only asked for once
			await list('C_BTS');
			expect(calls.filter((call) => call === 'auth.test')).toHaveLength(1);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
