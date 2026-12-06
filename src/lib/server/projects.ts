import { z } from 'zod';
import { logEvent } from './audit.ts';
import { getPrisma } from './prisma.ts';

const httpUrl = (max: number) =>
	z
		.string()
		.trim()
		.max(max, 'thats too long')
		.url('that doesnt look like a link')
		.refine((value) => /^https?:\/\//i.test(value), 'it has to start with https://');

const required = (max: number, empty: string) =>
	z.string().trim().min(1, empty).max(max, `keep it under ${max} characters`);

/** the add-a-project form. every field from the submissions spec */
export const projectSchema = z.object({
	name: required(80, 'give it a name'),
	kind: z.enum(['software', 'hardware'], { message: 'pick software or hardware' }),
	replacesWhat: required(80, 'what does it replace?'),
	whatGotWorse: required(500, 'what got worse?'),
	gotWorseLink: httpUrl(500),
	repoUrl: httpUrl(300),
	description: required(500, 'say what it does in a sentence or two')
});

export type ProjectInput = z.infer<typeof projectSchema>;
export type ProjectField = keyof ProjectInput;

export type ParsedForm<T> =
	| { ok: true; data: T }
	| { ok: false; errors: Partial<Record<string, string>>; values: Record<string, string> };

/** reads a form into the schema. errors are keyed by field, values go back into the form */
export function parseForm<T>(schema: z.ZodType<T>, form: FormData): ParsedForm<T> {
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
		include: {
			ships: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true } },
			_count: { select: { ships: true } }
		}
	});
}

/** a project with its ships, only if this person owns it */
export async function getOwnedProject(userId: number, projectId: number) {
	return getPrisma().project.findFirst({
		where: { id: projectId, userId, deletedAt: null },
		include: { ships: { orderBy: { createdAt: 'desc' } } }
	});
}

export async function createProject(userId: number, input: ProjectInput) {
	return getPrisma().$transaction(async (tx) => {
		const project = await tx.project.create({ data: { userId, ...input } });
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
