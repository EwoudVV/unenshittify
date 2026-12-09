import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({
	DATABASE_URL: 'postgres://test',
	INITIAL_STAFF_IDS: '',
	SLACK_BOT_TOKEN: 'xoxb-test',
	SLACK_CHANNEL_ID: 'CMAIN'
}));

const db = { rsvp: { findMany: vi.fn(async () => []) } };
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => db }));

import { RETRY_AFTER_MS, waitingRsvps } from '../src/lib/server/rsvps.ts';
import { addToChannel } from '../src/lib/server/slack.ts';

/** answers slack's methods in order, like the real api would */
function slackSays(...answers: Record<string, unknown>[]) {
	const calls: string[] = [];
	const fetchFn = vi.fn(async (url: string) => {
		calls.push(String(url).split('/api/')[1]);
		const body = answers.shift() ?? { ok: false, error: 'no_more_answers' };
		return { status: 200, json: async () => body } as Response;
	});
	vi.stubGlobal('fetch', fetchFn);
	return calls;
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.clearAllMocks();
});

describe('adding someone who rsvpd to #unenshittify', () => {
	it('adds them, joining the channel first if wipey isnt in it', async () => {
		const calls = slackSays(
			{ ok: true, user: { id: 'UNEW' } },
			{ ok: false, error: 'not_in_channel' },
			{ ok: true },
			{ ok: true }
		);
		expect(await addToChannel('maya@example.com')).toEqual({ result: 'added', userId: 'UNEW' });
		expect(calls).toEqual([
			'users.lookupByEmail',
			'conversations.invite',
			'conversations.join',
			'conversations.invite'
		]);
	});

	it('counts people who arent on the slack yet as waiting, not as a failure', async () => {
		slackSays({ ok: false, error: 'users_not_found' });
		expect(await addToChannel('new@example.com')).toEqual({ result: 'not_in_slack' });
	});

	it('also counts people in hack clubs slack org but not this workspace as waiting', async () => {
		slackSays({ ok: true, user: { id: 'UORG' } }, { ok: false, error: 'org_user_not_in_team' });
		expect(await addToChannel('org@example.com')).toEqual({ result: 'not_in_slack' });
	});

	it('still reports real failures', async () => {
		slackSays({ ok: true, user: { id: 'UNEW' } }, { ok: false, error: 'restricted_action' });
		expect(await addToChannel('maya@example.com')).toEqual({
			result: 'failed',
			error: 'restricted_action'
		});
	});
});

describe('who the sweep tries again', () => {
	it('leaves out anyone tried in the last hour', async () => {
		const now = new Date('2026-12-09T12:00:00Z');
		await waitingRsvps(40, now);
		expect(db.rsvp.findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: {
					status: 'waiting',
					OR: [
						{ lastCheckedAt: null },
						{ lastCheckedAt: { lt: new Date(now.getTime() - RETRY_AFTER_MS) } }
					]
				},
				take: 40
			})
		);
		expect(RETRY_AFTER_MS).toBe(60 * 60 * 1000);
	});
});
