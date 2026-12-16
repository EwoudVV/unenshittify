import { requireStaff } from '#lib/server/access.ts';
import { buildAuditWhere, parseAuditFilters } from '#lib/server/adminLog.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { slackProfiles } from '#lib/server/slackProfiles.ts';
import type { PageServerLoad } from './$types';

const PER_PAGE = 50;
/** longer details get cut here. the whole thing stays in the database */
const DETAILS_MAX = 200;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** ?before=<id> from the older link. anything else is the newest page */
function cursorFrom(raw: string | null): number | null {
	if (!raw || !/^\d{1,10}$/.test(raw)) return null;
	const id = Number(raw);
	// ids are postgres ints
	return id > 0 && id <= 2_147_483_647 ? id : null;
}

function pageFrom(raw: string | null): number {
	if (!raw || !/^\d{1,6}$/.test(raw)) return 1;
	const n = Number(raw);
	return n >= 1 ? n : 1;
}

/** like dec 6, 18:04. in utc, so it reads the same for everyone on the team */
function shortWhen(date: Date): string {
	return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.toISOString().slice(11, 16)}`;
}

/** the details on one line, cut to about 200 characters. nothing for an empty {} */
function compactDetails(details: unknown): string | null {
	const text = JSON.stringify(details) ?? '';
	if (['', '{}', '[]', 'null'].includes(text)) return null;
	// by characters, so an emoji in a project name doesnt get cut in half
	const chars = Array.from(text);
	return chars.length > DETAILS_MAX ? `${chars.slice(0, DETAILS_MAX - 1).join('')}…` : text;
}

const unique = <T>(values: T[]) => [...new Set(values)];

/** a role change as +added −removed, like "+reviewer −admin". null if its not one */
function roleChange(details: unknown): string | null {
	if (!details || typeof details !== 'object') return null;
	const { before, after } = details as { before?: unknown; after?: unknown };
	if (!Array.isArray(before) || !Array.isArray(after)) return null;
	const added = after.filter((role) => !before.includes(role)).map((role) => `+${String(role)}`);
	const removed = before.filter((role) => !after.includes(role)).map((role) => `−${String(role)}`);
	return [...added, ...removed].join(' ') || null;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	await requireStaff(locals, 'log');
	const before = cursorFrom(url.searchParams.get('before'));
	const page = before ? 1 : pageFrom(url.searchParams.get('page'));
	const filters = parseAuditFilters(url.searchParams);
	const prisma = getPrisma();

	let roleSlackIds: string[] | null = null;
	if (filters.role !== 'all' && typeof prisma.teamMember.findMany === 'function') {
		const holders = await prisma.teamMember.findMany({
			where: { roles: { has: filters.role } },
			select: { slackUserId: true }
		});
		roleSlackIds = holders.map((h) => h.slackUserId);
	}

	const where = buildAuditWhere(filters, before, roleSlackIds);
	const countWhere = buildAuditWhere(filters, null, roleSlackIds);

	const [rows, totalCount] = await Promise.all([
		prisma.auditEvent.findMany({
			where,
			orderBy: { id: 'desc' },
			...(before === null && page > 1 ? { skip: (page - 1) * PER_PAGE } : {}),
			take: PER_PAGE + 1,
			select: {
				id: true,
				createdAt: true,
				actorType: true,
				actorId: true,
				action: true,
				targetType: true,
				targetId: true,
				projectId: true,
				details: true
			}
		}),
		typeof prisma.auditEvent.count === 'function'
			? prisma.auditEvent.count({ where: countWhere })
			: Promise.resolve<number | null>(null)
	]);

	const events = rows.slice(0, PER_PAGE);
	const resolvedTotal = totalCount ?? events.length;
	const totalPages = Math.max(1, Math.ceil(resolvedTotal / PER_PAGE));

	// who did it: users by users.id, staff by slack id. everyone else is just their actor id
	const userIds = unique(
		events
			.filter((event) => event.actorType === 'user' && /^\d{1,9}$/.test(event.actorId))
			.map((event) => Number(event.actorId))
	);
	const slackIds = unique(
		events.filter((event) => event.actorType === 'staff').map((event) => event.actorId)
	);
	const projectIds = unique(
		events.flatMap((event) => (event.projectId === null ? [] : [event.projectId]))
	);
	const memberIds = events
		.filter((event) => event.targetType === 'team_member')
		.map((event) => event.targetId);
	const allSlackLookup = unique([...slackIds, ...memberIds]);

	// only names, usernames, and avatars; never addresses or birthdays
	const [people, projects, teamRows] = await Promise.all([
		userIds.length + allSlackLookup.length > 0
			? prisma.user.findMany({
					where: {
						OR: [{ id: { in: userIds } }, { slackId: { in: allSlackLookup } }]
					},
					select: {
						id: true,
						slackId: true,
						firstName: true,
						lastName: true,
						slackUsername: true,
						slackAvatarUrl: true
					}
				})
			: [],
		projectIds.length > 0
			? prisma.project.findMany({
					where: { id: { in: projectIds } },
					select: { id: true, name: true }
				})
			: [],
		slackIds.length > 0 && typeof prisma.teamMember.findMany === 'function'
			? prisma.teamMember.findMany({
					where: { slackUserId: { in: slackIds } },
					select: { slackUserId: true, roles: true }
				})
			: []
	]);
	const byUserId = new Map(people.map((person) => [String(person.id), person]));
	const bySlackId = new Map(people.map((person) => [person.slackId, person.firstName]));
	const userBySlack = new Map(
		people
			.filter((p): p is typeof p & { slackId: string } => Boolean(p.slackId))
			.map((p) => [p.slackId, p])
	);
	const rolesBySlack = new Map(teamRows.map((t) => [t.slackUserId, t.roles]));
	// everyone by their slack name, makers too, so one person reads the same in every row.
	// staff who never logged in to the site get theirs as well
	// and whose roles changed, so those rows say a name too
	const profiles = await slackProfiles(
		unique([
			...slackIds,
			...people.flatMap((person) => (person.slackId ? [person.slackId] : [])),
			...memberIds
		])
	);
	const projectNames = new Map(projects.map((project) => [project.id, project.name]));

	function formatActor(
		person: (typeof people)[number] | undefined,
		slackId: string | null,
		fallback: string
	): string {
		if (person?.slackUsername) return `@${person.slackUsername}`;
		const slackName = slackId ? profiles.get(slackId)?.name : undefined;
		return slackName || person?.firstName || fallback;
	}

	function formatTargetMember(slackId: string): string {
		const u = userBySlack.get(slackId);
		const fullName =
			[u?.firstName, u?.lastName].filter(Boolean).join(' ').trim() ||
			profiles.get(slackId)?.name ||
			'';
		if (fullName && u?.slackUsername) return `${fullName} (@${u.slackUsername})`;
		if (u?.slackUsername) return `@${u.slackUsername}`;
		if (fullName) return fullName;
		return slackId;
	}

	function actorRoleLabel(event: (typeof events)[number]): string | null {
		if (event.actorType !== 'staff') return null;
		const roles = rolesBySlack.get(event.actorId);
		if (!roles || roles.length === 0) return 'staff';
		if (event.action.startsWith('admin.') && roles.includes('admin')) return 'admin';
		if (
			(event.action.startsWith('review.') || event.action.startsWith('ship.')) &&
			roles.includes('reviewer')
		) {
			return 'reviewer';
		}
		if (
			(event.action.startsWith('order.') || event.action.startsWith('fulfillment.')) &&
			roles.includes('fulfillment')
		) {
			return 'fulfillment';
		}
		if (event.action.startsWith('team.') && roles.includes('team')) return 'team';
		if (roles.includes('admin')) return 'admin';
		return roles[0];
	}

	function who(event: (typeof events)[number]): string {
		if (event.actorType === 'user') {
			const person = byUserId.get(event.actorId);
			return formatActor(person, person?.slackId ?? null, `user ${event.actorId}`);
		}
		if (event.actorType === 'staff') {
			const person = userBySlack.get(event.actorId);
			return formatActor(person, event.actorId, bySlackId.get(event.actorId) || event.actorId);
		}
		return event.actorId;
	}

	function avatarFor(event: (typeof events)[number]): string | null {
		if (event.actorType === 'user') {
			const person = byUserId.get(event.actorId);
			return (
				(person?.slackId ? profiles.get(person.slackId)?.avatar : null) ??
				person?.slackAvatarUrl ??
				null
			);
		}
		if (event.actorType === 'staff') {
			return profiles.get(event.actorId)?.avatar ?? userBySlack.get(event.actorId)?.slackAvatarUrl ?? null;
		}
		return null;
	}

	const meta: Record<
		number,
		{
			actorType: string;
			actorId: string;
			actorRole: string | null;
			avatar: string | null;
			targetType: string;
			targetId: string;
			rawDetails: unknown;
		}
	> = {};

	for (const event of events) {
		meta[event.id] = {
			actorType: event.actorType,
			actorId: event.actorId,
			actorRole: actorRoleLabel(event),
			avatar: avatarFor(event),
			targetType: event.targetType,
			targetId: event.targetId,
			rawDetails: event.details
		};
	}

	return {
		events: events.map((event) => ({
			id: event.id,
			at: event.createdAt.toISOString(),
			when: shortWhen(event.createdAt),
			who: who(event),
			action: event.action,
			// a project shows as a link to it instead
			target:
				event.targetType === 'project' && event.projectId !== null
					? null
					: event.targetType === 'team_member'
						? `team member ${formatTargetMember(event.targetId)}`
						: `${event.targetType.replaceAll('_', ' ')} ${event.targetId}`,
			project:
				event.projectId === null
					? null
					: {
							id: event.projectId,
							text: `project ${projectNames.get(event.projectId) ?? event.projectId}`
						},
			details:
				(event.action.startsWith('team.') ? roleChange(event.details) : null) ??
				compactDetails(event.details)
		})),
		meta,
		filters,
		totalCount: resolvedTotal,
		page,
		totalPages,
		paged: before !== null || page > 1,
		older: rows.length > PER_PAGE ? events[events.length - 1].id : null
	};
};
