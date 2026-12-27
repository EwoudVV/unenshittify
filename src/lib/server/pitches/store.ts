import type { Pitch, PitchStatus, ProjectKind } from '@prisma/client';
import { getPrisma } from '../prisma.ts';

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
