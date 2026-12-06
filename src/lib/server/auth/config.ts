import { DATABASE_URL, HCA_CLIENT_ID, HCA_CLIENT_SECRET, HCA_URL } from '$app/env/private';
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
