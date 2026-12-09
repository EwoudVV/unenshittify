import { HACKATIME_URL } from '$app/env/private';
import { error, fail, redirect } from '@sveltejs/kit';
import { getHackatimeConfig } from '#lib/server/auth/config.ts';
import { hackatimeProjectOptions } from '#lib/server/hackatime.ts';
import {
	deleteProject,
	getOwnedProject,
	parseForm,
	ProjectLockedError,
	projectSchema,
	updateProject
} from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

async function owned(locals: App.Locals, rawId: string) {
	const user = locals.user;
	if (!user) redirect(303, '/account');
	const projectId = Number(rawId);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) error(404, 'Not found');
	const project = await getOwnedProject(user.id, projectId);
	if (!project) error(404, 'Not found');
	return { user, project };
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { user, project } = await owned(locals, params.id);
	const hackatime = await hackatimeProjectOptions(user.hackatimeId ?? user.slackId, {
		baseUrl: HACKATIME_URL ?? process.env.HACKATIME_URL
	});
	return {
		project: { id: project.id, name: project.name },
		values: {
			name: project.name,
			kind: project.kind,
			hackatimeProject: project.hackatimeProject ?? '',
			replacesWhat: project.replacesWhat ?? '',
			whatGotWorse: project.whatGotWorse ?? '',
			gotWorseLink: project.gotWorseLink ?? '',
			repoUrl: project.repoUrl ?? '',
			demoUrl: project.demoUrl ?? '',
			description: project.description
		},
		hackatimeProjects: hackatime.projects,
		hackatimeState: hackatime.state,
		hackatimeLinkOpen: getHackatimeConfig() !== null,
		kindLocked: project.ships.length > 0,
		// only before its first ship: reviews and rolls point at shipped projects
		canDelete: project.ships.length === 0
	};
};

export const actions: Actions = {
	save: async ({ locals, params, request }) => {
		const { user, project } = await owned(locals, params.id);
		const parsed = parseForm(projectSchema, await request.formData());
		if (!parsed.ok) return fail(400, { values: parsed.values, errors: parsed.errors });

		// software or hardware cant change once it has ships: their fields depend on it
		const data = {
			...parsed.data,
			kind: project.ships.length > 0 ? project.kind : parsed.data.kind
		};

		const before: Record<string, unknown> = project;
		const changed = Object.keys(data).filter(
			(key) => (data[key as keyof typeof data] ?? null) !== (before[key] ?? null)
		);
		if (changed.length > 0) await updateProject(user.id, project.id, data, changed);
		redirect(303, `/projects/${project.id}`);
	},

	delete: async ({ locals, params, request }) => {
		const { user, project } = await owned(locals, params.id);
		if ((await request.formData()).get('sure') !== 'on') {
			return fail(400, { deleteProblem: 'tick the box first, deleting cant be undone' });
		}
		try {
			await deleteProject(user.id, project.id);
		} catch (err) {
			if (err instanceof ProjectLockedError) {
				return fail(409, { deleteProblem: 'it already shipped, so it cant be deleted' });
			}
			throw err;
		}
		redirect(303, '/projects?deleted=1');
	}
};
