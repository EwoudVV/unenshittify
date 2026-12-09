import { HACKATIME_URL } from '$app/env/private';
import { getHackatimeConfig, getHcaConfig } from '#lib/server/auth/config.ts';
import { listProjects, refreshTrackedSecondsLater } from '#lib/server/projects.ts';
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

	// keeps each project's tracked time current without making the page wait for hackatime.
	// it only asks about projects older than 10 minutes, and logs its own failures
	refreshTrackedSecondsLater(locals.user.id, locals.user.hackatimeId ?? locals.user.slackId, {
		baseUrl: HACKATIME_URL ?? process.env.HACKATIME_URL
	});
	const rows = await listProjects(locals.user.id);
	return {
		projects: rows.map((project) => ({
			id: project.id,
			name: project.name,
			kind: project.kind,
			replacesWhat: project.replacesWhat ?? '',
			description: project.description,
			hackatimeProject: project.hackatimeProject,
			trackedSeconds: project.trackedSeconds,
			latestStatus: project.ships[0]?.status ?? null,
			ships: project._count.ships
		})),
		loginOpen: true,
		// so they hear about the id check before they fill in a whole project
		verified: locals.user.yswsEligible,
		deleted: url.searchParams.has('deleted'),
		// linking is optional: without it, hours are found through their slack id
		hackatimeLinked: Boolean(locals.user.hackatimeId),
		hackatime: url.searchParams.get('hackatime'),
		hackatimeLinkOpen
	};
};
