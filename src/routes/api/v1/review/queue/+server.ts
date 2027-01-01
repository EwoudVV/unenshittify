import { json } from '@sveltejs/kit';
import { requireApiStaff } from '#lib/server/publicApi.ts';
import { loadQueue, queueStats } from '#lib/server/review.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, setHeaders }) => {
	const auth = await requireApiStaff(request, 'quickCheck');
	if (!auth.ok) return auth.response;

	const [ships, stats] = await Promise.all([loadQueue(), queueStats()]);
	setHeaders({ 'cache-control': 'private, no-store' });
	return json({
		stats: {
			waiting: stats.waiting,
			oldest: stats.oldest ? stats.oldest.toISOString() : null,
			reviewed30d: stats.reviewed,
			approvalRate: stats.approvalRate,
			averageHours: stats.averageHours
		},
		queue: ships.map((ship) => ({
			id: ship.id,
			shipType: ship.shipType,
			status: 'pending' as const,
			projectId: ship.project.id,
			projectName: ship.project.name,
			projectKind: ship.project.kind,
			createdAt: ship.createdAt.toISOString(),
			claimedBy: ship.claim?.user.firstName ?? null
		}))
	});
};
