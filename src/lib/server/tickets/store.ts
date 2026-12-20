import { Prisma, type Ticket, type TicketStatus } from '@prisma/client';
import { getPrisma } from '../prisma.ts';

export interface CreateTicketInput {
	slackUserId: string;
	slackDisplayName: string;
	slackAvatarUrl: string | null;
	channelId: string;
	threadTs: string;
	ticketsChannelId: string;
	originalText: string;
}

export interface TicketCounts {
	all: number;
	open: number;
	resolved: number;
}

export interface LeaderboardEntry {
	slackUserId: string;
	name: string;
	count: number;
}

export interface TicketStore {
	findById(id: number): Promise<Ticket | null>;
	findByThreadTs(threadTs: string): Promise<Ticket | null>;
	/** the ticket whose card in the tickets channel is this message */
	findByTicketsMessage(ticketsChannelId: string, ticketsMessageTs: string): Promise<Ticket | null>;
	create(input: CreateTicketInput): Promise<Ticket>;
	setPublicResponseTs(id: number, publicResponseTs: string | null): Promise<Ticket>;
	setTicketsMessageTs(id: number, ticketsMessageTs: string | null): Promise<Ticket>;
	markResolvedIfOpen(
		id: number,
		resolvedBySlackId: string | null,
		resolvedByName: string
	): Promise<Ticket | null>;
	markOpenIfResolved(id: number): Promise<Ticket | null>;
	deleteById(id: number): Promise<boolean>;
	list(options?: { status?: TicketStatus; limit?: number; offset?: number }): Promise<Ticket[]>;
	counts(): Promise<TicketCounts>;
	leaderboard(limit?: number): Promise<LeaderboardEntry[]>;
}

export class PrismaTicketStore implements TicketStore {
	async findById(id: number): Promise<Ticket | null> {
		return getPrisma().ticket.findUnique({ where: { id } });
	}

	async findByThreadTs(threadTs: string): Promise<Ticket | null> {
		return getPrisma().ticket.findUnique({ where: { threadTs } });
	}

	async findByTicketsMessage(
		ticketsChannelId: string,
		ticketsMessageTs: string
	): Promise<Ticket | null> {
		return getPrisma().ticket.findFirst({ where: { ticketsChannelId, ticketsMessageTs } });
	}

	async create(input: CreateTicketInput): Promise<Ticket> {
		return getPrisma().ticket.create({
			data: {
				slackUserId: input.slackUserId,
				slackDisplayName: input.slackDisplayName,
				slackAvatarUrl: input.slackAvatarUrl,
				channelId: input.channelId,
				threadTs: input.threadTs,
				ticketsChannelId: input.ticketsChannelId,
				originalText: input.originalText,
				status: 'open'
			}
		});
	}

	async setPublicResponseTs(id: number, publicResponseTs: string | null): Promise<Ticket> {
		return getPrisma().ticket.update({
			where: { id },
			data: { publicResponseTs }
		});
	}

	async setTicketsMessageTs(id: number, ticketsMessageTs: string | null): Promise<Ticket> {
		return getPrisma().ticket.update({
			where: { id },
			data: { ticketsMessageTs }
		});
	}

	async markResolvedIfOpen(
		id: number,
		resolvedBySlackId: string | null,
		resolvedByName: string
	): Promise<Ticket | null> {
		try {
			return await getPrisma().ticket.update({
				where: { id, status: 'open' },
				data: {
					status: 'resolved',
					resolvedBySlackId,
					resolvedByName,
					resolvedAt: new Date()
				}
			});
		} catch (err) {
			if ((err as { code?: string })?.code === 'P2025') return null;
			throw err;
		}
	}

	async markOpenIfResolved(id: number): Promise<Ticket | null> {
		try {
			return await getPrisma().ticket.update({
				where: { id, status: 'resolved' },
				data: {
					status: 'open',
					resolvedBySlackId: null,
					resolvedByName: null,
					resolvedAt: null
				}
			});
		} catch (err) {
			if ((err as { code?: string })?.code === 'P2025') return null;
			throw err;
		}
	}

	async deleteById(id: number): Promise<boolean> {
		const res = await getPrisma().ticket.deleteMany({ where: { id } });
		return res.count > 0;
	}

	async list(options: { status?: TicketStatus; limit?: number; offset?: number } = {}) {
		const take = Math.min(Math.max(options.limit ?? 50, 1), 200);
		const skip = Math.max(options.offset ?? 0, 0);
		return getPrisma().ticket.findMany({
			where: options.status ? { status: options.status } : undefined,
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take,
			skip
		});
	}

	async counts(): Promise<TicketCounts> {
		const prisma = getPrisma();
		const [open, resolved] = await Promise.all([
			prisma.ticket.count({ where: { status: 'open' } }),
			prisma.ticket.count({ where: { status: 'resolved' } })
		]);
		return { all: open + resolved, open, resolved };
	}

	async leaderboard(limit = 10): Promise<LeaderboardEntry[]> {
		const prisma = getPrisma();
		const supportMembers = await prisma.teamMember.findMany({
			where: { roles: { hasSome: ['support', 'admin'] } },
			select: { slackUserId: true }
		});
		const staffIds = supportMembers.map((m) => m.slackUserId).filter(Boolean);
		if (staffIds.length === 0) return [];

		return prisma.$queryRaw<LeaderboardEntry[]>`
			SELECT
				resolved_by_slack_id AS "slackUserId",
				COALESCE(MAX(resolved_by_name), 'Unknown') AS name,
				COUNT(*)::int AS count
			FROM tickets
			WHERE status = 'resolved'
				AND resolved_by_slack_id IN (${Prisma.join(staffIds)})
				AND resolved_by_slack_id <> slack_user_id
			GROUP BY resolved_by_slack_id
			ORDER BY count DESC
			LIMIT ${limit}`;
	}
}
