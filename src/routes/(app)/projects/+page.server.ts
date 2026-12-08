import { getHackatimeConfig, getHcaConfig } from '#lib/server/auth/config.ts';
import { listProjects } from '#lib/server/projects.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const hackatimeLinkOpen = getHackatimeConfig() !== null;
	if (!locals.user) {
		return {
			projects: null,
			loginOpen: getHcaConfig() !== null,
			hackatimeLinked: false,
			hackatime: null,
			hackatimeLinkOpen
		};
	}

	const rows = await listProjects(locals.user.id);
	return {
		projects: rows.map((project) => ({
			id: project.id,
			name: project.name,
			kind: project.kind,
			replacesWhat: project.replacesWhat ?? '',
			description: project.description,
			latestStatus: project.ships[0]?.status ?? null,
			ships: project._count.ships
		})),
		loginOpen: true,
		// so they hear about the id check before they fill in a whole project
		verified: locals.user.yswsEligible,
		deleted: url.searchParams.has('deleted'),
		// adding projects waits until hackatime is linked: hours come from there
		hackatimeLinked: Boolean(locals.user.hackatimeId),
		hackatime: url.searchParams.get('hackatime'),
		hackatimeLinkOpen
	};
};
