import { json } from '@sveltejs/kit';
import { requireApiStaff } from '#lib/server/publicApi.ts';
import { loadFulfillmentQueue } from '#lib/server/shop.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, setHeaders }) => {
	const auth = await requireApiStaff(request, 'fulfillment');
	if (!auth.ok) return auth.response;

	const { waiting, done } = await loadFulfillmentQueue();
	setHeaders({ 'cache-control': 'private, no-store' });
	return json({
		counts: {
			waiting: waiting.length,
			recentDone: done.length
		},
		waiting: waiting.map((o) => ({
			id: o.id,
			orderKind: o.orderKind,
			status: o.status,
			region: o.region,
			quantity: o.quantity,
			totalRolls: Number(o.totalRolls),
			itemName: o.shopItem?.name ?? null,
			projectName: o.project?.name ?? null,
			requestedAt: o.requestedAt.toISOString()
		}))
	});
};
