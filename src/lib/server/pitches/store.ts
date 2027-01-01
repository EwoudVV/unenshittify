import type { Pitch, PitchStatus, Prisma, ProjectKind } from '@prisma/client';
import { MAX_PITCH_NAME } from '../../pitchPlan.ts';
import { logEvent } from '../audit.ts';
import { emitUserEvent } from '../events.ts';
import { getPrisma } from '../prisma.ts';
import { nextRandomId } from '../randomId.ts';

export type PitchProjectCreationResult =
	| { created: true; projectId: number; name: string }
	| { created: false; upgraded: true; projectId: number; name: string }
	| { created: false; reason: 'already_exists'; projectId: number }
	/** they never signed in. claimApprovedPitches makes the project when they do */
	| { created: false; reason: 'no_user' }
	/** the project an upgrade pitch was for is gone */
	| { created: false; reason: 'project_deleted' }
	/** someone took the approval back before the project was made */
	| { created: false; reason: 'not_approved' };

type Tx = Prisma.TransactionClient;

/** locks the pitch, so an approval cant be taken back halfway through making its project */
async function lockPitch(
	tx: Tx,
	id: number
): Promise<{ status: PitchStatus; project_id: number | null } | null> {
	const rows = await tx.$queryRaw<Array<{ status: PitchStatus; project_id: number | null }>>`
		SELECT status::text AS status, project_id FROM pitches WHERE id = ${id} FOR UPDATE`;
	return rows[0] ?? null;
}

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
			if ((await lockPitch(tx, pitch.id))?.status !== 'approved') {
				return { created: false as const, reason: 'not_approved' as const };
			}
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
				return { created: false as const, reason: 'project_deleted' as const };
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

	const name = (pitch.projectName?.trim() || 'Tier 4 Pitch').slice(0, MAX_PITCH_NAME);
	const kind: ProjectKind = pitch.kind === 'hardware' ? 'hardware' : 'software';

	const result = await prisma.$transaction(async (tx) => {
		const row = await lockPitch(tx, pitch.id);
		if (row?.status !== 'approved') {
			return { created: false as const, reason: 'not_approved' as const };
		}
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

	if (result.created) {
		emitUserEvent(user.id, 'shell');
	}
	return result;
}

/**
 * makes the projects for pitches that were approved before this person ever signed in. runs on
 * every login and never throws: a problem here shouldnt keep anyone out
 */
export async function claimApprovedPitches(slackUserId: string): Promise<void> {
	try {
		const waiting = await getPrisma().pitch.findMany({
			where: { slackUserId, status: 'approved', projectId: null }
		});
		for (const pitch of waiting) await createProjectFromApprovedPitch(pitch);
	} catch (error) {
		console.error('Failed to make the project for an approved pitch at login:', error);
	}
}

/**
 * undoes what an approval did to the project: back to the tier it had before (none, if the pitch
 * made it). leaves it alone when the tier changed again since, by the maker or in a ship review.
 * returns whose project it was, or null when nothing changed
 */
async function takeBackTier4(
	tx: Tx,
	pitch: Pitch,
	actorSlackId: string | null
): Promise<number | null> {
	if (!pitch.projectId) return null;
	const rows = await tx.$queryRaw<
		Array<{ user_id: number; name: string; tier: string | null; deleted_at: Date | null }>
	>`SELECT user_id, name, tier::text AS tier, deleted_at FROM projects WHERE id = ${pitch.projectId} FOR UPDATE`;
	const project = rows[0];
	if (!project || project.deleted_at || project.tier !== 'tier4') return null;

	const last = await tx.auditEvent.findFirst({
		where: { domain: 'project', action: 'project.tier_change', projectId: pitch.projectId },
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		select: { details: true }
	});
	const details = (last?.details ?? {}) as { pitchId?: number; fromTier?: string | null };
	if (details.pitchId !== pitch.id) return null;
	const before = (['tier1', 'tier2', 'tier3'] as const).find((t) => t === details.fromTier) ?? null;

	await tx.project.update({ where: { id: pitch.projectId }, data: { tier: before } });
	await logEvent(
		{
			actorType: 'staff',
			actorId: actorSlackId ?? 'pitch_review',
			domain: 'project',
			action: 'project.tier_change',
			targetType: 'project',
			targetId: String(pitch.projectId),
			projectId: pitch.projectId,
			affectedUserId: project.user_id,
			details: {
				projectName: project.name,
				fromTier: 'tier4',
				toTier: before,
				pitchId: pitch.id,
				source: 'pitch_undone'
			}
		},
		tx
	);
	return project.user_id;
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

/** the pitch as the caller read it. a write only goes through if its still like that */
export type PitchExpected = Pick<Pitch, 'status' | 'updatedAt'>;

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
	/** null when the pitch changed since expected was read, for this and the next three */
	decide(id: number, input: PitchDecisionInput, expected: PitchExpected): Promise<Pitch | null>;
	reopen(id: number, expected: PitchExpected, actorSlackId: string | null): Promise<Pitch | null>;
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
		},
		expected: PitchExpected
	): Promise<Pitch | null>;
	/** teamSlackId is set when someone from the team deletes another persons pitch, for the log */
	deleteById(id: number, expected: PitchExpected, teamSlackId?: string | null): Promise<boolean>;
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

	async decide(
		id: number,
		input: PitchDecisionInput,
		expected: PitchExpected
	): Promise<Pitch | null> {
		return this.changeStatus(id, expected, input.decidedBySlackId, {
			status: input.status,
			decidedBySlackId: input.decidedBySlackId,
			decidedByName: input.decidedByName,
			rejectionReason: input.status === 'rejected' ? input.rejectionReason : null,
			decidedAt: new Date()
		});
	}

	async reopen(
		id: number,
		expected: PitchExpected,
		actorSlackId: string | null
	): Promise<Pitch | null> {
		return this.changeStatus(id, expected, actorSlackId, {
			status: 'pending',
			decidedBySlackId: null,
			decidedByName: null,
			rejectionReason: null,
			decidedAt: null
		});
	}

	/** the status and the projects tier change together, or not at all */
	private async changeStatus(
		id: number,
		expected: PitchExpected,
		actorSlackId: string | null,
		data: Prisma.PitchUpdateManyMutationInput & { status: PitchStatus }
	): Promise<Pitch | null> {
		const result = await getPrisma().$transaction(async (tx) => {
			const { count } = await tx.pitch.updateMany({
				where: { id, status: expected.status, updatedAt: expected.updatedAt },
				data
			});
			if (count === 0) return null;
			const pitch = await tx.pitch.findUniqueOrThrow({ where: { id } });
			const undone = expected.status === 'approved' && data.status !== 'approved';
			return { pitch, ownerId: undone ? await takeBackTier4(tx, pitch, actorSlackId) : null };
		});
		if (result?.ownerId) emitUserEvent(result.ownerId, 'shell');
		return result?.pitch ?? null;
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
		},
		expected: PitchExpected
	): Promise<Pitch | null> {
		const { count } = await getPrisma().pitch.updateMany({
			where: { id, status: expected.status, updatedAt: expected.updatedAt },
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
							status: 'pending' as const,
							decidedBySlackId: null,
							decidedByName: null,
							rejectionReason: null,
							decidedAt: null
						}
					: {})
			}
		});
		return count === 0 ? null : this.findById(id);
	}

	async deleteById(
		id: number,
		expected: PitchExpected,
		teamSlackId: string | null = null
	): Promise<boolean> {
		return getPrisma().$transaction(async (tx) => {
			const pitch = teamSlackId ? await tx.pitch.findUnique({ where: { id } }) : null;
			const res = await tx.pitch.deleteMany({
				where: { id, status: expected.status, updatedAt: expected.updatedAt }
			});
			if (res.count === 0) return false;
			if (teamSlackId && pitch) {
				const owner = await tx.user.findUnique({
					where: { slackId: pitch.slackUserId },
					select: { id: true }
				});
				await logEvent(
					{
						actorType: 'staff',
						actorId: teamSlackId,
						domain: 'pitch',
						action: 'pitch.delete',
						targetType: 'pitch',
						targetId: String(id),
						projectId: pitch.projectId ?? undefined,
						affectedUserId: owner?.id,
						// the text stays here, so a pitch deleted by mistake isnt lost
						details: {
							projectName: pitch.projectName,
							makerSlackId: pitch.slackUserId,
							text: pitch.originalText
						}
					},
					tx
				);
			}
			return true;
		});
	}

	/** what the review page shows: every pitch still waiting, and the newest decided ones */
	async listForReview(decidedLimit = 100): Promise<Pitch[]> {
		const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];
		const [pending, decided] = await Promise.all([
			getPrisma().pitch.findMany({ where: { status: 'pending' }, orderBy }),
			getPrisma().pitch.findMany({
				where: { status: { not: 'pending' } },
				orderBy,
				take: decidedLimit
			})
		]);
		return [...pending, ...decided].sort(
			(a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id
		);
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
