import type { Prisma } from '@prisma/client';
import { parsePgIntId } from '#lib/server/randomId.ts';

export const LOG_CATEGORIES = [
	'all',
	'team',
	'admin',
	'projects',
	'ships',
	'orders',
	'tickets',
	'security'
] as const;
export const LOG_ACTORS = ['all', 'staff', 'user', 'bot'] as const;
export const LOG_IMPACTS = ['all', 'created', 'updated', 'deleted'] as const;
export const LOG_TARGETS = ['all', 'team_member', 'project', 'site', 'ship', 'order'] as const;
export const LOG_ROLES = [
	'all',
	'admin',
	'reviewer',
	'fulfillment',
	'team',
	'fraud',
	'support'
] as const;
export const LOG_RANGES = ['all', '1h', '24h', '7d', '30d', 'custom'] as const;

export type LogCategoryFilter = (typeof LOG_CATEGORIES)[number];
export type LogActorFilter = (typeof LOG_ACTORS)[number];
export type LogImpactFilter = (typeof LOG_IMPACTS)[number];
export type LogTargetFilter = (typeof LOG_TARGETS)[number];
export type LogRoleFilter = (typeof LOG_ROLES)[number];
export type LogRangeFilter = (typeof LOG_RANGES)[number];

export interface ParsedAuditFilters {
	q: string;
	category: LogCategoryFilter;
	actor: LogActorFilter;
	impact: LogImpactFilter;
	target: LogTargetFilter;
	role: LogRoleFilter;
	range: LogRangeFilter;
	from: string;
	to: string;
}

function pickEnum<const T extends readonly string[]>(
	raw: string | null,
	allowed: T,
	fallback: T[number]
): T[number] {
	return raw && (allowed as readonly string[]).includes(raw) ? raw : fallback;
}

function parseIsoDate(raw: string | null): Date | null {
	if (!raw) return null;
	const d = new Date(raw);
	return Number.isNaN(d.getTime()) ? null : d;
}

export function parseAuditFilters(params: URLSearchParams): ParsedAuditFilters {
	const q = (params.get('q') ?? '').trim().slice(0, 120);
	const category = pickEnum(params.get('category'), LOG_CATEGORIES, 'all');
	const actor = pickEnum(params.get('actor'), LOG_ACTORS, 'all');
	const impact = pickEnum(params.get('impact'), LOG_IMPACTS, 'all');
	const target = pickEnum(params.get('target'), LOG_TARGETS, 'all');
	const role = pickEnum(params.get('role'), LOG_ROLES, 'all');
	const fromRaw = (params.get('from') ?? '').trim();
	const toRaw = (params.get('to') ?? '').trim();
	const hasCustom = Boolean(parseIsoDate(fromRaw) || parseIsoDate(toRaw));
	const range = hasCustom ? 'custom' : pickEnum(params.get('range'), LOG_RANGES, 'all');

	return {
		q,
		category,
		actor,
		impact,
		target,
		role,
		range,
		from: hasCustom ? fromRaw : '',
		to: hasCustom ? toRaw : ''
	};
}

function categoryWhere(category: LogCategoryFilter): Prisma.AuditEventWhereInput | null {
	switch (category) {
		case 'team':
			return { action: { startsWith: 'team.' } };
		case 'admin':
			return { action: { startsWith: 'admin.' } };
		case 'projects':
			return { action: { startsWith: 'project.' } };
		case 'ships':
			return { OR: [{ action: { startsWith: 'ship.' } }, { action: { startsWith: 'review.' } }] };
		case 'orders':
			return {
				OR: [{ action: { startsWith: 'order.' } }, { action: { startsWith: 'fulfillment.' } }]
			};
		case 'tickets':
			return { OR: [{ action: { startsWith: 'ticket.' } }, { action: { startsWith: 'support.' } }] };
		case 'security':
			return {
				OR: [
					{ action: { startsWith: 'admin.passkey' } },
					{ action: 'admin.lockdown' },
					{ action: 'admin.revoke_sessions' },
					{ action: 'admin.maintenance' }
				]
			};
		default:
			return null;
	}
}

function impactWhere(impact: LogImpactFilter): Prisma.AuditEventWhereInput | null {
	if (impact === 'created') {
		return {
			OR: [
				{ action: { contains: 'add' } },
				{ action: { contains: 'create' } },
				{ action: { contains: 'approve' } },
				{ action: { contains: 'register' } },
				{ action: { contains: 'resolve' } }
			]
		};
	}
	if (impact === 'updated') {
		return {
			OR: [
				{ action: { contains: 'update' } },
				{ action: { contains: 'roles' } },
				{ action: { contains: 'banner' } },
				{ action: { contains: 'maintenance' } }
			]
		};
	}
	if (impact === 'deleted') {
		return {
			OR: [
				{ action: { contains: 'remove' } },
				{ action: { contains: 'delete' } },
				{ action: { contains: 'reject' } },
				{ action: { contains: 'revoke' } },
				{ action: { contains: 'lockdown' } },
				{ action: { contains: 'freeze' } }
			]
		};
	}
	return null;
}

function targetWhere(target: LogTargetFilter): Prisma.AuditEventWhereInput | null {
	if (target === 'all') return null;
	if (target === 'site') {
		return {
			targetType: { in: ['site', 'banner', 'passkey', 'session', 'maintenance', 'lockdown'] }
		};
	}
	return { targetType: target };
}

function rangeSince(range: LogRangeFilter): Date | null {
	const now = Date.now();
	if (range === '1h') return new Date(now - 60 * 60 * 1000);
	if (range === '24h') return new Date(now - 24 * 60 * 60 * 1000);
	if (range === '7d') return new Date(now - 7 * 24 * 60 * 60 * 1000);
	if (range === '30d') return new Date(now - 30 * 24 * 60 * 60 * 1000);
	return null;
}

export function buildAuditWhere(
	filters: ParsedAuditFilters,
	before: number | null = null,
	roleSlackIds: string[] | null = null
): Prisma.AuditEventWhereInput {
	const andClauses: Prisma.AuditEventWhereInput[] = [];
	if (before) andClauses.push({ id: { lt: before } });
	const catWhere = categoryWhere(filters.category);
	if (catWhere) andClauses.push(catWhere);
	if (filters.actor !== 'all') andClauses.push({ actorType: filters.actor });
	const impWhere = impactWhere(filters.impact);
	if (impWhere) andClauses.push(impWhere);
	const tgtWhere = targetWhere(filters.target);
	if (tgtWhere) andClauses.push(tgtWhere);
	if (filters.role !== 'all' && roleSlackIds !== null) {
		andClauses.push({ actorType: 'staff', actorId: { in: roleSlackIds } });
	}

	const fromDate = parseIsoDate(filters.from);
	const toDate = parseIsoDate(filters.to);
	if (fromDate || toDate) {
		andClauses.push({
			createdAt: {
				...(fromDate ? { gte: fromDate } : {}),
				...(toDate ? { lte: toDate } : {})
			}
		});
	} else {
		const since = rangeSince(filters.range);
		if (since) andClauses.push({ createdAt: { gte: since } });
	}

	if (filters.q) {
		const num = parsePgIntId(filters.q);
		andClauses.push({
			OR: [
				{ action: { contains: filters.q, mode: 'insensitive' } },
				{ actorId: { contains: filters.q, mode: 'insensitive' } },
				{ targetType: { contains: filters.q, mode: 'insensitive' } },
				{ targetId: { contains: filters.q, mode: 'insensitive' } },
				...(num !== null ? [{ projectId: num }, { id: num }] : [])
			]
		});
	}

	if (andClauses.length === 0) return {};
	if (andClauses.length === 1) return andClauses[0];
	return { AND: andClauses };
}
