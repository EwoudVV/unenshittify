import { json } from '@sveltejs/kit';
import { getPrisma } from '#lib/server/prisma.ts';
import { getPublicReviewTimeStats, requireApiStaff } from '#lib/server/publicApi.ts';
import { getRsvpStats } from '#lib/server/rsvps.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, setHeaders }) => {
	const auth = await requireApiStaff(request, 'admin');
	if (!auth.ok) return auth.response;

	const prisma = getPrisma();
	const [users, projects, pendingShips, pendingOrders, rsvps, reviewTime] = await Promise.all([
		prisma.user.count(),
		prisma.project.count({ where: { deletedAt: null } }),
		prisma.ship.count({ where: { status: 'pending', project: { isHidden: false, deletedAt: null } } }),
		prisma.shopOrder.count({ where: { status: 'pending' } }),
		getRsvpStats(),
		getPublicReviewTimeStats()
	]);

	setHeaders({ 'cache-control': 'private, no-store' });
	return json({
		users,
		projects,
		pendingShips,
		pendingOrders,
		rsvps: { total: rsvps.total, today: rsvps.todayCount },
		reviewTime: {
			medianHours: reviewTime.medianReviewHours,
			averageHours: reviewTime.averageReviewHours
		}
	});
};
