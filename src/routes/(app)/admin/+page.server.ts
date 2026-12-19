import { requireStaff } from '#lib/server/access.ts';
import { hasDatabase } from '#lib/server/auth/config.ts';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import { getAllNetworkStats } from '#lib/server/networkMetrics.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import type { PageServerLoad } from './$types';

export interface DailyBucket {
	date: string;
	label: string;
	ships: number;
	reviews: number;
	rsvps: number;
}

export interface RecentProjectRow {
	id: number;
	name: string;
	description: string;
	kind: string;
	tier: number | null;
	hidden: boolean;
	makerName: string;
	makerUsername: string | null;
	makerAvatar: string | null;
	makerSlackId: string | null;
	shipCount: number;
	journalCount: number;
	latestShipStatus: string | null;
	latestShipId: number | null;
	updatedAt: string;
}

export interface RecentUserRow {
	id: number;
	name: string;
	slackId: string | null;
	slackUsername: string | null;
	avatar: string | null;
	verificationStatus: string | null;
	yswsEligible: boolean;
	projectCount: number;
	orderCount: number;
	roles: string[];
	createdAt: string;
}

const ADMIN_DASH_CACHE_TTL_MS = 30_000;
type AdminDashPayload = {
	stats: {
		pendingShips: number;
		pendingOrders: number;
		openTickets: number;
		secondLookShips: number;
		rsvps: number;
		rsvpsAdded: number;
		rsvpsWaiting: number;
		users: number;
		usersToday: number;
		yswsUsers: number;
		projects: number;
		softwareProjects: number;
		hardwareProjects: number;
		hiddenProjects: number;
		ships: number;
		rollsPaid: number;
		teamMembers: number;
		approvedShips: number;
		approvedCutShips: number;
		sentBackShips: number;
		rejectedShips: number;
		reviewedToday: number;
		approvedToday: number;
		sentBackToday: number;
		rejectedToday: number;
	};
	daily: DailyBucket[];
	recentProjects: RecentProjectRow[];
	recentUsers: RecentUserRow[];
	emojis: Record<string, string>;
};
let adminDashCache: { data: AdminDashPayload; expiresAt: number } | null = null;

export const load: PageServerLoad = async ({ locals, url }) => {
	const { user, access } = await requireStaff(locals, 'adminPages');

	const rawVar = url?.searchParams?.get('v');
	const initialVariation = rawVar === '2' || rawVar === '3' ? rawVar : '1';
	const networkPromise = getAllNetworkStats();

	const nowMs = Date.now();
	if (!process.env.VITEST && adminDashCache && adminDashCache.expiresAt > nowMs) {
		return {
			userName: user.firstName || user.slackUsername || 'staff',
			initialVariation,
			team: access.team,
			log: access.log,
			fulfillment: access.fulfillment,
			quickCheck: access.quickCheck,
			review: access.review,
			fraud: access.fraud,
			admin: access.admin,
			roles: access.roles,
			...adminDashCache.data,
			network: networkPromise
		};
	}

	const stats = {
		// Needs attention
		pendingShips: 0,
		pendingOrders: 0,
		openTickets: 0,
		secondLookShips: 0,
		// Core totals
		rsvps: 0,
		rsvpsAdded: 0,
		rsvpsWaiting: 0,
		users: 0,
		usersToday: 0,
		yswsUsers: 0,
		projects: 0,
		softwareProjects: 0,
		hardwareProjects: 0,
		hiddenProjects: 0,
		ships: 0,
		rollsPaid: 0,
		teamMembers: 0,
		// Review outcomes
		approvedShips: 0,
		approvedCutShips: 0,
		sentBackShips: 0,
		rejectedShips: 0,
		reviewedToday: 0,
		approvedToday: 0,
		sentBackToday: 0,
		rejectedToday: 0
	};

	let daily: DailyBucket[] = [];
	let recentProjects: RecentProjectRow[] = [];
	let recentUsers: RecentUserRow[] = [];
	let emojis: Record<string, string> = {};

	if (hasDatabase()) {
		try {
			const prisma = getPrisma();
			const now = new Date();
			const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
			const sevenDaysAgo = new Date(startOfToday);
			sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

			const [
				pendingShips,
				pendingOrders,
				openTickets,
				rsvpAggRows,
				userAggRows,
				projectAggRows,
				shipAggRows,
				rollsAgg,
				recentShipDates,
				recentReviewDates,
				recentRsvpDates,
				projectRows,
				userRows,
				teamRows
			] = await Promise.all([
				prisma.ship.count({
					where: { status: 'pending', project: { isHidden: false, deletedAt: null } }
				}),
				prisma.shopOrder.count({ where: { status: { in: ['pending', 'approved'] } } }),
				prisma.ticket.count({ where: { status: 'open' } }),
				prisma.$queryRaw<{ total: bigint; added: bigint }[]>`
					SELECT
						COUNT(*) AS total,
						COUNT(*) FILTER (WHERE status = 'added') AS added
					FROM rsvps
				`,
				prisma.$queryRaw<{ total: bigint; today: bigint; ysws: bigint }[]>`
					SELECT
						COUNT(*) AS total,
						COUNT(*) FILTER (WHERE created_at >= ${startOfToday}) AS today,
						COUNT(*) FILTER (WHERE ysws_eligible = true) AS ysws
					FROM users
				`,
				prisma.$queryRaw<{ total: bigint; software: bigint; hardware: bigint; hidden: bigint }[]>`
					SELECT
						COUNT(*) AS total,
						COUNT(*) FILTER (WHERE is_hidden = false AND kind = 'software') AS software,
						COUNT(*) FILTER (WHERE is_hidden = false AND kind = 'hardware') AS hardware,
						COUNT(*) FILTER (WHERE is_hidden = true) AS hidden
					FROM projects
					WHERE deleted_at IS NULL
				`,
				prisma.$queryRaw<{
					total: bigint;
					second_look: bigint;
					approved: bigint;
					approved_cut: bigint;
					sent_back: bigint;
					rejected: bigint;
					rev_today: bigint;
					app_today: bigint;
					sb_today: bigint;
					rej_today: bigint;
				}[]>`
					SELECT
						COUNT(*) AS total,
						COUNT(*) FILTER (WHERE status = 'pending' AND 'second_look' = ANY(flags)) AS second_look,
						COUNT(*) FILTER (WHERE status = 'approved') AS approved,
						COUNT(*) FILTER (WHERE status = 'approved_with_hours_cut') AS approved_cut,
						COUNT(*) FILTER (WHERE status = 'sent_back') AS sent_back,
						COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
						COUNT(*) FILTER (WHERE reviewed_at >= ${startOfToday}) AS rev_today,
						COUNT(*) FILTER (WHERE reviewed_at >= ${startOfToday} AND status IN ('approved', 'approved_with_hours_cut')) AS app_today,
						COUNT(*) FILTER (WHERE reviewed_at >= ${startOfToday} AND status = 'sent_back') AS sb_today,
						COUNT(*) FILTER (WHERE reviewed_at >= ${startOfToday} AND status = 'rejected') AS rej_today
					FROM ships
				`,
				prisma.rollsLedger.aggregate({
					where: { type: 'project_payout' },
					_sum: { amount: true }
				}),
				prisma.$queryRaw<{ day: string; count: bigint }[]>`
					SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day, COUNT(*) AS count
					FROM ships
					WHERE created_at >= ${sevenDaysAgo}
					GROUP BY 1
				`,
				prisma.$queryRaw<{ day: string; count: bigint }[]>`
					SELECT to_char(date_trunc('day', reviewed_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day, COUNT(*) AS count
					FROM ships
					WHERE reviewed_at >= ${sevenDaysAgo}
					GROUP BY 1
				`,
				prisma.$queryRaw<{ day: string; count: bigint }[]>`
					SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day, COUNT(*) AS count
					FROM rsvps
					WHERE created_at >= ${sevenDaysAgo}
					GROUP BY 1
				`,
				prisma.project.findMany({
					where: { deletedAt: null },
					orderBy: { updatedAt: 'desc' },
					take: 20,
					select: {
						id: true,
						name: true,
						description: true,
						kind: true,
						tier: true,
						isHidden: true,
						updatedAt: true,
						user: {
							select: {
								firstName: true,
								lastName: true,
								slackId: true,
								slackUsername: true,
								slackAvatarUrl: true
							}
						},
						_count: { select: { ships: true, journalEntries: true } },
						ships: {
							orderBy: { createdAt: 'desc' },
							take: 1,
							select: { id: true, status: true }
						}
					}
				}),
				prisma.user.findMany({
					orderBy: { createdAt: 'desc' },
					take: 20,
					select: {
						id: true,
						firstName: true,
						lastName: true,
						slackId: true,
						slackUsername: true,
						slackAvatarUrl: true,
						verificationStatus: true,
						yswsEligible: true,
						createdAt: true,
						_count: { select: { projects: true, shopOrders: true } }
					}
				}),
				prisma.teamMember.findMany({ select: { slackUserId: true, roles: true } })
			]);

			const rsvpAgg = rsvpAggRows[0];
			const userAgg = userAggRows[0];
			const projectAgg = projectAggRows[0];
			const shipAgg = shipAggRows[0];

			const rsvps = Number(rsvpAgg?.total ?? 0);
			const rsvpsAdded = Number(rsvpAgg?.added ?? 0);

			stats.pendingShips = pendingShips;
			stats.pendingOrders = pendingOrders;
			stats.openTickets = openTickets;
			stats.secondLookShips = Number(shipAgg?.second_look ?? 0);
			stats.rsvps = rsvps;
			stats.rsvpsAdded = rsvpsAdded;
			stats.rsvpsWaiting = Math.max(0, rsvps - rsvpsAdded);
			stats.users = Number(userAgg?.total ?? 0);
			stats.usersToday = Number(userAgg?.today ?? 0);
			stats.yswsUsers = Number(userAgg?.ysws ?? 0);
			stats.projects = Number(projectAgg?.total ?? 0);
			stats.softwareProjects = Number(projectAgg?.software ?? 0);
			stats.hardwareProjects = Number(projectAgg?.hardware ?? 0);
			stats.hiddenProjects = Number(projectAgg?.hidden ?? 0);
			stats.ships = Number(shipAgg?.total ?? 0);
			stats.rollsPaid = rollsAgg._sum.amount ? Math.round(Number(rollsAgg._sum.amount)) : 0;
			stats.teamMembers = teamRows.length;
			stats.approvedShips = Number(shipAgg?.approved ?? 0);
			stats.approvedCutShips = Number(shipAgg?.approved_cut ?? 0);
			stats.sentBackShips = Number(shipAgg?.sent_back ?? 0);
			stats.rejectedShips = Number(shipAgg?.rejected ?? 0);
			stats.reviewedToday = Number(shipAgg?.rev_today ?? 0);
			stats.approvedToday = Number(shipAgg?.app_today ?? 0);
			stats.sentBackToday = Number(shipAgg?.sb_today ?? 0);
			stats.rejectedToday = Number(shipAgg?.rej_today ?? 0);

			const bucketMap = new Map<string, DailyBucket>();
			for (let i = 0; i < 7; i++) {
				const d = new Date(sevenDaysAgo);
				d.setUTCDate(sevenDaysAgo.getUTCDate() + i);
				const key = d.toISOString().slice(0, 10);
				const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
				bucketMap.set(key, { date: key, label, ships: 0, reviews: 0, rsvps: 0 });
			}
			for (const row of recentShipDates) {
				const b = bucketMap.get(row.day);
				if (b) b.ships += Number(row.count);
			}
			for (const row of recentReviewDates) {
				const b = bucketMap.get(row.day);
				if (b) b.reviews += Number(row.count);
			}
			for (const row of recentRsvpDates) {
				const b = bucketMap.get(row.day);
				if (b) b.rsvps += Number(row.count);
			}
			daily = Array.from(bucketMap.values());

			const rolesBySlack = new Map(teamRows.map((m) => [m.slackUserId, m.roles as string[]]));

			recentProjects = projectRows.map((p) => ({
				id: p.id,
				name: p.name,
				description: p.description,
				kind: p.kind,
				tier: p.tier ? Number(p.tier.replace('tier', '')) : null,
				hidden: p.isHidden,
				makerName: `${p.user.firstName} ${p.user.lastName}`.trim() || 'someone',
				makerUsername: p.user.slackUsername ?? null,
				makerAvatar: p.user.slackAvatarUrl ?? null,
				makerSlackId: p.user.slackId,
				shipCount: p._count.ships,
				journalCount: p._count.journalEntries,
				latestShipStatus: p.ships[0]?.status ?? null,
				latestShipId: p.ships[0]?.id ?? null,
				updatedAt: p.updatedAt.toISOString()
			}));

			recentUsers = userRows.map((u) => ({
				id: u.id,
				name: `${u.firstName} ${u.lastName}`.trim() || u.slackUsername || `user #${u.id}`,
				slackId: u.slackId,
				slackUsername: u.slackUsername,
				avatar: u.slackAvatarUrl ?? null,
				verificationStatus: u.verificationStatus,
				yswsEligible: u.yswsEligible,
				projectCount: u._count.projects,
				orderCount: u._count.shopOrders,
				roles: u.slackId ? (rolesBySlack.get(u.slackId) ?? []) : [],
				createdAt: u.createdAt.toISOString()
			}));

			if (recentProjects.length > 0) {
				emojis = await resolveMarkdownEmojis(recentProjects.map((p) => p.name).join(' ')).catch(
					() => ({})
				);
			}
			if (!process.env.VITEST) {
				adminDashCache = {
					data: { stats, daily, recentProjects, recentUsers, emojis },
					expiresAt: Date.now() + ADMIN_DASH_CACHE_TTL_MS
				};
			}
		} catch {
			// fall back to zeroed stats if database is unavailable
		}
	}

	return {
		userName: user.firstName || user.slackUsername || 'staff',
		initialVariation,
		team: access.team,
		log: access.log,
		fulfillment: access.fulfillment,
		quickCheck: access.quickCheck,
		review: access.review,
		fraud: access.fraud,
		admin: access.admin,
		roles: access.roles,
		stats,
		daily,
		recentProjects,
		recentUsers,
		emojis,
		network: networkPromise
	};
};
