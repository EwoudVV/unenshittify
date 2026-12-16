import { error } from '@sveltejs/kit';
import { getPrisma } from '#lib/server/prisma.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const projectId = Number(params.id);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) {
		error(404, 'Not found');
	}

	const prisma = getPrisma();
	const project = await prisma.project.findFirst({
		where: { id: projectId, deletedAt: null },
		select: {
			id: true,
			userId: true,
			name: true,
			kind: true,
			description: true,
			repoUrl: true,
			isHidden: true,
			user: { select: { firstName: true, lastName: true } }
		}
	});
	if (!project) {
		error(404, 'Not found');
	}

	const journals = await prisma.journalEntry.findMany({
		where: { projectId: project.id },
		orderBy: { loggedAt: 'desc' },
		select: {
			id: true,
			title: true,
			content: true,
			timeLogged: true,
			lapseUrl: true,
			loggedAt: true
		}
	});

	const totalHours = journals.reduce((sum, j) => sum + Number(j.timeLogged), 0);

	return {
		isOwner: locals.user?.id === project.userId,
		project: {
			id: project.id,
			name: project.name,
			kind: project.kind,
			description: project.description,
			repoUrl: project.repoUrl,
			maker: `${project.user.firstName} ${project.user.lastName}`.trim()
		},
		totalHours: Math.round(totalHours * 10) / 10,
		journals: journals.map((j) => ({
			id: j.id,
			title: j.title,
			content: j.content,
			timeLogged: Number(j.timeLogged),
			lapseUrls: j.lapseUrl ? j.lapseUrl.split(',').map((s) => s.trim()).filter(Boolean) : [],
			loggedAt: j.loggedAt.toISOString()
		}))
	};
};
