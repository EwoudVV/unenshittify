import { HACKATIME_URL } from '$app/env/private';
import { fail, redirect } from '@sveltejs/kit';
import { getHackatimeConfig } from '#lib/server/auth/config.ts';
import { hackatimeProjectOptions } from '#lib/server/hackatime.ts';
import { createProject, parseForm, projectSchema } from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

function signedIn(user: App.Locals['user']): NonNullable<App.Locals['user']> {
	if (!user) redirect(303, '/account');
	return user;
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = signedIn(locals.user);
	// linking hackatime is optional: the linked id is exact, the slack id finds everyone else
	const hackatime = await hackatimeProjectOptions(user.hackatimeId ?? user.slackId, {
		baseUrl: HACKATIME_URL ?? process.env.HACKATIME_URL
	});
	return {
		hackatimeProjects: hackatime.projects,
		hackatimeState: hackatime.state,
		hackatimeLinkOpen: getHackatimeConfig() !== null
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const user = signedIn(locals.user);

		const parsed = parseForm(projectSchema, await request.formData());
		if (!parsed.ok) return fail(400, { values: parsed.values, errors: parsed.errors });

		const project = await createProject(user.id, parsed.data);
		redirect(303, `/projects/${project.id}`);
	}
};
