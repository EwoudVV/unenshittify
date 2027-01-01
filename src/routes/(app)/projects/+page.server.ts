import { HACKATIME_URL } from '$app/env/private';
import { getHackatimeConfig, getHcaConfig } from '#lib/server/auth/config.ts';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import { getPrecomputedPalette } from '#lib/server/imagePalette.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { listProjects, refreshTrackedSecondsLater } from '#lib/server/projects.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
	const hackatimeLinkOpen = getHackatimeConfig() !== null;
	if (!locals.user) {
		return {
			projects: null,
			pitchCount: 0,
			emojis: {},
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
	const [rows, pitchCount] = await Promise.all([
		listProjects(locals.user.id),
		locals.user.slackId
			? getPrisma().pitch.count({ where: { slackUserId: locals.user.slackId } })
			: Promise.resolve(0)
	]);
	const emojiSource = rows
		.flatMap((p) => [p.name, p.description, p.replacesWhat ?? ''])
		.join('\n');
	const [projects, emojis] = await Promise.all([
		Promise.all(
			rows.map(async (project) => {
				const coverImage = project.coverImageUrl ?? null;
				const dual = await getPrecomputedPalette(coverImage);
				return {
					id: project.id,
					name: project.name,
					kind: project.kind,
					replacesWhat: project.replacesWhat ?? '',
					description: project.description,
					hackatimeProject: project.hackatimeProject,
					trackedSeconds: project.trackedSeconds,
					latestStatus: project.ships[0]?.status ?? null,
					ships: project._count.ships,
					coverImage,
					paletteBottom: dual?.bottom ?? null,
					paletteRight: dual?.right ?? null
				};
			})
		),
		resolveMarkdownEmojis(emojiSource)
	]);

	const deleted = Boolean(cookies.get('project_deleted'));
	if (deleted) {
		cookies.delete('project_deleted', { path: '/projects' });
	}

	return {
		projects,
		pitchCount,
		emojis,
		loginOpen: true,
		// so they hear about the id check before they fill in a whole project
		verified: locals.user.yswsEligible,
		deleted,
		// linking is optional: without it, hours are found through their slack id
		hackatimeLinked: Boolean(locals.user.hackatimeId),
		hackatime: url.searchParams.get('hackatime'),
		hackatimeLinkOpen
	};
};
