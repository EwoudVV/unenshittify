import { error, json } from '@sveltejs/kit';
import { runPreflightChecks } from '#lib/server/preflight.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { getOwnedProject } from '#lib/server/projects.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params, url }) => {
	const user = locals.user;
	if (!user) throw error(401, 'unauthorized');

	const projectId = Number(params.id);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) throw error(404, 'Not found');

	const project = await getOwnedProject(user.id, projectId);
	if (!project) throw error(404, 'Not found');

	const journals = await getPrisma().journalEntry.findMany({
		where: { projectId: project.id, userId: user.id },
		orderBy: { loggedAt: 'desc' },
		take: 20,
		select: { id: true, title: true, content: true, loggedAt: true }
	});

	const report = await runPreflightChecks(
		{
			id: project.id,
			name: project.name,
			description: project.description,
			kind: project.kind,
			repoUrl: project.repoUrl,
			demoUrl: project.demoUrl,
			coverImageUrl: project.coverImageUrl,
			whatGotWorse: project.whatGotWorse
		},
		journals,
		{ bypassCache: url.searchParams.get('refresh') === '1' }
	);

	return json(report);
};
