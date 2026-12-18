import { requireStaff } from '#lib/server/access.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { fetchPublicSlackProfile } from '#lib/server/slackProfiles.ts';
import { PrismaTicketStore } from '#lib/server/tickets/store.ts';
import type { PageServerLoad } from './$types';

const store = new PrismaTicketStore();

export const load: PageServerLoad = async ({ locals }) => {
	const { user } = await requireStaff(locals, 'support');

	const [openTickets, counts, rawLeaderboard] = await Promise.all([
		store.list({ status: 'open', limit: 8 }),
		store.counts(),
		store.leaderboard(50)
	]);

	const prisma = getPrisma();
	const slackIds = new Set<string>();
	for (const t of openTickets) {
		if (t.slackUserId) slackIds.add(t.slackUserId);
	}
	for (const entry of rawLeaderboard.slice(0, 8)) {
		if (entry.slackUserId && entry.slackUserId !== 'backend') {
			slackIds.add(entry.slackUserId);
		}
	}
	if (user.slackId) slackIds.add(user.slackId);

	const dbUsers =
		slackIds.size > 0
			? await prisma.user.findMany({
					where: { slackId: { in: Array.from(slackIds) } },
					select: { slackId: true, slackAvatarUrl: true, slackUsername: true }
				})
			: [];
	const dbUserBySlack = new Map(dbUsers.map((u) => [u.slackId, u]));

	const backfilled = new Map<string, string | null>();
	const toFetch = Array.from(slackIds).filter((id) => !dbUserBySlack.get(id)?.slackAvatarUrl);
	if (toFetch.length > 0) {
		void Promise.all(
			toFetch.slice(0, 12).map(async (slackId) => {
				try {
					const profile = await fetchPublicSlackProfile(slackId);
					if (profile?.avatar) {
						await prisma.user.updateMany({
							where: { slackId, slackAvatarUrl: null },
							data: { slackAvatarUrl: profile.avatar }
						});
					}
				} catch {
					// non-fatal
				}
			})
		);
	}

	const resolveAvatar = (slackId: string | null | undefined, existing?: string | null) =>
		existing ??
		(slackId ? (dbUserBySlack.get(slackId)?.slackAvatarUrl ?? backfilled.get(slackId) ?? null) : null);

	const resolveHandle = (slackId: string | null | undefined, fallbackName: string) => {
		if (!slackId) return fallbackName;
		const uname = dbUserBySlack.get(slackId)?.slackUsername?.trim();
		return uname ? `@${uname}` : fallbackName;
	};

	const leaderboard = rawLeaderboard.map((entry, idx) => ({
		rank: idx + 1,
		slackUserId: entry.slackUserId,
		name: resolveHandle(entry.slackUserId, entry.name),
		count: entry.count,
		avatarUrl: resolveAvatar(entry.slackUserId),
		isMe: Boolean(user.slackId && entry.slackUserId === user.slackId)
	}));

	const myIdx = user.slackId
		? leaderboard.findIndex((entry) => entry.slackUserId === user.slackId)
		: -1;

	return {
		counts,
		openTickets: openTickets.map((t) => ({
			id: t.id,
			slackUserId: t.slackUserId,
			slackDisplayName: resolveHandle(t.slackUserId, t.slackDisplayName),
			slackAvatarUrl: resolveAvatar(t.slackUserId, t.slackAvatarUrl),
			originalText: t.originalText,
			createdAt: t.createdAt.toISOString()
		})),
		leaderboard: leaderboard.slice(0, 10),
		myRank: {
			position: myIdx >= 0 ? myIdx + 1 : null,
			count: myIdx >= 0 ? leaderboard[myIdx].count : 0,
			name: resolveHandle(user.slackId, `${user.firstName} ${user.lastName}`.trim() || 'you'),
			avatarUrl: resolveAvatar(user.slackId, user.slackAvatarUrl)
		}
	};
};
