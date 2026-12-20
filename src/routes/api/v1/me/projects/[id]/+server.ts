import { json } from '@sveltejs/kit';
import { getPrisma } from '#lib/server/prisma.ts';
import { requireApiUser } from '#lib/server/publicApi.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, params, setHeaders }) => {
	const auth = await requireApiUser(request);
	if (!auth.ok) return auth.response;

	const id = Number.parseInt(params.id, 10);
	if (!Number.isFinite(id) || id <= 0) {
		return json({ error: 'Invalid project ID' }, { status: 400 });
	}

	const project = await getPrisma().project.findFirst({
		where: { id, userId: auth.user.id, deletedAt: null },
		select: {
			id: true,
			name: true,
			description: true,
			kind: true,
			tier: true,
			coverImageUrl: true,
			repoUrl: true,
			demoUrl: true,
			trackedSeconds: true,
			createdAt: true,
			updatedAt: true,
			ships: {
				orderBy: { createdAt: 'desc' },
				select: {
					id: true,
					status: true,
					shipType: true,
					demoUrl: true,
					approvedHours: true,
					claimedHours: true,
					noteToMaker: true,
					createdAt: true,
					reviewedAt: true
				}
			}
		}
	});

	if (!project) {
		return json({ error: 'Not found' }, { status: 404 });
	}

	setHeaders({ 'cache-control': 'private, no-store' });
	return json({
		id: project.id,
		name: project.name,
		description: project.description,
		kind: project.kind,
		tier: project.tier,
		coverImageUrl: project.coverImageUrl,
		repoUrl: project.repoUrl,
		demoUrl: project.demoUrl,
		trackedHours: Math.round((project.trackedSeconds / 3600) * 10) / 10,
		ships: project.ships.map((s) => ({
			id: s.id,
			status: s.status,
			shipType: s.shipType,
			demoUrl: s.demoUrl,
			approvedHours: s.approvedHours !== null ? Number(s.approvedHours) : null,
			claimedHours: s.claimedHours !== null ? Number(s.claimedHours) : null,
			noteToMaker: s.noteToMaker,
			createdAt: s.createdAt.toISOString(),
			reviewedAt: s.reviewedAt ? s.reviewedAt.toISOString() : null
		})),
		createdAt: project.createdAt.toISOString(),
		updatedAt: project.updatedAt.toISOString()
	});
};
