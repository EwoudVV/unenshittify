import { requireStaff } from '#lib/server/access.ts';
import { hasDatabase } from '#lib/server/auth/config.ts';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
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
	kind: string;
	tier: number | null;
	hidden: boolean;
	makerName: string;
	makerSlackId: string | null;
	latestShipStatus: string | null;
	latestShipId: number | null;
	updatedAt: string;
}

export interface RecentUserRow {
	id: number;
	name: string;
	slackId: string | null;
	slackUsername: string | null;
	verificationStatus: string | null;
	yswsEligible: boolean;
	projectCount: number;
	roles: string[];
	createdAt: string;
}

export interface RecentLogRow {
	id: number;
	action: string;
	targetType: string;
	targetId: string;
	projectId: number | null;
	createdAt: string;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const { user, access } = await requireStaff(locals, 'adminPages');

	const rawVar = url?.searchParams?.get('v');
	const initialVariation = rawVar === '2' || rawVar === '3' ? rawVar : '1';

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
	let recentLogs: RecentLogRow[] = [];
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
				secondLookShips,
				rsvps,
				rsvpsAdded,
				users,
				usersToday,
				yswsUsers,
				projects,
				softwareProjects,
				hardwareProjects,
				hiddenProjects,
				ships,
				approvedShips,
				approvedCutShips,
				sentBackShips,
				rejectedShips,
				reviewedToday,
				approvedToday,
				sentBackToday,
				rejectedToday,
				teamMembers,
				rollsAgg,
				recentShipDates,
				recentReviewDates,
				recentRsvpDates,
				projectRows,
				userRows,
				teamRows,
				logRows
			] = await Promise.all([
				prisma.ship.count({
					where: { status: 'pending', project: { isHidden: false, deletedAt: null } }
				}),
				prisma.shopOrder.count({ where: { status: { in: ['pending', 'approved'] } } }),
				prisma.ticket.count({ where: { status: 'open' } }),
				prisma.ship.count({
					where: { status: 'pending', flags: { has: 'second_look' } }
				}),
				prisma.rsvp.count(),
				prisma.rsvp.count({ where: { status: 'added' } }),
				prisma.user.count(),
				prisma.user.count({ where: { createdAt: { gte: startOfToday } } }),
				prisma.user.count({ where: { yswsEligible: true } }),
				prisma.project.count({ where: { deletedAt: null } }),
				prisma.project.count({ where: { deletedAt: null, isHidden: false, kind: 'software' } }),
				prisma.project.count({ where: { deletedAt: null, isHidden: false, kind: 'hardware' } }),
				prisma.project.count({ where: { deletedAt: null, isHidden: true } }),
				prisma.ship.count(),
				prisma.ship.count({ where: { status: 'approved' } }),
				prisma.ship.count({ where: { status: 'approved_with_hours_cut' } }),
				prisma.ship.count({ where: { status: 'sent_back' } }),
				prisma.ship.count({ where: { status: 'rejected' } }),
				prisma.ship.count({ where: { reviewedAt: { gte: startOfToday } } }),
				prisma.ship.count({
					where: {
						reviewedAt: { gte: startOfToday },
						status: { in: ['approved', 'approved_with_hours_cut'] }
					}
				}),
				prisma.ship.count({ where: { reviewedAt: { gte: startOfToday }, status: 'sent_back' } }),
				prisma.ship.count({ where: { reviewedAt: { gte: startOfToday }, status: 'rejected' } }),
				prisma.teamMember.count(),
				prisma.rollsLedger.aggregate({
					where: { type: 'project_payout' },
					_sum: { amount: true }
				}),
				prisma.ship.findMany({
					where: { createdAt: { gte: sevenDaysAgo } },
					select: { createdAt: true }
				}),
				prisma.ship.findMany({
					where: { reviewedAt: { gte: sevenDaysAgo } },
					select: { reviewedAt: true }
				}),
				prisma.rsvp.findMany({
					where: { createdAt: { gte: sevenDaysAgo } },
					select: { createdAt: true }
				}),
				prisma.project.findMany({
					where: { deletedAt: null },
					orderBy: { updatedAt: 'desc' },
					take: 10,
					include: {
						user: { select: { firstName: true, lastName: true, slackId: true } },
						ships: {
							orderBy: { createdAt: 'desc' },
							take: 1,
							select: { id: true, status: true }
						}
					}
				}),
				prisma.user.findMany({
					orderBy: { createdAt: 'desc' },
					take: 10,
					select: {
						id: true,
						firstName: true,
						lastName: true,
						slackId: true,
						slackUsername: true,
						verificationStatus: true,
						yswsEligible: true,
						createdAt: true,
						_count: { select: { projects: true } }
					}
				}),
				prisma.teamMember.findMany({ select: { slackUserId: true, roles: true } }),
				access.log
					? prisma.auditEvent.findMany({
							orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
							take: 8,
							select: {
								id: true,
								action: true,
								targetType: true,
								targetId: true,
								projectId: true,
								createdAt: true
							}
						})
					: Promise.resolve([])
			]);

			stats.pendingShips = pendingShips;
			stats.pendingOrders = pendingOrders;
			stats.openTickets = openTickets;
			stats.secondLookShips = secondLookShips;
			stats.rsvps = rsvps;
			stats.rsvpsAdded = rsvpsAdded;
			stats.rsvpsWaiting = Math.max(0, rsvps - rsvpsAdded);
			stats.users = users;
			stats.usersToday = usersToday;
			stats.yswsUsers = yswsUsers;
			stats.projects = projects;
			stats.softwareProjects = softwareProjects;
			stats.hardwareProjects = hardwareProjects;
			stats.hiddenProjects = hiddenProjects;
			stats.ships = ships;
			stats.rollsPaid = rollsAgg._sum.amount ? Math.round(Number(rollsAgg._sum.amount)) : 0;
			stats.teamMembers = teamMembers;
			stats.approvedShips = approvedShips;
			stats.approvedCutShips = approvedCutShips;
			stats.sentBackShips = sentBackShips;
			stats.rejectedShips = rejectedShips;
			stats.reviewedToday = reviewedToday;
			stats.approvedToday = approvedToday;
			stats.sentBackToday = sentBackToday;
			stats.rejectedToday = rejectedToday;

			const bucketMap = new Map<string, DailyBucket>();
			for (let i = 0; i < 7; i++) {
				const d = new Date(sevenDaysAgo);
				d.setUTCDate(sevenDaysAgo.getUTCDate() + i);
				const key = d.toISOString().slice(0, 10);
				const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
				bucketMap.set(key, { date: key, label, ships: 0, reviews: 0, rsvps: 0 });
			}
			for (const row of recentShipDates) {
				const b = bucketMap.get(row.createdAt.toISOString().slice(0, 10));
				if (b) b.ships += 1;
			}
			for (const row of recentReviewDates) {
				if (!row.reviewedAt) continue;
				const b = bucketMap.get(row.reviewedAt.toISOString().slice(0, 10));
				if (b) b.reviews += 1;
			}
			for (const row of recentRsvpDates) {
				const b = bucketMap.get(row.createdAt.toISOString().slice(0, 10));
				if (b) b.rsvps += 1;
			}
			daily = Array.from(bucketMap.values());

			const rolesBySlack = new Map(teamRows.map((m) => [m.slackUserId, m.roles as string[]]));

			recentProjects = projectRows.map((p) => ({
				id: p.id,
				name: p.name,
				kind: p.kind,
				tier: p.tier ? Number(p.tier.replace('tier', '')) : null,
				hidden: p.isHidden,
				makerName: `${p.user.firstName} ${p.user.lastName}`.trim() || 'someone',
				makerSlackId: p.user.slackId,
				latestShipStatus: p.ships[0]?.status ?? null,
				latestShipId: p.ships[0]?.id ?? null,
				updatedAt: p.updatedAt.toISOString()
			}));

			recentUsers = userRows.map((u) => ({
				id: u.id,
				name: `${u.firstName} ${u.lastName}`.trim() || u.slackUsername || `user #${u.id}`,
				slackId: u.slackId,
				slackUsername: u.slackUsername,
				verificationStatus: u.verificationStatus,
				yswsEligible: u.yswsEligible,
				projectCount: u._count.projects,
				roles: u.slackId ? (rolesBySlack.get(u.slackId) ?? []) : [],
				createdAt: u.createdAt.toISOString()
			}));

			recentLogs = logRows.map((ev) => ({
				id: ev.id,
				action: ev.action,
				targetType: ev.targetType,
				targetId: ev.targetId,
				projectId: ev.projectId,
				createdAt: ev.createdAt.toISOString()
			}));

			if (recentProjects.length > 0) {
				emojis = await resolveMarkdownEmojis(recentProjects.map((p) => p.name).join(' ')).catch(
					() => ({})
				);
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
		recentLogs,
		emojis
	};
};
