import { fail, redirect } from '@sveltejs/kit';
import { createProject, parseForm, projectSchema } from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/account');
	return {};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/account');

		const parsed = parseForm(projectSchema, await request.formData());
		if (!parsed.ok) return fail(400, { values: parsed.values, errors: parsed.errors });

		const project = await createProject(locals.user.id, parsed.data);
		redirect(303, `/projects/${project.id}`);
	}
};
