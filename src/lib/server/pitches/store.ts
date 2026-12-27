import type { Pitch, PitchStatus, ProjectKind } from '@prisma/client';
import { logEvent } from '../audit.ts';
import { emitUserEvent } from '../events.ts';
import { getPrisma } from '../prisma.ts';
import { nextRandomId } from '../randomId.ts';

export type PitchProjectCreationResult =
	| { created: true; projectId: number; name: string }
	| { created: false; upgraded: true; projectId: number; name: string }
	| { created: false; reason: 'already_exists'; projectId: number }
	| { created: false; reason: 'no_user' };

/**
 * Handles Tier 4 pitch approval side-effects:
 * - Upgrade pitch (`pitch.projectId` already set): promotes that existing project to `tier4`
 *   without creating a new project, and logs a `project.tier_change` audit event.
 * - New pitch (`pitch.projectId` is null): atomically creates a new Tier 4 `Project` with only
 *   the project title (plus required `kind` and `tier: 'tier4'`, empty `description`).
 */
export async function createProjectFromApprovedPitch(
	pitch: Pitch
): Promise<PitchProjectCreationResult> {
	const prisma = getPrisma();

	// Upgrade pitch for an existing project -> only bump its tier to tier4
	if (pitch.projectId) {
		const targetProjectId = pitch.projectId;
		const upgradeResult = await prisma.$transaction(async (tx) => {
			const locked = await tx.$queryRaw<
				Array<{
					id: number;
					user_id: number;
					name: string;
					tier: string | null;
					deleted_at: Date | null;
				}>
			>`SELECT id, user_id, name, tier, deleted_at FROM projects WHERE id = ${targetProjectId} FOR UPDATE`;
			const existingProject = locked[0];
			if (!existingProject || existingProject.deleted_at) {
				return { created: false as const, reason: 'already_exists' as const, projectId: targetProjectId };
			}
			if (existingProject.tier === 'tier4') {
				return { created: false as const, reason: 'already_exists' as const, projectId: targetProjectId };
			}
			await tx.project.update({
				where: { id: targetProjectId },
				data: { tier: 'tier4' }
			});
			await logEvent(
				{
					actorType: 'system',
					actorId: pitch.decidedBySlackId ?? 'pitch_approval',
					domain: 'project',
					action: 'project.tier_change',
					targetType: 'project',
					targetId: String(targetProjectId),
					projectId: targetProjectId,
					affectedUserId: existingProject.user_id,
					details: {
						projectName: existingProject.name,
						fromTier: existingProject.tier,
						toTier: 'tier4',
						pitchId: pitch.id,
						source: 'pitch_upgrade'
					}
				},
				tx
			);
			return {
				created: false as const,
				upgraded: true as const,
				projectId: targetProjectId,
				name: existingProject.name,
				userId: existingProject.user_id
			};
		});
		if ('upgraded' in upgradeResult && upgradeResult.upgraded) {
			emitUserEvent(upgradeResult.userId, 'shell');
			return {
				created: false,
				upgraded: true,
				projectId: upgradeResult.projectId,
				name: upgradeResult.name
			};
		}
		return upgradeResult;
	}

	const user = await prisma.user.findUnique({
		where: { slackId: pitch.slackUserId },
		select: { id: true }
	});
	if (!user) {
		return { created: false, reason: 'no_user' };
	}

	const name = (pitch.projectName?.trim() || 'Tier 4 Pitch').slice(0, 80);
	const kind: ProjectKind = pitch.kind === 'hardware' ? 'hardware' : 'software';

	const result = await prisma.$transaction(async (tx) => {
		const locked = await tx.$queryRaw<Array<{ id: number; project_id: number | null }>>`
			SELECT id, project_id FROM pitches WHERE id = ${pitch.id} FOR UPDATE`;
		const row = locked[0];
		if (!row) return null;
		if (row.project_id) {
			return { created: false as const, reason: 'already_exists' as const, projectId: row.project_id };
		}

		const projectId = await nextRandomId(tx, 'projects');
		const project = await tx.project.create({
			data: {
				id: projectId,
				userId: user.id,
				name,
				kind,
				tier: 'tier4',
				description: ''
			}
		});
		await tx.pitch.update({
			where: { id: pitch.id },
			data: { projectId: project.id }
		});
		await logEvent(
			{
				actorType: 'system',
				actorId: pitch.decidedBySlackId ?? 'pitch_approval',
				domain: 'project',
				action: 'project.create',
				targetType: 'project',
				targetId: String(project.id),
				projectId: project.id,
				affectedUserId: user.id,
				details: { name: project.name, kind: project.kind, tier: 'tier4', pitchId: pitch.id }
			},
			tx
		);
		await logEvent(
			{
				actorType: 'system',
				actorId: pitch.decidedBySlackId ?? 'pitch_approval',
				domain: 'project',
				action: 'project.tier_change',
				targetType: 'project',
				targetId: String(project.id),
				projectId: project.id,
				affectedUserId: user.id,
				details: {
					projectName: project.name,
					fromTier: null,
					toTier: 'tier4',
					pitchId: pitch.id,
					source: 'pitch_approval'
				}
			},
			tx
		);
		return { created: true as const, projectId: project.id, name: project.name };
	});

	if (!result) return { created: false, reason: 'no_user' };
	if (result.created) {
		emitUserEvent(user.id, 'shell');
	}
	return result;
}

export interface CreatePitchInput {
	slackUserId: string;
	slackDisplayName: string;
	slackAvatarUrl: string | null;
	channelId: string;
	threadTs: string;
	publicResponseTs?: string | null;
	reviewChannelId: string | null;
	projectName?: string | null;
	kind?: ProjectKind | null;
	replacesWhat?: string | null;
	scopeSummary?: string | null;
	estimateAndPlan?: string | null;
	extraLinks?: string | null;
	projectId?: number | null;
	originalText: string;
}

export interface PitchDecisionInput {
	status: 'approved' | 'rejected';
	decidedBySlackId: string | null;
	decidedByName: string;
	rejectionReason: string | null;
}

export interface PitchCounts {
	all: number;
	pending: number;
	approved: number;
	rejected: number;
}

export interface PitchStore {
	findById(id: number): Promise<Pitch | null>;
	findByThreadTs(threadTs: string): Promise<Pitch | null>;
	create(input: CreatePitchInput): Promise<Pitch>;
	setPublicResponseTs(id: number, publicResponseTs: string | null): Promise<Pitch>;
	setReviewMessage(
		id: number,
		reviewChannelId: string | null,
		reviewMessageTs: string | null
	): Promise<Pitch>;
	decide(id: number, input: PitchDecisionInput): Promise<Pitch | null>;
	reopen(id: number): Promise<Pitch | null>;
	updateContent(
		id: number,
		input: {
			projectName: string;
			kind: ProjectKind;
			replacesWhat: string;
			scopeSummary: string;
			estimateAndPlan: string;
			extraLinks: string | null;
			originalText: string;
			resubmit?: boolean;
		}
	): Promise<Pitch | null>;
	deleteById(id: number): Promise<boolean>;
	list(options?: { status?: PitchStatus; limit?: number; offset?: number }): Promise<Pitch[]>;
	counts(): Promise<PitchCounts>;
}

export class PrismaPitchStore implements PitchStore {
	async findById(id: number): Promise<Pitch | null> {
		return getPrisma().pitch.findUnique({ where: { id } });
	}

	async findByThreadTs(threadTs: string): Promise<Pitch | null> {
		return getPrisma().pitch.findUnique({ where: { threadTs } });
	}

	async create(input: CreatePitchInput): Promise<Pitch> {
		return getPrisma().pitch.create({
			data: {
				slackUserId: input.slackUserId,
				slackDisplayName: input.slackDisplayName,
				slackAvatarUrl: input.slackAvatarUrl,
				channelId: input.channelId,
				threadTs: input.threadTs,
				publicResponseTs: input.publicResponseTs ?? null,
				reviewChannelId: input.reviewChannelId,
				projectName: input.projectName ?? null,
				kind: input.kind ?? null,
				replacesWhat: input.replacesWhat ?? null,
				scopeSummary: input.scopeSummary ?? null,
				estimateAndPlan: input.estimateAndPlan ?? null,
				extraLinks: input.extraLinks ?? null,
				projectId: input.projectId ?? null,
				originalText: input.originalText,
				status: 'pending'
			}
		});
	}

	async setPublicResponseTs(id: number, publicResponseTs: string | null): Promise<Pitch> {
		return getPrisma().pitch.update({
			where: { id },
			data: { publicResponseTs }
		});
	}

	async setReviewMessage(
		id: number,
		reviewChannelId: string | null,
		reviewMessageTs: string | null
	): Promise<Pitch> {
		return getPrisma().pitch.update({
			where: { id },
			data: { reviewChannelId, reviewMessageTs }
		});
	}

	async decide(id: number, input: PitchDecisionInput): Promise<Pitch | null> {
		try {
			return await getPrisma().pitch.update({
				where: { id },
				data: {
					status: input.status,
					decidedBySlackId: input.decidedBySlackId,
					decidedByName: input.decidedByName,
					rejectionReason: input.status === 'rejected' ? input.rejectionReason : null,
					decidedAt: new Date()
				}
			});
		} catch (err) {
			if ((err as { code?: string })?.code === 'P2025') return null;
			throw err;
		}
	}

	async reopen(id: number): Promise<Pitch | null> {
		try {
			return await getPrisma().pitch.update({
				where: { id },
				data: {
					status: 'pending',
					decidedBySlackId: null,
					decidedByName: null,
					rejectionReason: null,
					decidedAt: null
				}
			});
		} catch (err) {
			if ((err as { code?: string })?.code === 'P2025') return null;
			throw err;
		}
	}

	async updateContent(
		id: number,
		input: {
			projectName: string;
			kind: ProjectKind;
			replacesWhat: string;
			scopeSummary: string;
			estimateAndPlan: string;
			extraLinks: string | null;
			originalText: string;
			resubmit?: boolean;
		}
	): Promise<Pitch | null> {
		try {
			return await getPrisma().pitch.update({
				where: { id },
				data: {
					projectName: input.projectName,
					kind: input.kind,
					replacesWhat: input.replacesWhat,
					scopeSummary: input.scopeSummary,
					estimateAndPlan: input.estimateAndPlan,
					extraLinks: input.extraLinks,
					originalText: input.originalText,
					...(input.resubmit
						? {
								status: 'pending',
								decidedBySlackId: null,
								decidedByName: null,
								rejectionReason: null,
								decidedAt: null
							}
						: {})
				}
			});
		} catch (err) {
			if ((err as { code?: string })?.code === 'P2025') return null;
			throw err;
		}
	}

	async deleteById(id: number): Promise<boolean> {
		const res = await getPrisma().pitch.deleteMany({ where: { id } });
		return res.count > 0;
	}

	async list(options: { status?: PitchStatus; limit?: number; offset?: number } = {}) {
		const take = Math.min(Math.max(options.limit ?? 50, 1), 200);
		const skip = Math.max(options.offset ?? 0, 0);
		return getPrisma().pitch.findMany({
			where: options.status ? { status: options.status } : undefined,
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take,
			skip
		});
	}

	async counts(): Promise<PitchCounts> {
		const prisma = getPrisma();
		const [pending, approved, rejected] = await Promise.all([
			prisma.pitch.count({ where: { status: 'pending' } }),
			prisma.pitch.count({ where: { status: 'approved' } }),
			prisma.pitch.count({ where: { status: 'rejected' } })
		]);
		return { all: pending + approved + rejected, pending, approved, rejected };
	}
}
