import { json } from '@sveltejs/kit';
import { checkRateLimit, clientIpFromRequest } from '#lib/server/publicApi.ts';
import { loadActiveCatalog } from '#lib/server/shop.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, getClientAddress, setHeaders }) => {
	const ip = clientIpFromRequest(request, getClientAddress);
	const rl = checkRateLimit(`pub:shop:${ip}`, 30);
	if (!rl.ok) {
		return json(
			{ error: 'Rate limit exceeded' },
			{ status: 429, headers: { 'retry-after': String(rl.retryAfterSec) } }
		);
	}

	const items = await loadActiveCatalog();
	setHeaders({ 'cache-control': 'public, max-age=60, stale-while-revalidate=120' });
	return json({
		items: items.map((item) => ({
			id: item.id,
			name: item.name,
			description: item.description,
			imageUrl: item.imageUrl,
			kind: item.kind,
			prices: item.prices,
			options: item.options
		}))
	});
};
