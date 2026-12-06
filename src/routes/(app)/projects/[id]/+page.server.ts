import { error, redirect } from '@sveltejs/kit';
import { getOwnedProject, rollsForShips } from '#lib/server/projects.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.user) redirect(303, '/account');

	const projectId = Number(params.id);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) error(404, 'Not found');
	// someone elses project looks the same as one that doesnt exist
	const project = await getOwnedProject(locals.user.id, projectId);
	if (!project) error(404, 'Not found');

	const rolls = await rollsForShips(project.ships.map((ship) => ship.id));
	const ships = project.ships.map((ship, i) => ({
		id: ship.id,
		number: project.ships.length - i,
		status: ship.status,
		shipType: ship.shipType,
		createdAt: ship.createdAt.toISOString(),
		approvedHours: ship.approvedHours === null ? null : Number(ship.approvedHours),
		rolls: rolls.get(ship.id) ?? null,
		noteToMaker: ship.noteToMaker
	}));

	return {
		project: {
			id: project.id,
			name: project.name,
			kind: project.kind,
			tier: project.tier ? Number(project.tier.replace('tier', '')) : null,
			replacesWhat: project.replacesWhat ?? '',
			whatGotWorse: project.whatGotWorse ?? '',
			gotWorseLink: project.gotWorseLink,
			repoUrl: project.repoUrl,
			description: project.description
		},
		ships,
		waiting: ships[0]?.status === 'pending',
		justShipped: url.searchParams.has('shipped'),
		canShip: locals.user.yswsEligible
	};
};
