import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	fetchAiSeconds,
	fetchHackatimeProjects,
	secondsToHours
} from '../src/lib/server/hackatime.ts';

/** a pretend hackatime that gives the same answer every time and remembers what it was asked */
function fakeHackatime(respond: () => Response | Promise<Response>) {
	const calls: { url: URL; init?: RequestInit }[] = [];
	const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
		calls.push({ url: new URL(String(input)), init });
		return respond();
	}) as typeof fetch;
	return { fetchFn, calls };
}

const json =
	(body: unknown, status = 200) =>
	() =>
		new Response(JSON.stringify(body), { status });

const details = {
	projects: [
		{
			name: 'notes-app',
			total_seconds: 7260,
			languages: ['TypeScript', 'Svelte'],
			repo_url: 'https://github.com/example/notes-app',
			total_heartbeats: 812,
			first_heartbeat: '2026-11-01T10:00:00Z',
			last_heartbeat: '2026-12-05T18:30:00Z',
			most_recent_heartbeat: '2026-12-05T18:30:00Z',
			archived: false
		},
		{
			name: 'scratch',
			total_seconds: 300,
			repo_url: null,
			first_heartbeat: null,
			last_heartbeat: null
		}
	]
};

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('fetchHackatimeProjects', () => {
	it('reads time per project and keeps missing values as null', async () => {
		const { fetchFn } = fakeHackatime(json(details));
		expect(await fetchHackatimeProjects('U0123', { fetchFn })).toEqual({
			ok: true,
			projects: [
				{
					name: 'notes-app',
					seconds: 7260,
					repoUrl: 'https://github.com/example/notes-app',
					firstHeartbeat: '2026-11-01T10:00:00Z',
					lastHeartbeat: '2026-12-05T18:30:00Z'
				},
				{
					name: 'scratch',
					seconds: 300,
					repoUrl: null,
					firstHeartbeat: null,
					lastHeartbeat: null
				}
			]
		});
	});

	it('asks for the person, the projects and the time window', async () => {
		const { fetchFn, calls } = fakeHackatime(json(details));
		await fetchHackatimeProjects('ident!abc123', {
			since: new Date('2026-12-01T00:00:00Z'),
			until: new Date('2026-12-31T23:59:59Z'),
			projects: ['notes-app', ' my game ', ''],
			fetchFn
		});

		expect(calls).toHaveLength(1);
		const { url, init } = calls[0];
		expect(url.origin).toBe('https://hackatime.hackclub.com');
		expect(url.pathname).toBe('/api/v1/users/ident!abc123/projects/details');
		expect(url.searchParams.get('projects')).toBe('notes-app,my game');
		expect(url.search).toContain('projects=notes-app%2Cmy+game');
		// the details endpoint reads start and end. since and until would be ignored there
		expect(url.searchParams.get('start')).toBe('2026-12-01T00:00:00.000Z');
		expect(url.searchParams.get('end')).toBe('2026-12-31T23:59:59.000Z');
		expect(url.search).toContain('start=2026-12-01T00%3A00%3A00.000Z');
		expect(url.searchParams.has('since')).toBe(false);
		expect(url.searchParams.has('until')).toBe(false);
		expect(new Headers(init?.headers).get('accept')).toBe('application/json');
		expect(init?.signal).toBeInstanceOf(AbortSignal);
	});

	it('encodes odd identifiers and sends no filters when none are given', async () => {
		const { fetchFn, calls } = fakeHackatime(json(details));
		await fetchHackatimeProjects('some one/../admin', {
			fetchFn,
			baseUrl: 'http://localhost:3000/'
		});
		expect(String(calls[0].url)).toBe(
			'http://localhost:3000/api/v1/users/some%20one%2F..%2Fadmin/projects/details'
		);
	});

	it('finds nothing for an empty project list or identifier, without asking', async () => {
		const { fetchFn, calls } = fakeHackatime(json(details));
		expect(await fetchHackatimeProjects('U0123', { projects: [' '], fetchFn })).toEqual({
			ok: true,
			projects: []
		});
		expect(await fetchHackatimeProjects('  ', { fetchFn })).toEqual({
			ok: false,
			reason: 'not_found'
		});
		expect(calls).toHaveLength(0);
	});

	it('tells a missing person (404) from private stats (403)', async () => {
		const missing = fakeHackatime(json({ error: 'User not found' }, 404));
		expect(await fetchHackatimeProjects('U0123', { fetchFn: missing.fetchFn })).toEqual({
			ok: false,
			reason: 'not_found'
		});
		const hidden = fakeHackatime(json({ error: 'user has disabled public stats' }, 403));
		expect(await fetchHackatimeProjects('U0123', { fetchFn: hidden.fetchFn })).toEqual({
			ok: false,
			reason: 'private'
		});
	});

	it('says unavailable when hackatime is down, slow or sends junk', async () => {
		const answers: (() => Response | Promise<Response>)[] = [
			json({ error: 'oops' }, 500),
			json({ error: 'slow down' }, 429),
			() => new Response('<html>down for maintenance</html>', { status: 200 }),
			json({ projects: [{ name: 'notes-app' }] }),
			json({ projects: 'none' }),
			json(null),
			() => Promise.reject(new TypeError('fetch failed')),
			() => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'))
		];
		for (const answer of answers) {
			const { fetchFn } = fakeHackatime(answer);
			expect(await fetchHackatimeProjects('U0123', { fetchFn })).toEqual({
				ok: false,
				reason: 'unavailable'
			});
		}
		expect(console.warn).toHaveBeenCalledWith('hackatime lookup failed:', 500);
	});

	it('does not throw on a bad date', async () => {
		const { fetchFn, calls } = fakeHackatime(json(details));
		expect(await fetchHackatimeProjects('U0123', { since: new Date('nope'), fetchFn })).toEqual({
			ok: false,
			reason: 'unavailable'
		});
		expect(calls).toHaveLength(0);
	});

	it('gives up after 10 seconds', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');
		await fetchHackatimeProjects('U0123', { fetchFn: fakeHackatime(json(details)).fetchFn });
		expect(timeout).toHaveBeenCalledWith(10_000);
	});
});

describe('reading from kairos', () => {
	it('sends the key as a bearer token, and nothing without one', async () => {
		const kairos = fakeHackatime(json(details));
		await fetchHackatimeProjects('U0123', {
			fetchFn: kairos.fetchFn,
			baseUrl: 'https://kairos.test',
			apiKey: 'kp_test_not_a_real_key'
		});
		expect(kairos.calls[0].url.origin).toBe('https://kairos.test');
		expect(new Headers(kairos.calls[0].init?.headers).get('authorization')).toBe(
			'Bearer kp_test_not_a_real_key'
		);

		const hackatime = fakeHackatime(json(details));
		await fetchHackatimeProjects('U0123', { fetchFn: hackatime.fetchFn });
		expect(new Headers(hackatime.calls[0].init?.headers).has('authorization')).toBe(false);
	});

	it('says why kairos left out their hackatime time, without changing the hours', async () => {
		const gaps: [unknown, string | undefined][] = [
			[{ hackatime: 'private' }, 'private'],
			[{ hackatime: 'unreachable' }, 'unreachable'],
			[{ hackatime: 'no_slack_id' }, 'no_slack_id'],
			[{ hackatime: 'category_filter' }, 'unknown'],
			[{ hackatime: 'something new' }, 'unknown'],
			// added, or they dont use hackatime: nothing is missing
			[{ hackatime: 'ok' }, undefined],
			[{ hackatime: 'not_found' }, undefined],
			// hackatime itself sends no kairos part, and a broken one is ignored
			[undefined, undefined],
			['private', undefined]
		];
		for (const [kairos, gap] of gaps) {
			const { fetchFn } = fakeHackatime(json({ ...details, kairos }));
			const result = await fetchHackatimeProjects('U0123', { fetchFn });
			expect(result.ok).toBe(true);
			if (!result.ok) continue;
			expect(result.hackatimeGap).toBe(gap);
			expect(result.projects.map((project) => project.seconds)).toEqual([7260, 300]);
		}
	});
});

describe('fetchAiSeconds', () => {
	const window = {
		since: new Date('2026-11-01T00:00:00Z'),
		until: new Date('2026-12-06T12:00:00Z')
	};

	/** a pretend stats api: all the time, or without ai coding when asked */
	function fakeStats(all: number | Response, withoutAi: number | Response) {
		const calls: URL[] = [];
		const answer = (value: number | Response) =>
			value instanceof Response
				? value.clone()
				: new Response(JSON.stringify({ total_seconds: value }));
		const fetchFn = (async (input: string | URL | Request) => {
			const url = new URL(String(input));
			calls.push(url);
			return answer(url.searchParams.get('no_ai_coding') === 'true' ? withoutAi : all);
		}) as typeof fetch;
		return { fetchFn, calls };
	}

	it('asks for the total with and without ai coding, and gives the difference', async () => {
		const stats = fakeStats(9000, 5400);
		const result = await fetchAiSeconds('U0123', {
			projects: ['notes-app', ' scratch '],
			...window,
			fetchFn: stats.fetchFn,
			baseUrl: 'https://hackatime.test/'
		});
		expect(result).toEqual({ ok: true, aiSeconds: 3600 });
		expect(stats.calls).toHaveLength(2);
		for (const url of stats.calls) {
			expect(`${url.origin}${url.pathname}`).toBe(
				'https://hackatime.test/api/v1/users/U0123/stats'
			);
			expect(url.searchParams.get('total_seconds')).toBe('true');
			expect(url.searchParams.get('filter_by_project')).toBe('notes-app,scratch');
			expect(url.searchParams.get('start_date')).toBe('2026-11-01T00:00:00.000Z');
			expect(url.searchParams.get('end_date')).toBe('2026-12-06T12:00:00.000Z');
		}
		expect(stats.calls.map((url) => url.searchParams.get('no_ai_coding')).sort()).toEqual(
			['true', null].sort()
		);
	});

	it('never says less than no ai coding', async () => {
		const stats = fakeStats(3000, 3600);
		expect(
			await fetchAiSeconds('U0123', { projects: ['notes-app'], ...window, fetchFn: stats.fetchFn })
		).toEqual({ ok: true, aiSeconds: 0 });
	});

	it('asks nothing for no projects or nobody', async () => {
		const stats = fakeStats(1, 1);
		expect(
			await fetchAiSeconds('U0123', { projects: [' '], ...window, fetchFn: stats.fetchFn })
		).toEqual({ ok: true, aiSeconds: 0 });
		expect(
			await fetchAiSeconds('  ', { projects: ['notes-app'], ...window, fetchFn: stats.fetchFn })
		).toEqual({ ok: false, reason: 'not_found' });
		expect(stats.calls).toHaveLength(0);
	});

	it('says why when hackatime doesnt give both totals', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const ask = (all: number | Response, withoutAi: number | Response) =>
			fetchAiSeconds('U0123', {
				projects: ['notes-app'],
				...window,
				fetchFn: fakeStats(all, withoutAi).fetchFn
			});
		expect(await ask(new Response('', { status: 404 }), 10)).toEqual({
			ok: false,
			reason: 'not_found'
		});
		expect(await ask(10, new Response('', { status: 403 }))).toEqual({
			ok: false,
			reason: 'private'
		});
		expect(await ask(new Response('down', { status: 502 }), 10)).toEqual({
			ok: false,
			reason: 'unavailable'
		});
		expect(await ask(10, new Response('{"total": 5}'))).toEqual({
			ok: false,
			reason: 'unavailable'
		});
		const offline = (async () => {
			throw new Error('offline');
		}) as typeof fetch;
		expect(
			await fetchAiSeconds('U0123', { projects: ['notes-app'], ...window, fetchFn: offline })
		).toEqual({ ok: false, reason: 'unavailable' });
	});
});

describe('secondsToHours', () => {
	it('rounds down to a tenth of an hour', () => {
		expect(secondsToHours(0)).toBe(0);
		expect(secondsToHours(359)).toBe(0);
		expect(secondsToHours(360)).toBe(0.1);
		expect(secondsToHours(1080)).toBe(0.3);
		expect(secondsToHours(3599)).toBe(0.9);
		expect(secondsToHours(3600)).toBe(1);
		expect(secondsToHours(7260)).toBe(2);
		expect(secondsToHours(5399.9)).toBe(1.4);
		expect(secondsToHours(5400)).toBe(1.5);
		expect(secondsToHours(100 * 3600 + 359)).toBe(100);
	});

	it('never goes below zero or returns NaN', () => {
		expect(secondsToHours(-500)).toBe(0);
		expect(secondsToHours(Number.NaN)).toBe(0);
		expect(secondsToHours(Number.POSITIVE_INFINITY)).toBe(0);
	});
});
