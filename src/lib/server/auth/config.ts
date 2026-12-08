import {
	DATABASE_URL,
	HACKATIME_CLIENT_ID,
	HACKATIME_CLIENT_SECRET,
	HACKATIME_URL,
	HCA_CLIENT_ID,
	HCA_CLIENT_SECRET,
	HCA_URL
} from '$app/env/private';
import type { HackatimeOAuthConfig } from '../hackatime.ts';
import type { HcaConfig } from './hca.ts';

/** null until the hca app and the database are set up, and then login stays off */
export function getHcaConfig(): HcaConfig | null {
	const clientId = HCA_CLIENT_ID ?? process.env.HCA_CLIENT_ID;
	const clientSecret = HCA_CLIENT_SECRET ?? process.env.HCA_CLIENT_SECRET;
	const hasDb = Boolean(DATABASE_URL ?? process.env.DATABASE_URL);
	if (!clientId || !clientSecret || !hasDb) return null;
	return {
		baseUrl: HCA_URL ?? (process.env.HCA_URL || 'https://auth.hackclub.com').replace(/\/+$/, ''),
		clientId,
		clientSecret
	};
}

export function hasDatabase(): boolean {
	return Boolean(DATABASE_URL ?? process.env.DATABASE_URL);
}

/** null until the hackatime oauth app is set up, and then linking stays off */
export function getHackatimeConfig(): HackatimeOAuthConfig | null {
	const clientId = HACKATIME_CLIENT_ID ?? process.env.HACKATIME_CLIENT_ID;
	const clientSecret = HACKATIME_CLIENT_SECRET ?? process.env.HACKATIME_CLIENT_SECRET;
	if (!clientId || !clientSecret || !hasDatabase()) return null;
	return {
		baseUrl:
			HACKATIME_URL ??
			(process.env.HACKATIME_URL || 'https://hackatime.hackclub.com').replace(/\/+$/, ''),
		clientId,
		clientSecret
	};
}
