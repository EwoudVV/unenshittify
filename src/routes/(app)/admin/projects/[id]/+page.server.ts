import { error } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { logEvent } from '#lib/server/audit.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { rollsForShips } from '#lib/server/projects.ts';
import { unshareProject } from '#lib/server/shiplog.ts';
import type { Actions, PageServerLoad } from './$types';

function projectIdFrom(raw: string): number {
	const id = Number(raw);
	if (!Number.isSafeInteger(id) || id <= 0) error(404, 'Not found');
	return id;
}

const num = (value: { toString(): string } | null) => (value === null ? null : Number(value));

export const load: PageServerLoad = async ({ locals, params }) => {
	const { access } = await requireStaff(locals, 'quickCheck');
	const project = await getPrisma().project.findUnique({
		where: { id: projectIdFrom(params.id) },
		include: {
			// staff see who made it, not their address or birthday
			user: { select: { firstName: true, lastName: true, slackId: true } },
			ships: {
				orderBy: { createdAt: 'desc' },
				include: {
					reviewedBy: { select: { firstName: true } },
					secondPassReviewedBy: { select: { firstName: true } }
				}
			}
		}
	});
	if (!project) error(404, 'Not found');

	const rolls = await rollsForShips(project.ships.map((ship) => ship.id));
	return {
		project: {
			id: project.id,
			name: project.name,
			kind: project.kind,
			tier: project.tier ? Number(project.tier.replace('tier', '')) : null,
			description: project.description,
			replacesWhat: project.replacesWhat,
			whatGotWorse: project.whatGotWorse,
			gotWorseLink: project.gotWorseLink,
			repoUrl: project.repoUrl,
			demoUrl: project.demoUrl,
			hidden: project.isHidden,
			deleted: project.deletedAt !== null,
			createdAt: project.createdAt.toISOString(),
			maker: `${project.user.firstName} ${project.user.lastName}`.trim(),
			makerSlackId: project.user.slackId
		},
		ships: project.ships.map((ship, i) => ({
			id: ship.id,
			number: project.ships.length - i,
			status: ship.status,
			createdAt: ship.createdAt.toISOString(),
			shipType: ship.shipType,
			reviewedBy: ship.reviewedBy?.firstName ?? null,
			reviewedAt: ship.reviewedAt?.toISOString() ?? null,
			secondPassReviewedBy: ship.secondPassReviewedBy?.firstName ?? null,
			secondPassReviewedAt: ship.secondPassReviewedAt?.toISOString() ?? null,
			claimedHours: num(ship.claimedHours),
			approvedHours: num(ship.approvedHours),
			// where the software hours came from: 'hackatime' or 'kairos'. null for hardware
			hoursSource: ship.hoursSource,
			tier: ship.tierAtReview ? Number(ship.tierAtReview.replace('tier', '')) : null,
			rolls: rolls.get(ship.id) ?? null,
			noteToMaker: ship.noteToMaker,
			internalNotes: ship.internalNotes,
			flags: ship.flags,
			usedAi: ship.usedAi
		})),
		totalRolls: [...rolls.values()].reduce((sum, value) => sum + value, 0),
		canHide: access.fraud
	};
};

export const actions: Actions = {
	// hidden projects are test or fraud ones: they dont count in the review stats
	hide: async ({ locals, params }) => {
		const { user } = await requireStaff(locals, 'fraud');
		const projectId = projectIdFrom(params.id);
		const hidden = await getPrisma().$transaction(async (tx) => {
			const project = await tx.project.findUnique({
				where: { id: projectId },
				select: { isHidden: true, userId: true }
			});
			if (!project) error(404, 'Not found');
			const hidden = !project.isHidden;
			await tx.project.update({ where: { id: projectId }, data: { isHidden: hidden } });
			await logEvent(
				{
					actorType: 'staff',
					actorId: user.slackId ?? String(user.id),
					domain: 'project',
					action: hidden ? 'project.hide' : 'project.unhide',
					targetType: 'project',
					targetId: String(projectId),
					projectId,
					affectedUserId: project.userId
				},
				tx
			);
			return hidden;
		});
		// a hidden project (test or fraud) shouldnt stay in the public shiplog. not awaited, slack
		// can be slow, and unshareProject never throws. unhiding doesnt post it again
		if (hidden) void unshareProject(projectId);
		return { toggled: true };
	}
};
