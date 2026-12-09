import { HACKATIME_URL, KAIROS_API_KEY, KAIROS_URL } from '$app/env/private';

/**
 * where software hours come from. hackatime, unless the kairos program key is set: then kairos,
 * which answers hackatimes api for everyone and adds kairos time for the people who use it
 */
export type HoursSource = 'kairos' | 'hackatime';

export interface Tracker {
	source: HoursSource;
	baseUrl: string;
	/** only ever set for kairos, and then always with the kairos url */
	apiKey?: string;
}

function hackatimeTracker(): Tracker {
	return {
		source: 'hackatime',
		baseUrl: HACKATIME_URL ?? (process.env.HACKATIME_URL || 'https://hackatime.hackclub.com')
	};
}

/** the only place that reads the kairos key, so it cant end up anywhere but the kairos url */
function kairosTracker(): Tracker | null {
	const apiKey = (KAIROS_API_KEY ?? process.env.KAIROS_API_KEY)?.trim();
	if (!apiKey) return null;
	return {
		source: 'kairos',
		baseUrl: KAIROS_URL ?? (process.env.KAIROS_URL || 'https://kairos.hackclub.com'),
		apiKey
	};
}

/** where hours come from right now: kairos when this server has its key, otherwise hackatime */
export function currentTracker(): Tracker {
	return kairosTracker() ?? hackatimeTracker();
}

/** a ship reads hours from the source it was shipped with. older ships use the current one */
export function shipHoursSource(saved: string | null): HoursSource {
	return saved === 'kairos' || saved === 'hackatime' ? saved : currentTracker().source;
}

/** where to read a sources hours. null when its kairos but this server has no key */
export function trackerFor(source: HoursSource): Tracker | null {
	return source === 'kairos' ? kairosTracker() : hackatimeTracker();
}

/**
 * who to ask a source about. kairos only knows people by slack id. hackatime also knows its own
 * id, which is exact once someone linked their account, so that goes first there
 */
export function trackerIdFor(
	source: HoursSource,
	person: { slackId: string | null; hackatimeId: string | null }
): string | null {
	return source === 'kairos' ? person.slackId : (person.hackatimeId ?? person.slackId);
}

/** a slack id nobody has. kairos answers a lookup for it with 404, but only to a working key */
const NOBODY = 'U0000000000';

/**
 * checks the kairos key once, when the server starts. kairos treats a key it doesnt know like no
 * key at all, so a wrong or revoked one would go unnoticed: people without kairos would show as
 * not found, and nobody would get their hackatime time added. lookup_slack_uid only answers a
 * working program key, anything else gets a 401. never throws, gives up after 5 seconds
 */
export async function checkKairosKey(
	fetchFn: typeof fetch = fetch
): Promise<'ok' | 'rejected' | 'unknown' | 'no_key'> {
	const kairos = kairosTracker();
	if (!kairos?.apiKey) return 'no_key';
	try {
		const url = `${kairos.baseUrl.replace(/\/+$/, '')}/api/v1/users/lookup_slack_uid/${NOBODY}`;
		const res = await fetchFn(url, {
			headers: { accept: 'application/json', authorization: `Bearer ${kairos.apiKey}` },
			signal: AbortSignal.timeout(5_000)
		});
		if (res.status === 401) {
			console.error(
				'KAIROS_API_KEY was rejected by kairos (401). until its fixed, kairos treats the site like it has no key: people without kairos show as not found, and nobody gets their hackatime time added. set a working kairos program key and restart.'
			);
			return 'rejected';
		}
		if (res.ok || res.status === 404) return 'ok';
		console.warn('couldnt check the kairos key:', res.status);
		return 'unknown';
	} catch (err) {
		console.warn('couldnt check the kairos key:', err instanceof Error ? err.message : err);
		return 'unknown';
	}
}
