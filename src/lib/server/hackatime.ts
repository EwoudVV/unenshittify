import { z } from 'zod';

/**
 * reads someone's coding time from hackatime (hackatime.hackclub.com), or from kairos
 * (kairos.hackclub.com), which answers the same api. hackatime's stats api is public, so it needs
 * no key, but people can turn public stats off. kairos needs a program key, sent as a bearer
 * token. hours.ts picks which one, and only ever gives the key with the kairos url
 */

const BASE_URL = 'https://hackatime.hackclub.com';
const TIMEOUT_MS = 10_000;

export interface HackatimeProject {
	name: string;
	seconds: number;
	repoUrl: string | null;
	/** utc time like 2026-01-02T03:04:05Z */
	firstHeartbeat: string | null;
	lastHeartbeat: string | null;
}

/**
 * why kairos answered without someone's hackatime time: their hackatime stats are private,
 * hackatime didnt answer kairos, the kairos account it found has no slack id, or a reason we
 * dont know yet. their kairos time still counts, this only says some time may be missing
 */
export type HackatimeGap = 'private' | 'unreachable' | 'no_slack_id' | 'unknown';

export type HackatimeResult =
	| { ok: true; projects: HackatimeProject[]; hackatimeGap?: HackatimeGap }
	| { ok: false; reason: 'not_found' | 'private' | 'unavailable' };

/** hackatime sends more (languages, total_heartbeats, archived). these are the parts we use */
const detailsSchema = z.object({
	projects: z.array(
		z.object({
			name: z.string(),
			total_seconds: z.number(),
			repo_url: z.string().nullish(),
			first_heartbeat: z.string().nullish(),
			last_heartbeat: z.string().nullish()
		})
	),
	// only kairos sends this, saying if it could add their hackatime time. a broken one is ignored
	kairos: z
		.object({ hackatime: z.string().optional() })
		.optional()
		.catch(() => undefined)
});

/** kairos says ok when it added their hackatime time, and not_found when they have none */
function hackatimeGap(status: string | undefined): HackatimeGap | undefined {
	if (status === undefined || status === 'ok' || status === 'not_found') return undefined;
	if (status === 'private' || status === 'unreachable' || status === 'no_slack_id') return status;
	return 'unknown';
}

/**
 * time per project for one person. identifier can be a slack id (U...), a hack club auth id
 * (ident!...), a hackatime username or a numeric id. never throws
 */
export async function fetchHackatimeProjects(
	identifier: string,
	opts: {
		since?: Date;
		until?: Date;
		/** only these projects. an empty list finds nothing */
		projects?: string[];
		fetchFn?: typeof fetch;
		baseUrl?: string;
		apiKey?: string;
	} = {}
): Promise<HackatimeResult> {
	const { since, until, projects, fetchFn = fetch, baseUrl = BASE_URL, apiKey } = opts;
	const id = identifier.trim();
	if (!id) return { ok: false, reason: 'not_found' };
	const names = projects?.map((name) => name.trim()).filter(Boolean);
	// hackatime would read an empty list as every project
	if (names && names.length === 0) return { ok: true, projects: [] };

	try {
		const url = new URL(
			`${baseUrl.replace(/\/+$/, '')}/api/v1/users/${encodeURIComponent(id)}/projects/details`
		);
		if (names) url.searchParams.set('projects', names.join(','));
		// this endpoint counts time between start and end. its since and until only change which
		// projects the plain /projects list shows. with no start, hackatime counts the last year
		if (since) url.searchParams.set('start', since.toISOString());
		if (until) url.searchParams.set('end', until.toISOString());

		const res = await fetchFn(url.toString(), {
			headers: {
				accept: 'application/json',
				...(apiKey ? { authorization: `Bearer ${apiKey}` } : {})
			},
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (res.status === 404) return { ok: false, reason: 'not_found' };
		if (res.status === 403) return { ok: false, reason: 'private' };
		if (!res.ok) {
			console.warn('hackatime lookup failed:', res.status);
			return { ok: false, reason: 'unavailable' };
		}
		const parsed = detailsSchema.safeParse(await res.json().catch(() => null));
		if (!parsed.success) {
			console.warn('hackatime sent unexpected json');
			return { ok: false, reason: 'unavailable' };
		}
		const gap = hackatimeGap(parsed.data.kairos?.hackatime);
		return {
			ok: true,
			projects: parsed.data.projects.map((project) => ({
				name: project.name,
				seconds: project.total_seconds,
				repoUrl: project.repo_url ?? null,
				firstHeartbeat: project.first_heartbeat ?? null,
				lastHeartbeat: project.last_heartbeat ?? null
			})),
			...(gap ? { hackatimeGap: gap } : {})
		};
	} catch (err) {
		// offline, timed out, or a bad date in since / until
		console.warn('hackatime lookup failed:', err instanceof Error ? err.message : err);
		return { ok: false, reason: 'unavailable' };
	}
}

export type AiTimeResult =
	{ ok: true; aiSeconds: number } | { ok: false; reason: 'not_found' | 'private' | 'unavailable' };

const totalSchema = z.object({ total_seconds: z.number() });

/**
 * how much of someones time on these projects hackatime tagged as ai coding, between since and
 * until. hackatimes hours count ai coding in full (its only discount is on the leaderboard), so
 * this asks its stats api twice, once for all the time and once without ai coding, and takes the
 * difference. hackatime only: kairos already leaves out time an ai agent runs on its own. never
 * throws
 */
export async function fetchAiSeconds(
	identifier: string,
	opts: {
		projects: string[];
		since: Date;
		until: Date;
		fetchFn?: typeof fetch;
		baseUrl?: string;
	}
): Promise<AiTimeResult> {
	const { since, until, fetchFn = fetch, baseUrl = BASE_URL } = opts;
	const id = identifier.trim();
	if (!id) return { ok: false, reason: 'not_found' };
	const names = opts.projects.map((name) => name.trim()).filter(Boolean);
	// hackatime would read an empty list as every project
	if (names.length === 0) return { ok: true, aiSeconds: 0 };

	const totalFor = async (withoutAi: boolean): Promise<number | AiTimeResult> => {
		const url = new URL(
			`${baseUrl.replace(/\/+$/, '')}/api/v1/users/${encodeURIComponent(id)}/stats`
		);
		url.searchParams.set('total_seconds', 'true');
		url.searchParams.set('filter_by_project', names.join(','));
		// this endpoint calls them start_date and end_date, and takes full times
		url.searchParams.set('start_date', since.toISOString());
		url.searchParams.set('end_date', until.toISOString());
		if (withoutAi) url.searchParams.set('no_ai_coding', 'true');

		const res = await fetchFn(url.toString(), {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (res.status === 404) return { ok: false, reason: 'not_found' };
		if (res.status === 403) return { ok: false, reason: 'private' };
		if (!res.ok) {
			console.warn('hackatime ai time lookup failed:', res.status);
			return { ok: false, reason: 'unavailable' };
		}
		const parsed = totalSchema.safeParse(await res.json().catch(() => null));
		if (!parsed.success) {
			console.warn('hackatime sent unexpected json for ai time');
			return { ok: false, reason: 'unavailable' };
		}
		return parsed.data.total_seconds;
	};

	try {
		const [all, withoutAi] = await Promise.all([totalFor(false), totalFor(true)]);
		if (typeof all !== 'number') return all;
		if (typeof withoutAi !== 'number') return withoutAi;
		return { ok: true, aiSeconds: Math.max(0, all - withoutAi) };
	} catch (err) {
		// offline or timed out
		console.warn('hackatime ai time lookup failed:', err instanceof Error ? err.message : err);
		return { ok: false, reason: 'unavailable' };
	}
}

/** hours with one decimal, always rounded down so nobody gets time they didn't log */
export function secondsToHours(seconds: number): number {
	if (!Number.isFinite(seconds) || seconds <= 0) return 0;
	// count whole 6 minute blocks first, so float maths can't push it up
	return Math.floor(seconds / 360) / 10;
}
