import { json } from '@sveltejs/kit';
import { getPrisma } from '#lib/server/prisma.ts';
import { requireApiUser } from '#lib/server/publicApi.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, setHeaders }) => {
	const auth = await requireApiUser(request);
	if (!auth.ok) return auth.response;

	const orders = await getPrisma().shopOrder.findMany({
		where: { userId: auth.user.id },
		orderBy: { requestedAt: 'desc' },
		select: {
			id: true,
			orderKind: true,
			status: true,
			region: true,
			quantity: true,
			totalRolls: true,
			approvedAmountUsd: true,
			trackingUrl: true,
			requestedAt: true,
			updatedAt: true,
			shopItem: { select: { name: true, kind: true } },
			project: { select: { id: true, name: true } }
		}
	});

	setHeaders({ 'cache-control': 'private, no-store' });
	return json({
		orders: orders.map((o) => ({
			id: o.id,
			orderKind: o.orderKind,
			status: o.status,
			region: o.region,
			quantity: o.quantity,
			totalRolls: Number(o.totalRolls),
			approvedAmountUsd: o.approvedAmountUsd !== null ? Number(o.approvedAmountUsd) : null,
			trackingUrl: o.trackingUrl,
			item: o.shopItem,
			project: o.project,
			requestedAt: o.requestedAt.toISOString(),
			updatedAt: o.updatedAt.toISOString()
		}))
	});
};
