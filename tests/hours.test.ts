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
function fakeTracker(respond: () => Response | Promise<Response>) {
	const calls: { url: URL; headers: Headers }[] = [];
	const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
		calls.push({ url: new URL(String(input)), headers: new Headers(init?.headers) });
		return respond();
	}) as typeof fetch;
	return { fetchFn, calls };
}

const json =
	(body: unknown, status = 200) =>
	() =>
		new Response(JSON.stringify(body), { status });

const details = { projects: [{ name: 'tubeless', total_seconds: 7200 }] };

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
		const tracker = fakeTracker(json(details));
		vi.stubGlobal('fetch', tracker.fetchFn);

		await hackatimeHoursForShip(shipFrom('hackatime'), linked);
		await hackatimeHoursForShip(shipFrom('kairos'), linked);
		expect(tracker.calls.map((call) => call.url.origin + call.url.pathname)).toEqual([
			'https://hackatime.test/api/v1/users/4242/projects/details',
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
		const tracker = fakeTracker(json(details));
		vi.stubGlobal('fetch', tracker.fetchFn);

		const old = await hackatimeHoursForShip(shipFrom('hackatime'), MAKER);
		expect(old).toMatchObject({ state: 'ok', source: 'hackatime', total: 2 });
		expect(tracker.calls[0].url.origin).toBe('https://hackatime.test');
		expect(tracker.calls[0].headers.has('authorization')).toBe(false);

		const fromKairos = await hackatimeHoursForShip(shipFrom('kairos'), MAKER);
		expect(fromKairos).toMatchObject({ state: 'ok', source: 'kairos', total: 2 });
		expect(tracker.calls[1].url.origin).toBe('https://kairos.test');
		expect(tracker.calls[1].headers.get('authorization')).toBe(`Bearer ${KEY}`);
	});

	it('uses what the site uses now for ships from before the source was saved', async () => {
		const tracker = fakeTracker(json(details));
		vi.stubGlobal('fetch', tracker.fetchFn);
		expect(await hackatimeHoursForShip(shipFrom(null), MAKER)).toMatchObject({
			source: 'hackatime'
		});
		env.KAIROS_API_KEY = KEY;
		expect(await hackatimeHoursForShip(shipFrom(null), MAKER)).toMatchObject({
			source: 'kairos'
		});
		expect(tracker.calls.map((call) => call.url.origin)).toEqual([
			'https://hackatime.test',
			'https://kairos.test'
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
