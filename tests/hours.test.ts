import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the env the site runs with. each test sets the kairos key or leaves it out
const env = vi.hoisted(() => ({
	DATABASE_URL: 'postgres://test',
	INITIAL_STAFF_IDS: '',
	SEASON_START: undefined as string | undefined,
	HACKATIME_URL: 'https://hackatime.test',
	KAIROS_URL: 'https://kairos.test',
	KAIROS_API_KEY: undefined as string | undefined
}));
vi.mock('$app/env/private', () => env);
// no approved ships before this one, so hours count from the start
vi.mock('../src/lib/server/prisma.ts', () => ({
	getPrisma: () => ({ ship: { findFirst: async () => null } })
}));

import {
	checkKairosKey,
	currentTracker,
	trackerFor,
	trackerIdFor
} from '../src/lib/server/hours.ts';
import { hackatimeHoursForShip } from '../src/lib/server/review.ts';

const KEY = 'kp_test_not_a_real_key';

/** a maker who never linked hackatime, so they are found by slack id */
const MAKER = { slackId: 'U0123', hackatimeId: null };

/** a pretend hackatime or kairos that remembers what it was asked */
function fakeTracker(respond: (url: URL) => Response | Promise<Response>) {
	const calls: { url: URL; headers: Headers }[] = [];
	const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
		const url = new URL(String(input));
		calls.push({ url, headers: new Headers(init?.headers) });
		return respond(url);
	}) as typeof fetch;
	return { fetchFn, calls };
}

const json =
	(body: unknown, status = 200) =>
	() =>
		new Response(JSON.stringify(body), { status });

const details = { projects: [{ name: 'tubeless', total_seconds: 7200 }] };

/**
 * hackatime's two apis: projects/details for the hours, and stats for the total with and without
 * ai coding. by default none of the 2 hours is ai coding
 */
const hackatimeApi =
	(stats: { all: number; withoutAi: number } | Response = { all: 7200, withoutAi: 7200 }) =>
	(url: URL) => {
		if (!url.pathname.endsWith('/stats')) return new Response(JSON.stringify(details));
		if (stats instanceof Response) return stats.clone();
		const withoutAi = url.searchParams.get('no_ai_coding') === 'true';
		return new Response(JSON.stringify({ total_seconds: withoutAi ? stats.withoutAi : stats.all }));
	};

const pathsOf = (calls: { url: URL }[]) =>
	calls.map((call) => `${call.url.origin}${call.url.pathname.replace('/api/v1/users/U0123', '')}`);

function shipFrom(hoursSource: string | null) {
	return {
		projectId: 1,
		createdAt: new Date('2026-12-06T12:00:00Z'),
		hackatimeProjects: ['tubeless'],
		hoursSource
	};
}

beforeEach(() => {
	env.KAIROS_API_KEY = undefined;
	// so a key in the shell running the tests cant sneak in
	vi.stubEnv('KAIROS_API_KEY', '');
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('where hours come from', () => {
	it('is hackatime without a kairos key, and never sends a key there', () => {
		expect(currentTracker()).toEqual({ source: 'hackatime', baseUrl: 'https://hackatime.test' });
		expect(trackerFor('kairos')).toBeNull();
	});

	it('is kairos with the key, and the key only goes with the kairos url', () => {
		env.KAIROS_API_KEY = KEY;
		expect(currentTracker()).toEqual({
			source: 'kairos',
			baseUrl: 'https://kairos.test',
			apiKey: KEY
		});
		expect(trackerFor('hackatime')).toEqual({
			source: 'hackatime',
			baseUrl: 'https://hackatime.test'
		});
	});
});

describe('who each source is asked about', () => {
	const linked = { slackId: 'U0123', hackatimeId: '4242' };

	it('asks hackatime for the linked hackatime id, and the slack id without one', () => {
		expect(trackerIdFor('hackatime', linked)).toBe('4242');
		expect(trackerIdFor('hackatime', MAKER)).toBe('U0123');
		expect(trackerIdFor('hackatime', { slackId: null, hackatimeId: null })).toBeNull();
	});

	it('only ever asks kairos for the slack id, since thats all kairos knows', () => {
		expect(trackerIdFor('kairos', linked)).toBe('U0123');
		expect(trackerIdFor('kairos', { slackId: null, hackatimeId: '4242' })).toBeNull();
	});

	it('reads a linked makers ship by hackatime id from hackatime and slack id from kairos', async () => {
		env.KAIROS_API_KEY = KEY;
		const tracker = fakeTracker(hackatimeApi());
		vi.stubGlobal('fetch', tracker.fetchFn);

		await hackatimeHoursForShip(shipFrom('hackatime'), linked);
		await hackatimeHoursForShip(shipFrom('kairos'), linked);
		// the ai coding check asks hackatime about the same linked account as the hours
		expect(tracker.calls.map((call) => call.url.origin + call.url.pathname)).toEqual([
			'https://hackatime.test/api/v1/users/4242/projects/details',
			'https://hackatime.test/api/v1/users/4242/stats',
			'https://hackatime.test/api/v1/users/4242/stats',
			'https://kairos.test/api/v1/users/U0123/projects/details'
		]);
	});

	it('says no_slack when kairos has nobody to ask about', async () => {
		env.KAIROS_API_KEY = KEY;
		const tracker = fakeTracker(json(details));
		vi.stubGlobal('fetch', tracker.fetchFn);
		expect(
			await hackatimeHoursForShip(shipFrom('kairos'), { slackId: null, hackatimeId: '4242' })
		).toEqual({ state: 'no_slack', source: 'kairos' });
		expect(tracker.calls).toHaveLength(0);
	});
});

describe('hours for a review', () => {
	it('reads from where the ship was shipped, even after the site switched', async () => {
		env.KAIROS_API_KEY = KEY;
		const tracker = fakeTracker(hackatimeApi());
		vi.stubGlobal('fetch', tracker.fetchFn);

		const old = await hackatimeHoursForShip(shipFrom('hackatime'), MAKER);
		expect(old).toMatchObject({ state: 'ok', source: 'hackatime', total: 2 });
		const toHackatime = tracker.calls.filter(
			(call) => call.url.origin === 'https://hackatime.test'
		);
		expect(toHackatime).toHaveLength(3);
		expect(toHackatime.every((call) => !call.headers.has('authorization'))).toBe(true);

		const fromKairos = await hackatimeHoursForShip(shipFrom('kairos'), MAKER);
		expect(fromKairos).toMatchObject({ state: 'ok', source: 'kairos', total: 2 });
		expect(tracker.calls[3].url.origin).toBe('https://kairos.test');
		expect(tracker.calls[3].headers.get('authorization')).toBe(`Bearer ${KEY}`);
	});

	it('uses what the site uses now for ships from before the source was saved', async () => {
		const tracker = fakeTracker(hackatimeApi());
		vi.stubGlobal('fetch', tracker.fetchFn);
		expect(await hackatimeHoursForShip(shipFrom(null), MAKER)).toMatchObject({
			source: 'hackatime'
		});
		env.KAIROS_API_KEY = KEY;
		expect(await hackatimeHoursForShip(shipFrom(null), MAKER)).toMatchObject({
			source: 'kairos'
		});
		// hackatime gets asked about ai coding too, kairos never is
		expect(pathsOf(tracker.calls)).toEqual([
			'https://hackatime.test/projects/details',
			'https://hackatime.test/stats',
			'https://hackatime.test/stats',
			'https://kairos.test/projects/details'
		]);
	});

	it('says so when a kairos ship cant be read, instead of asking hackatime', async () => {
		const tracker = fakeTracker(json(details));
		vi.stubGlobal('fetch', tracker.fetchFn);
		expect(await hackatimeHoursForShip(shipFrom('kairos'), MAKER)).toEqual({
			state: 'no_key',
			source: 'kairos'
		});
		expect(tracker.calls).toHaveLength(0);
	});

	it('passes on that kairos left out their hackatime time', async () => {
		env.KAIROS_API_KEY = KEY;
		vi.stubGlobal(
			'fetch',
			fakeTracker(json({ ...details, kairos: { hackatime: 'private' } })).fetchFn
		);
		expect(await hackatimeHoursForShip(shipFrom('kairos'), MAKER)).toMatchObject({
			state: 'ok',
			total: 2,
			gap: 'private'
		});
	});
});

describe('ai coding counts as a third', () => {
	it('takes two thirds of the ai coding off what hackatime tracked', async () => {
		// 2 h tracked, 1 h of it ai coding: 1 h + a third of 1 h = 1.33 h, rounded down
		vi.stubGlobal('fetch', fakeTracker(hackatimeApi({ all: 7200, withoutAi: 3600 })).fetchFn);
		expect(await hackatimeHoursForShip(shipFrom('hackatime'), MAKER)).toMatchObject({
			state: 'ok',
			tracked: 2,
			aiHours: 1,
			total: 1.3,
			projects: [{ name: 'tubeless', hours: 2 }]
		});
	});

	it('counts everything when none of it is ai coding', async () => {
		vi.stubGlobal('fetch', fakeTracker(hackatimeApi()).fetchFn);
		expect(await hackatimeHoursForShip(shipFrom('hackatime'), MAKER)).toMatchObject({
			tracked: 2,
			aiHours: 0,
			total: 2
		});
	});

	it('asks about the ships projects in the same window as the hours', async () => {
		const tracker = fakeTracker(hackatimeApi({ all: 7200, withoutAi: 3600 }));
		vi.stubGlobal('fetch', tracker.fetchFn);
		await hackatimeHoursForShip(shipFrom('hackatime'), MAKER);

		const [hours, ...stats] = tracker.calls.map((call) => call.url.searchParams);
		expect(stats).toHaveLength(2);
		for (const params of stats) {
			expect(params.get('total_seconds')).toBe('true');
			expect(params.get('filter_by_project')).toBe('tubeless');
			expect(params.get('start_date')).toBe(hours.get('start'));
			expect(params.get('end_date')).toBe(hours.get('end'));
		}
		// no earlier ship and no season start: the year before the ship
		expect(hours.get('start')).toBe('2025-12-06T12:00:00.000Z');
		expect(hours.get('end')).toBe('2026-12-06T12:00:00.000Z');
		expect(stats.map((params) => params.get('no_ai_coding'))).toEqual([null, 'true']);
	});

	it('never takes off more than was tracked', async () => {
		// the stats api says more ai coding than the hours api tracked: all 2 h count as ai coding
		vi.stubGlobal('fetch', fakeTracker(hackatimeApi({ all: 20_000, withoutAi: 0 })).fetchFn);
		expect(await hackatimeHoursForShip(shipFrom('hackatime'), MAKER)).toMatchObject({
			tracked: 2,
			aiHours: 2,
			total: 0.6
		});
	});

	it('gives no hours when hackatime cant say how much was ai coding', async () => {
		vi.stubGlobal(
			'fetch',
			fakeTracker(hackatimeApi(new Response('oops', { status: 500 }))).fetchFn
		);
		expect(await hackatimeHoursForShip(shipFrom('hackatime'), MAKER)).toEqual({
			state: 'unavailable',
			source: 'hackatime'
		});

		vi.stubGlobal('fetch', fakeTracker(hackatimeApi(new Response('', { status: 403 }))).fetchFn);
		expect(await hackatimeHoursForShip(shipFrom('hackatime'), MAKER)).toEqual({
			state: 'private',
			source: 'hackatime'
		});
	});

	it('leaves kairos hours alone', async () => {
		env.KAIROS_API_KEY = KEY;
		const tracker = fakeTracker(hackatimeApi({ all: 7200, withoutAi: 0 }));
		vi.stubGlobal('fetch', tracker.fetchFn);
		expect(await hackatimeHoursForShip(shipFrom('kairos'), MAKER)).toMatchObject({
			state: 'ok',
			source: 'kairos',
			tracked: 2,
			aiHours: 0,
			total: 2
		});
		expect(pathsOf(tracker.calls)).toEqual(['https://kairos.test/projects/details']);
	});
});

describe('the kairos key check at start', () => {
	it('does nothing without a key', async () => {
		const tracker = fakeTracker(json({}, 401));
		expect(await checkKairosKey(tracker.fetchFn)).toBe('no_key');
		expect(tracker.calls).toHaveLength(0);
	});

	it('logs loudly when kairos rejects the key, without logging the key', async () => {
		env.KAIROS_API_KEY = KEY;
		const tracker = fakeTracker(json({ error: 'Unauthorized' }, 401));
		expect(await checkKairosKey(tracker.fetchFn)).toBe('rejected');
		expect(tracker.calls[0].url.origin).toBe('https://kairos.test');
		expect(tracker.calls[0].url.pathname).toMatch(/^\/api\/v1\/users\/lookup_slack_uid\//);
		expect(tracker.calls[0].headers.get('authorization')).toBe(`Bearer ${KEY}`);
		expect(console.error).toHaveBeenCalledTimes(1);
		const logged = String(vi.mocked(console.error).mock.calls[0][0]);
		expect(logged).toContain('KAIROS_API_KEY');
		expect(logged).not.toContain(KEY);
	});

	it('is fine with a working key, and only warns when kairos cant be reached', async () => {
		env.KAIROS_API_KEY = KEY;
		// a working key gets 404 for a slack id nobody has
		expect(await checkKairosKey(fakeTracker(json({ error: 'User not found' }, 404)).fetchFn)).toBe(
			'ok'
		);
		expect(await checkKairosKey(fakeTracker(json({ error: 'oops' }, 502)).fetchFn)).toBe('unknown');
		const offline = fakeTracker(() => Promise.reject(new TypeError('fetch failed')));
		expect(await checkKairosKey(offline.fetchFn)).toBe('unknown');
		expect(console.error).not.toHaveBeenCalled();
		expect(console.warn).toHaveBeenCalledTimes(2);
	});
});
