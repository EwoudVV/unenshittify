import { json } from '@sveltejs/kit';
import {
	checkRateLimit,
	clientIpFromRequest,
	getPublicReviewTimeStats
} from '#lib/server/publicApi.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, getClientAddress, setHeaders }) => {
	const ip = clientIpFromRequest(request, getClientAddress);
	const rl = checkRateLimit(`pub:stats:${ip}`, 30);
	if (!rl.ok) {
		return json(
			{ error: 'Rate limit exceeded' },
			{ status: 429, headers: { 'retry-after': String(rl.retryAfterSec) } }
		);
	}

	const stats = await getPublicReviewTimeStats();
	setHeaders({ 'cache-control': 'public, max-age=60, stale-while-revalidate=120' });
	return json(stats);
};
