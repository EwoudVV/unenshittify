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
