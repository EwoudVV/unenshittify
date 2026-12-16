import { json } from '@sveltejs/kit';
import { hasDatabase } from '#lib/server/auth/config.ts';
import { emptyRsvpStats, getRsvpStats } from '#lib/server/rsvps.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	if (!hasDatabase()) {
		return json(emptyRsvpStats(), { headers: { 'cache-control': 'no-store' } });
	}
	try {
		const stats = await getRsvpStats();
		return json(stats, { headers: { 'cache-control': 'no-store' } });
	} catch {
		return json(emptyRsvpStats(), { headers: { 'cache-control': 'no-store' } });
	}
};
