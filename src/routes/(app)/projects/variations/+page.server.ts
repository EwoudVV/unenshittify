import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import { getPrecomputedPalette } from '#lib/server/imagePalette.ts';
import { listProjects, missingForShip } from '#lib/server/projects.ts';
import type { PageServerLoad } from './$types';
import { SAMPLE_PROJECTS, type VariationProject } from './types.ts';

const FALLBACK_COVERS = [
	'/photos/outernet-110.webp',
	'/photos/outernet-45.webp',
	'/photos/outernet-50.webp',
	'/photos/outernet-65.webp',
	'/photos/outernet-2.webp',
	'/photos/outernet-72.webp'
];

async function withServerPalettes(projects: VariationProject[]): Promise<VariationProject[]> {
	return Promise.all(
		projects.map(async (project) => {
			const dual = await getPrecomputedPalette(project.coverImage);
			return {
				...project,
				paletteBottom: dual?.bottom ?? null,
				paletteRight: dual?.right ?? null
			};
		})
	);
}

export const load: PageServerLoad = async ({ locals }) => {
	let realProjectsRaw: VariationProject[] = [];

	if (locals.user) {
		const rows = await listProjects(locals.user.id);
		realProjectsRaw = rows.map((project, i) => ({
			id: String(project.id),
			name: project.name,
			kind: project.kind,
			replacesWhat: project.replacesWhat ?? '',
			description: project.description,
			hackatimeProject: project.hackatimeProject,
			trackedSeconds: project.trackedSeconds,
			latestStatus: project.ships[0]?.status ?? null,
			ships: project._count.ships,
			coverImage: FALLBACK_COVERS[i % FALLBACK_COVERS.length],
			repoUrl: project.repoUrl,
			demoUrl: project.demoUrl,
			missingChecks: missingForShip(project),
			updatedLabel: project.ships[0]?.status ? `status: ${project.ships[0].status}` : 'draft'
		}));
	}

	const [sampleProjects, realProjects] = await Promise.all([
		withServerPalettes(SAMPLE_PROJECTS),
		withServerPalettes(realProjectsRaw)
	]);

	const emojiSource = [...sampleProjects, ...realProjects]
		.flatMap((p) => [p.name, p.description, p.replacesWhat])
		.join('\n');
	const emojis = await resolveMarkdownEmojis(emojiSource);

	return {
		loggedIn: Boolean(locals.user),
		realProjects,
		sampleProjects,
		emojis
	};
};
