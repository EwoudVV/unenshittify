import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ SLACK_BOT_TOKEN: undefined }));

import { clearSlackProfileCache, slackProfiles } from '../src/lib/server/slackProfiles.ts';

const profiles: Record<string, object> = {
	U06MMBZBFAN: {
		ok: true,
		user: {
			name: 'ewoudvv',
			profile: {
				display_name: 'not so jolly duck',
				real_name: 'Ellie Van Vooren',
				image_48: 'https://avatars.example/duck.png'
			}
		}
	},
	U078KKF3R1Q: {
		ok: true,
		user: { name: 'alex', profile: { display_name: '', real_name: 'Alex' } }
	},
	U0GONE00000: { ok: false, error: 'user_not_found' }
};

function fakeSlack() {
	return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
		expect(new Headers(init?.headers).get('authorization')).toBe('Bearer xoxb-test');
		const id = new URL(String(input)).searchParams.get('user') ?? '';
		return new Response(JSON.stringify(profiles[id] ?? { ok: false, error: 'user_not_found' }));
	}) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

afterEach(() => clearSlackProfileCache());

describe('slack names for the admin pages', () => {
	it('prefers the display name, then the real name, and skips people slack doesnt know', async () => {
		const fetchFn = fakeSlack();
		const found = await slackProfiles(['U06MMBZBFAN', 'U078KKF3R1Q', 'U0GONE00000'], {
			token: 'xoxb-test',
			fetchFn
		});
		expect(found.get('U06MMBZBFAN')).toEqual({
			name: 'not so jolly duck',
			avatar: 'https://avatars.example/duck.png'
		});
		expect(found.get('U078KKF3R1Q')).toEqual({ name: 'Alex', avatar: null });
		expect(found.has('U0GONE00000')).toBe(false);
	});

	it('asks slack once an hour, and again sooner after a miss', async () => {
		const fetchFn = fakeSlack();
		const now = Date.parse('2026-12-06T12:00:00Z');
		await slackProfiles(['U06MMBZBFAN', 'U0GONE00000'], { token: 'xoxb-test', fetchFn, now });
		await slackProfiles(['U06MMBZBFAN', 'U0GONE00000'], {
			token: 'xoxb-test',
			fetchFn,
			now: now + 5 * 60_000
		});
		expect(fetchFn).toHaveBeenCalledTimes(2);
		await slackProfiles(['U06MMBZBFAN', 'U0GONE00000'], {
			token: 'xoxb-test',
			fetchFn,
			now: now + 11 * 60_000
		});
		// only the miss is asked again
		expect(fetchFn).toHaveBeenCalledTimes(3);
	});

	it('does nothing without a token or for things that arent slack ids, and never throws', async () => {
		const fetchFn = fakeSlack();
		expect((await slackProfiles(['U06MMBZBFAN'], { fetchFn })).size).toBe(0);
		expect((await slackProfiles(['wipey', 'x'], { token: 'xoxb-test', fetchFn })).size).toBe(0);
		expect(fetchFn).not.toHaveBeenCalled();
		const broken = vi.fn(async () => {
			throw new Error('network down');
		}) as unknown as typeof fetch;
		expect(
			(await slackProfiles(['U06MMBZBFAN'], { token: 'xoxb-test', fetchFn: broken })).size
		).toBe(0);
	});
});
