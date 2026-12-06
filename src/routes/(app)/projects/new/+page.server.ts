import { GITHUB_TOKEN } from '$app/env/private';
import { fail, redirect } from '@sveltejs/kit';
import { checkRepo } from '#lib/server/github.ts';
import { createProject, parseForm, projectSchema } from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/account');
	return {};
};

/** checks a github repo is public with a license. other hosts get looked at in the quick check */
async function repoProblem(url: string): Promise<string | null> {
	const result = await checkRepo(url, { token: GITHUB_TOKEN ?? process.env.GITHUB_TOKEN });
	if (!result.ok) {
		if (result.reason === 'not_found') return 'we cant find that repo on github. is it public?';
		// not on github, or github didnt answer in time: reviewers check it instead
		return null;
	}
	if (!result.isPublic) return 'the repo has to be public';
	if (!result.license) return 'add an open source license to the repo first (a LICENSE file)';
	return null;
}

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/account');

		const parsed = parseForm(projectSchema, await request.formData());
		if (!parsed.ok) return fail(400, { values: parsed.values, errors: parsed.errors });

		const problem = await repoProblem(parsed.data.repoUrl);
		if (problem) {
			const values = { ...parsed.data } as Record<string, string>;
			return fail(400, { values, errors: { repoUrl: problem } as Record<string, string> });
		}

		const project = await createProject(locals.user.id, parsed.data);
		redirect(303, `/projects/${project.id}`);
	}
};
