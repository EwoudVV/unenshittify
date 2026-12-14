import { GITHUB_TOKEN } from '$app/env/private';
import { error, fail, redirect } from '@sveltejs/kit';
import { checkRepo } from '#lib/server/github.ts';
import { currentTracker } from '#lib/server/hours.ts';
import { runPreflightChecks } from '#lib/server/preflight.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { getOwnedProject, missingForShip } from '#lib/server/projects.ts';
import { AlreadyWaitingError, createShip } from '#lib/server/ships.ts';
import type { Actions, PageServerLoad } from './$types';

async function shippable(locals: App.Locals, rawId: string) {
	const user = locals.user;
	if (!user) redirect(303, '/account');
	const projectId = Number(rawId);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) error(404, 'Not found');
	const project = await getOwnedProject(user.id, projectId);
	if (!project) error(404, 'Not found');
	if (
		!user.yswsEligible ||
		project.ships[0]?.status === 'pending' ||
		missingForShip(project).length > 0
	) {
		redirect(303, `/projects/${project.id}`);
	}
	return { user, project };
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { user, project } = await shippable(locals, params.id);
	const journalsCount = await getPrisma().journalEntry.count({
		where: { projectId: project.id, userId: user.id }
	});
	return {
		project: {
			id: project.id,
			name: project.name,
			description: project.description,
			kind: project.kind,
			replacesWhat: project.replacesWhat ?? '',
			whatGotWorse: project.whatGotWorse ?? '',
			gotWorseLink: project.gotWorseLink ?? '',
			hackatimeProject: project.hackatimeProject ?? '',
			trackedSeconds: project.trackedSeconds,
			journalsCount,
			repoUrl: project.repoUrl ?? '',
			demoUrl: project.demoUrl ?? '',
			coverImageUrl: project.coverImageUrl ?? ''
		},
		isUpdate: project.ships.length > 0
	};
};

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const { user, project } = await shippable(locals, params.id);
		const formData = await request.formData();
		const rawStage = String(formData.get('stage') ?? '').trim();
		if (project.kind === 'hardware' && rawStage !== 'design' && rawStage !== 'build') {
			return fail(400, { problem: 'pick whether this is a design review or final build.' });
		}
		const hardwareStage: 'design' | 'build' = rawStage === 'build' ? 'build' : 'design';

		// Verify public GitHub repo (no license requirement)
		if (!project.repoUrl?.trim()) {
			return fail(400, { problem: 'add your repository URL to the project first.' });
		}
		const repo = await checkRepo(project.repoUrl, {
			token: GITHUB_TOKEN ?? process.env.GITHUB_TOKEN
		});
		if (repo.ok && !repo.isPublic) {
			return fail(400, { problem: 'the repository has to be public before shipping.' });
		}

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
			{ bypassCache: true }
		);

		if (!report.summary.canShip) {
			return fail(400, { problem: 'fix the failing pre-flight checks before shipping.' });
		}

		const hoursSource = project.kind === 'software' ? currentTracker().source : null;
		const screenshots = project.coverImageUrl ? [project.coverImageUrl] : [];

		try {
			await createShip({
				userId: user.id,
				project: { id: project.id, kind: project.kind, repoUrl: project.repoUrl },
				input:
					project.kind === 'software'
						? {
								demoUrl: project.demoUrl || project.repoUrl,
								demoType: 'web',
								hackatimeProjects: project.hackatimeProject ? [project.hackatimeProject] : [],
								usedAi: false,
								aiUsageDetails: null,
								makerNotes: null,
								stage: null,
								journalLink: null,
								bomTotal: null,
								personal: null
							}
						: {
								demoUrl: project.demoUrl || project.repoUrl,
								demoType: null,
								hackatimeProjects: [],
								usedAi: false,
								aiUsageDetails: null,
								makerNotes: null,
								stage: hardwareStage,
								journalLink: null,
								bomTotal: null,
								personal: null
							},
				screenshots,
				hoursSource
			});
		} catch (err) {
			if (err instanceof AlreadyWaitingError) redirect(303, `/projects/${project.id}`);
			throw err;
		}

		redirect(303, `/projects/${project.id}?shipped=1`);
	}
};
