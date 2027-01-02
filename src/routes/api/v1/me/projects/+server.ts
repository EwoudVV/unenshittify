import { json } from '@sveltejs/kit';
import { getPrisma } from '#lib/server/prisma.ts';
import { requireApiUser } from '#lib/server/publicApi.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, setHeaders }) => {
	const auth = await requireApiUser(request);
	if (!auth.ok) return auth.response;

	const projects = await getPrisma().project.findMany({
		where: { userId: auth.user.id, deletedAt: null },
		orderBy: { createdAt: 'desc' },
		select: {
			id: true,
			name: true,
			kind: true,
			tier: true,
			repoUrl: true,
			demoUrl: true,
			trackedSeconds: true,
			createdAt: true,
			updatedAt: true,
			ships: {
				orderBy: { createdAt: 'desc' },
				take: 1,
				select: { id: true, status: true, approvedHours: true, createdAt: true, reviewedAt: true }
			}
		}
	});

	setHeaders({ 'cache-control': 'private, no-store' });
	return json({
		projects: projects.map((p) => ({
			id: p.id,
			name: p.name,
			kind: p.kind,
			tier: p.tier,
			repoUrl: p.repoUrl,
			demoUrl: p.demoUrl,
			trackedHours: Math.round((p.trackedSeconds / 3600) * 10) / 10,
			latestShip: p.ships[0]
				? {
						id: p.ships[0].id,
						status: p.ships[0].status,
						approvedHours:
							p.ships[0].approvedHours !== null ? Number(p.ships[0].approvedHours) : null,
						createdAt: p.ships[0].createdAt.toISOString(),
						reviewedAt: p.ships[0].reviewedAt ? p.ships[0].reviewedAt.toISOString() : null
					}
				: null,
			createdAt: p.createdAt.toISOString(),
			updatedAt: p.updatedAt.toISOString()
		}))
	});
};
