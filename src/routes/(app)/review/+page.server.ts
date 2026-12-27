import { requireStaff } from '#lib/server/access.ts';
import { CLAIM_MINUTES, loadQueue, queueStats } from '#lib/server/review.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { access } = await requireStaff(locals, 'quickCheck');
	const [ships, stats] = await Promise.all([loadQueue(), queueStats()]);

	const now = Date.now();
	const rows = ships.map((ship) => {
		const fresh = ship.claim && now - ship.claim.lastSeenAt.getTime() < CLAIM_MINUTES * 60_000;
		return {
			id: ship.id,
			project: ship.project.name,
			kind: ship.project.kind,
			stage: ship.shipType,
			maker: ship.project.user.firstName,
			hidden: ship.project.isHidden,
			createdAt: ship.createdAt.toISOString(),
			firstPassDone: ship.reviewedAt !== null && ship.secondPassReviewedAt === null,
			claimedBy: fresh ? ship.claim!.user.firstName || 'someone' : null
		};
	});

	return {
		quickCheck: rows.filter((row) => !row.firstPassDone),
		ready: rows.filter((row) => row.firstPassDone),
		canReview: access.review,
		stats: {
			waiting: stats.waiting,
			oldest: stats.oldest?.toISOString() ?? null,
			reviewed: stats.reviewed,
			approvalRate: stats.approvalRate,
			averageHours: stats.averageHours
		},
		done: url.searchParams.get('done')
	};
};
