import { requireStaff } from '#lib/server/access.ts';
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
	const prisma = getPrisma();

	// one more than a page, to know if theres an older one
	const rows = await prisma.auditEvent.findMany({
		where: before ? { id: { lt: before } } : {},
		orderBy: { id: 'desc' },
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
	});
	const events = rows.slice(0, PER_PAGE);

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

	// only first names and project names, this page never loads addresses or birthdays
	const [people, projects] = await Promise.all([
		userIds.length + slackIds.length > 0
			? prisma.user.findMany({
					where: { OR: [{ id: { in: userIds } }, { slackId: { in: slackIds } }] },
					select: { id: true, slackId: true, firstName: true }
				})
			: [],
		projectIds.length > 0
			? prisma.project.findMany({
					where: { id: { in: projectIds } },
					select: { id: true, name: true }
				})
			: []
	]);
	const byUserId = new Map(people.map((person) => [String(person.id), person]));
	const bySlackId = new Map(people.map((person) => [person.slackId, person.firstName]));
	// everyone by their slack name, makers too, so one person reads the same in every row.
	// staff who never logged in to the site get theirs as well
	// and whose roles changed, so those rows say a name too
	const memberIds = events
		.filter((event) => event.targetType === 'team_member')
		.map((event) => event.targetId);
	const profiles = await slackProfiles(
		unique([
			...slackIds,
			...people.flatMap((person) => (person.slackId ? [person.slackId] : [])),
			...memberIds
		])
	);
	const projectNames = new Map(projects.map((project) => [project.id, project.name]));

	function who(event: (typeof events)[number]): string {
		if (event.actorType === 'user') {
			const person = byUserId.get(event.actorId);
			const slackName = person?.slackId ? profiles.get(person.slackId)?.name : undefined;
			return slackName || person?.firstName || `user ${event.actorId}`;
		}
		if (event.actorType === 'staff') {
			return profiles.get(event.actorId)?.name || bySlackId.get(event.actorId) || event.actorId;
		}
		return event.actorId;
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
						? `team member ${profiles.get(event.targetId)?.name || bySlackId.get(event.targetId) || event.targetId}`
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
		paged: before !== null,
		older: rows.length > PER_PAGE ? events[events.length - 1].id : null
	};
};
