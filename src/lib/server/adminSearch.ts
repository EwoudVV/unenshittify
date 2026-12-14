import type { StaffAccess } from './access.ts';
import { hasDatabase } from './auth/config.ts';
import { getPrisma } from './prisma.ts';

export type SearchScope = 'all' | 'projects' | 'users' | 'ids';
export type IdKindFilter = 'all' | 'project' | 'order' | 'ship' | 'request' | 'user';

export interface ProjectSearchResult {
	id: number;
	name: string;
	kind: string;
	tier: number | null;
	hidden: boolean;
	deleted: boolean;
	makerName: string;
	makerSlackId: string | null;
	shipCount: number;
	createdAt: string;
}

export interface UserSearchResult {
	id: number;
	name: string;
	slackId: string | null;
	slackUsername: string | null;
	avatar?: string | null;
	githubUsername: string | null;
	verificationStatus: string | null;
	yswsEligible: boolean;
	shopUnlocked: boolean;
	projectCount: number;
	roles: string[];
	createdAt: string;
}

export interface IdSearchResult {
	kind: 'project' | 'order' | 'ship' | 'grant_request' | 'shop_grant_request' | 'user';
	id: number;
	title: string;
	subtitle: string;
	href: string;
}

export function parseSearchScope(raw: string | null): SearchScope {
	if (raw === 'projects' || raw === 'users' || raw === 'ids') return raw;
	return 'all';
}

export function parseIdKindFilter(raw: string | null): IdKindFilter {
	if (
		raw === 'project' ||
		raw === 'order' ||
		raw === 'ship' ||
		raw === 'request' ||
		raw === 'user'
	) {
		return raw;
	}
	return 'all';
}

export async function searchAdminRecords(
	query: string,
	scope: SearchScope,
	access: Pick<StaffAccess, 'personalInfo'>,
	limit = 25,
	idKind: IdKindFilter = 'all'
): Promise<{
	projects: ProjectSearchResult[];
	users: UserSearchResult[];
	ids: IdSearchResult[];
}> {
	const q = query.trim();
	if (!q || !hasDatabase()) {
		return { projects: [], users: [], ids: [] };
	}

	const prisma = getPrisma();
	const stripped = q.startsWith('#') ? q.slice(1).trim() : q;
	const numericId = /^\d+$/.test(stripped) ? Number(stripped) : null;
	const validId =
		numericId !== null && Number.isSafeInteger(numericId) && numericId > 0 ? numericId : null;

	if (scope === 'ids') {
		if (validId === null) {
			return { projects: [], users: [], ids: [] };
		}

		const [project, order, ship, grantReq, shopGrantReq, user] = await Promise.all([
			idKind === 'all' || idKind === 'project'
				? prisma.project.findUnique({
						where: { id: validId },
						include: { user: { select: { firstName: true, lastName: true } } }
					})
				: Promise.resolve(null),
			idKind === 'all' || idKind === 'order'
				? (prisma.shopOrder?.findUnique({
						where: { id: validId },
						include: {
							user: { select: { firstName: true, lastName: true } },
							shopItem: { select: { name: true } }
						}
					}) ?? Promise.resolve(null))
				: Promise.resolve(null),
			idKind === 'all' || idKind === 'ship'
				? (prisma.ship?.findUnique({
						where: { id: validId },
						include: { project: { select: { name: true } } }
					}) ?? Promise.resolve(null))
				: Promise.resolve(null),
			idKind === 'all' || idKind === 'request'
				? (prisma.grantRequest?.findUnique({
						where: { id: validId },
						include: { project: { select: { id: true, name: true } } }
					}) ?? Promise.resolve(null))
				: Promise.resolve(null),
			idKind === 'all' || idKind === 'request'
				? (prisma.shopGrantRequest?.findUnique({
						where: { id: validId },
						include: { user: { select: { firstName: true, lastName: true } } }
					}) ?? Promise.resolve(null))
				: Promise.resolve(null),
			idKind === 'all' || idKind === 'user'
				? prisma.user.findUnique({
						where: { id: validId },
						select: { id: true, firstName: true, lastName: true, slackUsername: true, slackId: true }
					})
				: Promise.resolve(null)
		]);

		const ids: IdSearchResult[] = [];
		if (project) {
			const maker = `${project.user.firstName} ${project.user.lastName}`.trim() || 'someone';
			ids.push({
				kind: 'project',
				id: project.id,
				title: project.name,
				subtitle: `project #${project.id} · by ${maker}`,
				href: `/admin/projects/${project.id}`
			});
		}
		if (order) {
			const buyer = `${order.user.firstName} ${order.user.lastName}`.trim() || 'someone';
			ids.push({
				kind: 'order',
				id: order.id,
				title: `${order.shopItem.name} (${order.status})`,
				subtitle: `order #${order.id} · ${buyer}`,
				href: `/fulfillment/orders/${order.id}`
			});
		}
		if (ship) {
			ids.push({
				kind: 'ship',
				id: ship.id,
				title: `${ship.project.name} (${ship.status})`,
				subtitle: `ship #${ship.id}`,
				href: `/review/${ship.id}`
			});
		}
		if (grantReq) {
			ids.push({
				kind: 'grant_request',
				id: grantReq.id,
				title: `$${Number(grantReq.amountUsd).toFixed(2)} for ${grantReq.project.name}`,
				subtitle: `grant request #${grantReq.id} · ${grantReq.status}`,
				href: `/admin/projects/${grantReq.project.id}`
			});
		}
		if (shopGrantReq) {
			const maker = `${shopGrantReq.user.firstName} ${shopGrantReq.user.lastName}`.trim() || 'someone';
			ids.push({
				kind: 'shop_grant_request',
				id: shopGrantReq.id,
				title: `${shopGrantReq.type} grant request (${shopGrantReq.status})`,
				subtitle: `shop request #${shopGrantReq.id} · ${maker}`,
				href: '/fulfillment'
			});
		}
		if (user) {
			const name = `${user.firstName} ${user.lastName}`.trim() || user.slackUsername || `user #${user.id}`;
			ids.push({
				kind: 'user',
				id: user.id,
				title: name,
				subtitle: `user #${user.id}${user.slackUsername ? ` · @${user.slackUsername}` : ''}`,
				href: `/admin/search?q=${encodeURIComponent(user.slackId || String(user.id))}&type=users`
			});
		}

		return { projects: [], users: [], ids };
	}

	const [projectRows, userRows] = await Promise.all([
		scope === 'all' || scope === 'projects'
			? prisma.project.findMany({
					where: {
						OR: [
							...(validId !== null ? [{ id: validId }] : []),
							{ name: { contains: q, mode: 'insensitive' } },
							{ description: { contains: q, mode: 'insensitive' } },
							{ repoUrl: { contains: q, mode: 'insensitive' } },
							{
								user: {
									OR: [
										{ firstName: { contains: q, mode: 'insensitive' } },
										{ lastName: { contains: q, mode: 'insensitive' } },
										{ slackUsername: { contains: q, mode: 'insensitive' } },
										{ slackId: { equals: q, mode: 'insensitive' } }
									]
								}
							}
						]
					},
					orderBy: { updatedAt: 'desc' },
					take: limit,
					include: {
						user: { select: { firstName: true, lastName: true, slackId: true } },
						_count: { select: { ships: true } }
					}
				})
			: Promise.resolve([]),
		scope === 'all' || scope === 'users'
			? prisma.user.findMany({
					where: {
						OR: [
							...(validId !== null ? [{ id: validId }] : []),
							{ firstName: { contains: q, mode: 'insensitive' } },
							{ lastName: { contains: q, mode: 'insensitive' } },
							{ slackUsername: { contains: q, mode: 'insensitive' } },
							{ githubUsername: { contains: q, mode: 'insensitive' } },
							{ slackId: { equals: q, mode: 'insensitive' } },
							{ hcaId: { equals: q, mode: 'insensitive' } },
							...(access.personalInfo
								? [{ email: { contains: q, mode: 'insensitive' as const } }]
								: [])
						]
					},
					orderBy: { createdAt: 'desc' },
					take: limit,
					select: {
						id: true,
						firstName: true,
						lastName: true,
						slackId: true,
						slackUsername: true,
						slackAvatarUrl: true,
						githubUsername: true,
						verificationStatus: true,
						yswsEligible: true,
						shopUnlocked: true,
						createdAt: true,
						_count: { select: { projects: true } }
					}
				})
			: Promise.resolve([])
	]);

	const slackIds = userRows.map((u) => u.slackId).filter((id): id is string => Boolean(id));
	const teamRows =
		slackIds.length > 0
			? await prisma.teamMember.findMany({
					where: { slackUserId: { in: slackIds } },
					select: { slackUserId: true, roles: true }
				})
			: [];
	const rolesBySlack = new Map(teamRows.map((m) => [m.slackUserId, m.roles as string[]]));

	return {
		projects: projectRows.map((p) => ({
			id: p.id,
			name: p.name,
			kind: p.kind,
			tier: p.tier ? Number(p.tier.replace('tier', '')) : null,
			hidden: p.isHidden,
			deleted: p.deletedAt !== null,
			makerName: `${p.user.firstName} ${p.user.lastName}`.trim() || 'someone',
			makerSlackId: p.user.slackId,
			shipCount: p._count.ships,
			createdAt: p.createdAt.toISOString()
		})),
		users: userRows.map((u) => ({
			id: u.id,
			name: `${u.firstName} ${u.lastName}`.trim() || u.slackUsername || `user #${u.id}`,
			slackId: u.slackId,
			slackUsername: u.slackUsername,
			...(u.slackAvatarUrl ? { avatar: u.slackAvatarUrl } : {}),
			githubUsername: u.githubUsername,
			verificationStatus: u.verificationStatus,
			yswsEligible: u.yswsEligible,
			shopUnlocked: u.shopUnlocked,
			projectCount: u._count.projects,
			roles: u.slackId ? (rolesBySlack.get(u.slackId) ?? []) : [],
			createdAt: u.createdAt.toISOString()
		})),
		ids: []
	};
}
