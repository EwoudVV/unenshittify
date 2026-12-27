import { GITHUB_TOKEN } from '$app/env/private';
import { z } from 'zod';
import { logEvent } from './audit.ts';
import { emitUserEvent } from './events.ts';
import { checkRepo } from './github.ts';
import { fetchHackatimeProjects } from './hackatime.ts';
import { getPrisma } from './prisma.ts';
import { nextRandomId } from './randomId.ts';

function isHttpUrl(value: string): boolean {
	if (!/^https?:\/\//i.test(value)) return false;
	try {
		new URL(value);
		return true;
	} catch {
		return false;
	}
}

/** empty is fine (it becomes null), anything else has to be a real link */
const optionalUrl = (max: number) =>
	z
		.string()
		.trim()
		.max(max, 'thats too long')
		.refine((value) => !value || isHttpUrl(value), 'that has to be a link starting with https://')
		.optional()
		.transform((value) => value || null);

const optionalText = (max: number) =>
	z
		.string()
		.trim()
		.max(max, `keep it under ${max} characters`)
		.optional()
		.transform((value) => value || null);

/**
 * the project form, for adding and editing. only the name and software or hardware are needed
 * to start one: the rest can come later, and shipping asks for it (see missingForShip)
 */
export const projectSchema = z.object({
	name: z.string().trim().min(1, 'give it a name').max(80, 'keep it under 80 characters'),
	kind: z.enum(['software', 'hardware'], { message: 'pick software or hardware' }),
	// not tier 4: that only comes from an approved pitch
	tier: z
		.enum(['', 'tier1', 'tier2', 'tier3'], { message: 'pick tier 1, 2 or 3. tier 4 needs a pitch' })
		.optional()
		.transform((value) => value || null),
	hackatimeProject: optionalText(200),
	replacesWhat: optionalText(80),
	whatGotWorse: optionalText(500),
	gotWorseLink: optionalUrl(500),
	repoUrl: optionalUrl(300),
	demoUrl: optionalUrl(500),
	description: z.string().trim().max(500, 'keep it under 500 characters').default('')
});

export type ProjectInput = z.infer<typeof projectSchema>;
export type ProjectField = keyof ProjectInput;

/** what a project still needs before it can ship, in words for the page */
export function missingForShip(project: {
	kind: 'software' | 'hardware';
	hackatimeProject: string | null;
	coverImageUrl?: string | null;
	demoUrl?: string | null;
	journal?: { _count: { entries: number } } | null;
	replacesWhat: string | null;
	whatGotWorse: string | null;
	gotWorseLink: string | null;
	repoUrl: string | null;
	description: string;
}): string[] {
	const missing: string[] = [];
	// software hours come from hackatime, so it has to know which project is theirs
	if (project.kind === 'software' && !project.hackatimeProject)
		missing.push('the hackatime project');
	if (!project.coverImageUrl) missing.push('a cover image');
	if ((project.journal?._count.entries ?? 0) < 1) missing.push('a journal entry');
	if (!project.repoUrl) missing.push('the repo');
	if (project.kind === 'software' && !project.demoUrl) missing.push('a demo link');
	if (!project.replacesWhat) missing.push('what it replaces');
	if (!project.whatGotWorse || !project.gotWorseLink) missing.push('what got worse, with a link');
	if (!project.description) missing.push('what it does');
	return missing;
}

export type ParsedForm<T> =
	| { ok: true; data: T }
	| { ok: false; errors: Partial<Record<string, string>>; values: Record<string, string> };

/** reads a form into the schema. errors are keyed by field, values go back into the form */
export function parseForm<S extends z.ZodTypeAny>(
	schema: S,
	form: FormData
): ParsedForm<z.output<S>> {
	const values: Record<string, string> = {};
	for (const [key, value] of form.entries()) {
		if (typeof value === 'string') values[key] = value;
	}
	const parsed = schema.safeParse(values);
	if (parsed.success) return { ok: true, data: parsed.data };

	const errors: Partial<Record<string, string>> = {};
	for (const issue of parsed.error.issues) {
		const field = String(issue.path[0] ?? 'form');
		errors[field] ??= issue.message;
	}
	return { ok: false, errors, values };
}

export async function listProjects(userId: number) {
	return getPrisma().project.findMany({
		where: { userId, deletedAt: null },
		orderBy: { createdAt: 'desc' },
		select: {
			id: true,
			name: true,
			kind: true,
			replacesWhat: true,
			description: true,
			hackatimeProject: true,
			trackedSeconds: true,
			coverImageUrl: true,
			ships: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true } },
			_count: { select: { ships: true } }
		}
	});
}

/** how stale a project's tracked time can get before the projects page refreshes it */
export const TRACKED_SECONDS_TTL_MS = 10 * 60 * 1000;

/**
 * refreshes tracked_seconds on this person's projects from hackatime, with one lookup for all
 * of their project names. only projects older than TRACKED_SECONDS_TTL_MS are asked about, so
 * opening the page over and over doesnt hammer hackatime. a hackatime problem (private stats,
 * it being down, no linked id) leaves the saved numbers alone. a project hackatime doesnt know
 * any more goes back to 0
 */
export async function refreshTrackedSeconds(
	userId: number,
	identifier: string | null,
	opts: { fetchFn?: typeof fetch; baseUrl?: string; now?: Date } = {}
): Promise<void> {
	if (!identifier) return;
	const now = opts.now ?? new Date();
	const staleBefore = new Date(now.getTime() - TRACKED_SECONDS_TTL_MS);
	const prisma = getPrisma();
	const rows = await prisma.project.findMany({
		where: {
			userId,
			deletedAt: null,
			hackatimeProject: { not: null },
			OR: [{ trackedAt: null }, { trackedAt: { lt: staleBefore } }]
		},
		select: { id: true, hackatimeProject: true }
	});
	const projects = rows.filter((row): row is { id: number; hackatimeProject: string } =>
		Boolean(row.hackatimeProject)
	);
	if (projects.length === 0) return;

	const names = [...new Set(projects.map((project) => project.hackatimeProject))];
	const result = await fetchHackatimeProjects(identifier, {
		projects: names,
		fetchFn: opts.fetchFn,
		baseUrl: opts.baseUrl
	});
	if (!result.ok) return;

	const seconds = new Map(result.projects.map((project) => [project.name, project.seconds]));
	await prisma.$transaction(
		projects.map((project) =>
			prisma.project.updateMany({
				where: { id: project.id, userId },
				data: { trackedSeconds: seconds.get(project.hackatimeProject) ?? 0, trackedAt: now }
			})
		)
	);
}

/** refreshes already running, by user id, so a burst of page loads asks hackatime once */
const refreshing = new Map<number, Promise<void>>();

/**
 * starts a refresh without making the page wait for hackatime. failures are logged, never
 * thrown, and a second call while one is running for the same person does nothing
 */
export function refreshTrackedSecondsLater(
	userId: number,
	identifier: string | null,
	opts: { fetchFn?: typeof fetch; baseUrl?: string; now?: Date } = {}
): void {
	if (!identifier || refreshing.has(userId)) return;
	const run = refreshTrackedSeconds(userId, identifier, opts)
		.catch((err) => console.error('tracked time refresh failed:', err))
		.finally(() => refreshing.delete(userId));
	refreshing.set(userId, run);
}

/** a project with its ships, only if this person owns it */
export async function getOwnedProject(userId: number, projectId: number) {
	return getPrisma().project.findFirst({
		where: { id: projectId, userId, deletedAt: null },
		include: {
			ships: {
				orderBy: { createdAt: 'desc' },
				include: {
					reviewedBy: {
						select: { slackUsername: true, githubUsername: true, firstName: true }
					}
				}
			},
			journal: { select: { _count: { select: { entries: true } } } }
		}
	});
}

export async function createProject(userId: number, input: ProjectInput) {
	return getPrisma().$transaction(async (tx) => {
		const id = await nextRandomId(tx, 'projects');
		const project = await tx.project.create({ data: { id, userId, ...input } });
		await logEvent(
			{
				actorType: 'user',
				actorId: String(userId),
				domain: 'project',
				action: 'project.create',
				targetType: 'project',
				targetId: String(project.id),
				projectId: project.id,
				affectedUserId: userId,
				details: { name: project.name, kind: project.kind }
			},
			tx
		);
		emitUserEvent(userId, 'shell');
		return project;
	});
}

/** rolls paid out for each ship, from the ledger (the amount saved when it was approved) */
export async function rollsForShips(shipIds: number[]): Promise<Map<number, number>> {
	const rolls = new Map<number, number>();
	if (shipIds.length === 0) return rolls;
	const rows = await getPrisma().rollsLedger.findMany({
		where: {
			type: 'project_payout',
			referenceType: 'ship',
			referenceId: { in: shipIds.map(String) }
		},
		select: { referenceId: true, amount: true }
	});
	for (const row of rows) {
		const shipId = Number(row.referenceId);
		rolls.set(shipId, (rolls.get(shipId) ?? 0) + Number(row.amount));
	}
	return rolls;
}

/** why a repo cant ship yet. for a missing license, also where to add one */
export interface RepoProblem {
	message: string;
	addLicenseUrl?: string;
}

/**
 * githubs new file page with the name already set to LICENSE. github shows a "choose a license
 * template" button right next to the name, so its a few clicks
 */
export function addLicenseUrl(fullName: string, branch: string): string {
	const path = branch.split('/').map(encodeURIComponent).join('/');
	return `https://github.com/${fullName}/new/${path}?filename=LICENSE`;
}

/** checks a github repo is public with a license. other hosts get looked at in the quick check */
export async function repoProblem(url: string): Promise<RepoProblem | null> {
	const result = await checkRepo(url, { token: GITHUB_TOKEN ?? process.env.GITHUB_TOKEN });
	if (!result.ok) {
		if (result.reason === 'not_found') {
			return { message: 'we cant find that repo on github. is it public?' };
		}
		// not on github, or github didnt answer in time: reviewers check it instead
		return null;
	}
	if (!result.isPublic) return { message: 'the repo has to be public' };
	if (!result.license) {
		return {
			message: 'the repo needs an open source license first',
			addLicenseUrl: addLicenseUrl(result.fullName, result.defaultBranch)
		};
	}
	return null;
}

/** saves changes to a project the person owns (the route checks that), with its audit event */
export async function updateProject(
	userId: number,
	projectId: number,
	input: ProjectInput,
	changed: string[]
) {
	return getPrisma().$transaction(async (tx) => {
		const project = await tx.project.update({ where: { id: projectId }, data: input });
		await logEvent(
			{
				actorType: 'user',
				actorId: String(userId),
				domain: 'project',
				action: 'project.update',
				targetType: 'project',
				targetId: String(projectId),
				projectId,
				affectedUserId: userId,
				details: { changed }
			},
			tx
		);
		return project;
	});
}

export class ProjectLockedError extends Error {
	override name = 'ProjectLockedError';
}

/**
 * deletes a project that never shipped (it stays in the database with deleted_at, so the log
 * still makes sense). once it has a ship it cant be deleted: reviews and rolls point at it
 */
export async function deleteProject(userId: number, projectId: number): Promise<void> {
	await getPrisma().$transaction(async (tx) => {
		const locked = await tx.$queryRaw<{ id: number; tier: string | null }[]>`
			SELECT id, tier FROM projects WHERE id = ${projectId} AND user_id = ${userId} AND deleted_at IS NULL FOR UPDATE`;
		if (locked.length === 0) return;
		if (locked[0].tier === 'tier4') {
			throw new ProjectLockedError('tier 4 projects cannot be deleted.');
		}
		const ships = await tx.ship.count({ where: { projectId } });
		if (ships > 0) throw new ProjectLockedError('this project has ships');
		await tx.project.update({ where: { id: projectId }, data: { deletedAt: new Date() } });
		await logEvent(
			{
				actorType: 'user',
				actorId: String(userId),
				domain: 'project',
				action: 'project.delete',
				targetType: 'project',
				targetId: String(projectId),
				projectId,
				affectedUserId: userId
			},
			tx
		);
		emitUserEvent(userId, 'shell');
	});
}
