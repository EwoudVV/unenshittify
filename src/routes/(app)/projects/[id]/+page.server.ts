import { CDN_API_KEY, CDN_URL, HACKATIME_URL } from '$app/env/private';
import { error, fail, redirect } from '@sveltejs/kit';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { MAX_SCREENSHOT_BYTES, uploadScreenshot } from '#lib/server/cdn.ts';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import { fetchHackatimeProjects } from '#lib/server/hackatime.ts';
import { getPrecomputedPalette } from '#lib/server/imagePalette.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { CLAIM_MINUTES } from '#lib/server/review.ts';
import { logEvent } from '#lib/server/audit.ts';
import {
	JOURNAL_MAX_HOURS,
	JOURNAL_MIN_CHARS,
	JOURNAL_MIN_HOURS,
	countJournalChars,
	countJournalImages,
	isOneDecimalHours,
	requiredJournalImages
} from '#lib/journal.ts';
import {
	deleteProject,
	getOwnedProject,
	missingForShip,
	ProjectLockedError,
	projectSchema,
	rollsForShips
} from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

const journalEntrySchema = z
	.object({
		title: z.string().trim().min(1, 'give the entry a title'),
		content: z.string().trim().min(1, 'write a bit about what you did'),
		timeLogged: z
			.string()
			.trim()
			.refine(isOneDecimalHours, 'use at most 1 decimal place for hours (e.g. 1.5)')
			.transform((v) => Number(v))
			.refine(
				(n) => Number.isFinite(n) && n >= JOURNAL_MIN_HOURS,
				`log at least ${JOURNAL_MIN_HOURS} hours`
			)
			.refine(
				(n) => Number.isFinite(n) && n <= JOURNAL_MAX_HOURS,
				`keep a single entry at or under ${JOURNAL_MAX_HOURS} hours`
			),
		lapseUrl: z
			.string()
			.trim()
			.max(2000, 'links are too long')
			.optional()
			.transform((v) =>
				(v ?? '')
					.split(',')
					.map((s) => s.trim())
					.filter(Boolean)
			)
			.refine(
				(urls) => urls.every((u) => /^https?:\/\//i.test(u)),
				'each lapse link has to start with https://'
			)
			.transform((urls) => (urls.length > 0 ? urls.join(', ') : null))
	})
	.superRefine((data, ctx) => {
		const charCount = countJournalChars(data.content);
		if (charCount < JOURNAL_MIN_CHARS) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['content'],
				message: `write at least ${JOURNAL_MIN_CHARS} characters (currently ${charCount}, excluding formatting, urls, and images)`
			});
		}
		const reqImages = requiredJournalImages(data.timeLogged);
		const imgCount = countJournalImages(data.content);
		if (imgCount < reqImages) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['content'],
				message: `add at least ${reqImages} images for ${data.timeLogged}h logged (currently ${imgCount})`
			});
		}
	});

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.user) redirect(303, '/account');

	const projectId = Number(params.id);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) error(404, 'Not found');
	// someone elses project looks the same as one that doesnt exist
	const project = await getOwnedProject(locals.user.id, projectId);
	if (!project) error(404, 'Not found');

	const coverImage = project.coverImageUrl ?? null;
	const prisma = getPrisma();

	const hackatimeId = locals.user.hackatimeId ?? locals.user.slackId;
	const hackatimeBaseUrl = (HACKATIME_URL || process.env.HACKATIME_URL || '').trim() || undefined;
	const hackatimeOptionsPromise =
		project.kind === 'software' && hackatimeId
			? fetchHackatimeProjects(hackatimeId, { baseUrl: hackatimeBaseUrl })
					.then((res) =>
						res.ok
							? res.projects.map((p) => ({ name: p.name, seconds: p.seconds }))
							: []
					)
					.catch(() => [])
			: Promise.resolve([]);

	const INITIAL_JOURNAL_BATCH = 8;
	const [rolls, dual, journalRows] = await Promise.all([
		rollsForShips(project.ships.map((ship) => ship.id)),
		getPrecomputedPalette(coverImage),
		prisma.journalEntry.findMany({
			where: { projectId: project.id, userId: locals.user.id },
			orderBy: { loggedAt: 'desc' },
			take: INITIAL_JOURNAL_BATCH,
			select: {
				id: true,
				title: true,
				content: true,
				timeLogged: true,
				lapseUrl: true,
				loggedAt: true
			}
		})
	]);

	const olderJournalEntries =
		journalRows.length === INITIAL_JOURNAL_BATCH
			? prisma.journalEntry
					.findMany({
						where: { projectId: project.id, userId: locals.user.id },
						orderBy: { loggedAt: 'desc' },
						skip: INITIAL_JOURNAL_BATCH,
						select: {
							id: true,
							title: true,
							content: true,
							timeLogged: true,
							lapseUrl: true,
							loggedAt: true
						}
					})
					.then((rows) =>
						rows.map((entry) => ({
							id: entry.id,
							title: entry.title,
							content: entry.content,
							timeLogged: Number(entry.timeLogged),
							lapseUrl: entry.lapseUrl,
							loggedAt: entry.loggedAt.toISOString()
						}))
					)
			: Promise.resolve([]);

	const emojiSource = [
		project.name,
		project.description,
		project.replacesWhat ?? '',
		project.whatGotWorse ?? '',
		...journalRows.flatMap((e) => [e.title, e.content])
	].join('\n');
	const emojis = await resolveMarkdownEmojis(emojiSource);

	const ships = project.ships.map((ship, i) => ({
		id: ship.id,
		number: project.ships.length - i,
		status: ship.status,
		shipType: ship.shipType,
		createdAt: ship.createdAt.toISOString(),
		reviewedAt: ship.reviewedAt?.toISOString() ?? null,
		approvedHours: ship.approvedHours === null ? null : Number(ship.approvedHours),
		rolls: rolls.get(ship.id) ?? null,
		noteToMaker: ship.noteToMaker,
		reviewerName:
			ship.reviewedBy?.slackUsername ||
			ship.reviewedBy?.githubUsername ||
			ship.reviewedBy?.firstName ||
			null
	}));

	const journalEntries = journalRows.map((entry) => ({
		id: entry.id,
		title: entry.title,
		content: entry.content,
		timeLogged: Number(entry.timeLogged),
		lapseUrl: entry.lapseUrl,
		loggedAt: entry.loggedAt.toISOString()
	}));

	return {
		project: {
			id: project.id,
			name: project.name,
			kind: project.kind,
			tier: project.tier ? Number(project.tier.replace('tier', '')) : null,
			replacesWhat: project.replacesWhat ?? '',
			whatGotWorse: project.whatGotWorse ?? '',
			gotWorseLink: project.gotWorseLink,
			repoUrl: project.repoUrl,
			description: project.description,
			hackatimeProject: project.hackatimeProject,
			trackedSeconds: project.trackedSeconds,
			createdAt: project.createdAt.toISOString(),
			coverImage,
			paletteBottom: dual?.bottom ?? null
		},
		ships,
		journalEntries,
		olderJournalEntries,
		hackatimeOptions: hackatimeOptionsPromise,
		emojis,
		waiting: ships[0]?.status === 'pending',
		// what it still needs before it can ship
		missing: missingForShip(project),
		// the demo from the latest ship, so the project page shows one
		demoUrl: project.demoUrl || project.ships[0]?.demoUrl || null,
		justShipped: url.searchParams.has('shipped'),
		canShip: locals.user.yswsEligible
	};
};

function detectLocalImageExt(bytes: Uint8Array): string | null {
	if (
		bytes.length >= 8 &&
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47
	) {
		return 'png';
	}
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return 'jpg';
	}
	if (
		bytes.length >= 12 &&
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	) {
		return 'webp';
	}
	return null;
}

async function saveProjectImage(
	file: File,
	subdir: 'covers' | 'journal',
	prefix: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
	if (file.size > MAX_SCREENSHOT_BYTES) {
		return { ok: false, error: 'keep images under 8 mb.' };
	}

	const uploaded = await uploadScreenshot(file, {
		apiKey: CDN_API_KEY ?? process.env.CDN_API_KEY,
		baseUrl: CDN_URL ?? process.env.CDN_URL
	});

	if (uploaded.ok) {
		return { ok: true, url: uploaded.url };
	}

	if (process.env.NODE_ENV !== 'production' && uploaded.reason === 'not_set_up') {
		const bytes = new Uint8Array(await file.arrayBuffer());
		const ext = detectLocalImageExt(bytes);
		if (!ext) {
			return { ok: false, error: 'use a png, jpg, or webp image.' };
		}
		const dir = path.resolve('static/uploads', subdir);
		await fs.mkdir(dir, { recursive: true });
		const filename = `${prefix}-${Date.now()}.${ext}`;
		await fs.writeFile(path.join(dir, filename), bytes);
		return { ok: true, url: `/uploads/${subdir}/${filename}` };
	}

	const msg =
		uploaded.reason === 'not_image'
			? 'use a png, jpg, or webp image.'
			: uploaded.reason === 'too_big'
				? 'keep images under 8 mb.'
				: 'couldnt upload that image right now.';
	return { ok: false, error: msg };
}

const PENDING_LOCK_MSG = 'this project is waiting for review and cannot be edited right now.';

async function requireMutableProject(user: App.Locals['user'], rawId: string) {
	if (!user) redirect(303, '/account');
	const projectId = Number(rawId);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) error(404, 'Not found');

	const project = await getOwnedProject(user.id, projectId);
	if (!project) error(404, 'Not found');

	if (project.ships[0]?.status === 'pending') {
		return {
			ok: false as const,
			response: fail(403, {
				fieldError: PENDING_LOCK_MSG,
				coverError: PENDING_LOCK_MSG,
				imageError: PENDING_LOCK_MSG,
				journalError: PENDING_LOCK_MSG,
				journalEditError: PENDING_LOCK_MSG,
				deleteError: PENDING_LOCK_MSG
			})
		};
	}

	return { ok: true as const, userId: user.id, projectId, project };
}

async function isEntryLockedByApproval(
	project: NonNullable<Awaited<ReturnType<typeof getOwnedProject>>>,
	projectId: number,
	userId: number,
	entryId: number
): Promise<boolean> {
	const approvedShipTimes = project.ships
		.filter((s) => s.status === 'approved' || s.status === 'approved_with_hours_cut')
		.map((s) => s.createdAt.getTime());
	if (approvedShipTimes.length === 0) return false;
	const latestApprovedMs = Math.max(...approvedShipTimes);
	const entry = await getPrisma().journalEntry.findFirst({
		where: { id: entryId, projectId, userId },
		select: { loggedAt: true }
	});
	return Boolean(entry && entry.loggedAt.getTime() <= latestApprovedMs);
}

export const actions: Actions = {
	uploadCover: async ({ locals, params, request }) => {
		const gate = await requireMutableProject(locals.user, params.id);
		if (!gate.ok) return gate.response;
		const { projectId } = gate;

		const form = await request.formData();
		const raw = form.get('cover');
		const file = raw instanceof File && raw.size > 0 ? raw : null;
		if (!file) {
			return fail(400, { coverError: 'pick an image file first.' });
		}

		const res = await saveProjectImage(file, 'covers', `project-${projectId}`);
		if (!res.ok) {
			return fail(400, { coverError: res.error });
		}

		await getPrisma().project.update({
			where: { id: projectId },
			data: { coverImageUrl: res.url }
		});

		return { coverUploaded: true };
	},

	uploadJournalImage: async ({ locals, params, request }) => {
		const gate = await requireMutableProject(locals.user, params.id);
		if (!gate.ok) return gate.response;
		const { projectId } = gate;

		const form = await request.formData();
		const raw = form.get('image');
		const file = raw instanceof File && raw.size > 0 ? raw : null;
		if (!file) {
			return fail(400, { imageError: 'pick an image file first.' });
		}

		const res = await saveProjectImage(file, 'journal', `project-${projectId}`);
		if (!res.ok) {
			return fail(400, { imageError: res.error });
		}

		return { imageUrl: res.url };
	},

	addJournalEntry: async ({ locals, params, request }) => {
		const gate = await requireMutableProject(locals.user, params.id);
		if (!gate.ok) return gate.response;
		const { projectId, userId } = gate;

		const form = await request.formData();
		const parsed = journalEntrySchema.safeParse({
			title: form.get('title'),
			content: form.get('content'),
			timeLogged: form.get('timeLogged'),
			lapseUrl: form.get('lapseUrl') ?? ''
		});

		if (!parsed.success) {
			const firstMsg = parsed.error.issues[0]?.message ?? 'check the entry fields.';
			return fail(400, {
				journalError: firstMsg,
				journalValues: {
					title: String(form.get('title') ?? ''),
					content: String(form.get('content') ?? ''),
					timeLogged: String(form.get('timeLogged') ?? ''),
					lapseUrl: String(form.get('lapseUrl') ?? '')
				}
			});
		}

		const prisma = getPrisma();
		const journal = await prisma.journal.upsert({
			where: { projectId },
			update: {},
			create: { projectId, userId }
		});

		await prisma.journalEntry.create({
			data: {
				journalId: journal.id,
				projectId,
				userId,
				loggedAt: new Date(),
				timeLogged: parsed.data.timeLogged,
				lapseUrl: parsed.data.lapseUrl,
				title: parsed.data.title,
				content: parsed.data.content
			}
		});

		return { journalAdded: true };
	},

	updateField: async ({ locals, params, request }) => {
		const gate = await requireMutableProject(locals.user, params.id);
		if (!gate.ok) return gate.response;
		const { projectId, userId, project } = gate;

		const form = await request.formData();
		const field = String(form.get('field') ?? '');
		const rawValue = String(form.get('value') ?? '');

		const editableFields = [
			'name',
			'description',
			'replacesWhat',
			'whatGotWorse',
			'gotWorseLink',
			'demoUrl',
			'repoUrl',
			'hackatimeProject',
			'kind'
		] as const;
		type EditableField = (typeof editableFields)[number];

		if (!editableFields.includes(field as EditableField)) {
			return fail(400, { fieldError: 'cannot edit that field.' });
		}

		const key = field as EditableField;
		if (key === 'kind' && project.ships.length > 0) {
			return fail(409, { fieldError: 'software or hardware cant change once it has ships.' });
		}
		const parsed = projectSchema.shape[key].safeParse(rawValue);
		if (!parsed.success) {
			return fail(400, {
				fieldError: parsed.error.issues[0]?.message ?? 'invalid value.'
			});
		}

		const updateData: Record<string, unknown> = { [key]: parsed.data };
		if (key === 'hackatimeProject') {
			if (!parsed.data) {
				updateData.trackedSeconds = 0;
			} else if (locals.user?.slackId) {
				const ht = await fetchHackatimeProjects(locals.user.slackId).catch(() => null);
				const match = ht?.ok ? ht.projects.find((p) => p.name === parsed.data) : null;
				updateData.trackedSeconds = match ? Math.max(0, Math.round(match.seconds)) : 0;
			}
		}

		await getPrisma().project.update({
			where: { id: projectId },
			data: updateData
		});

		await logEvent({
			actorType: 'user',
			actorId: String(userId),
			domain: 'project',
			action: 'project.edit',
			targetType: 'project',
			targetId: String(projectId),
			projectId,
			details: { changed: [key] }
		});

		return { fieldUpdated: key };
	},

	updateJournalEntry: async ({ locals, params, request }) => {
		const gate = await requireMutableProject(locals.user, params.id);
		if (!gate.ok) return gate.response;
		const { projectId, userId, project } = gate;

		const form = await request.formData();
		const entryId = Number(form.get('entryId'));
		if (!Number.isSafeInteger(entryId) || entryId <= 0) {
			return fail(400, { journalEditError: 'invalid entry.' });
		}
		if (await isEntryLockedByApproval(project, projectId, userId, entryId)) {
			return fail(403, {
				journalEditError: 'this entry was part of an approved ship and cannot be edited.'
			});
		}

		const parsed = journalEntrySchema.safeParse({
			title: form.get('title'),
			content: form.get('content'),
			timeLogged: form.get('timeLogged'),
			lapseUrl: form.get('lapseUrl') ?? ''
		});

		if (!parsed.success) {
			return fail(400, {
				journalEditError: parsed.error.issues[0]?.message ?? 'check the entry fields.'
			});
		}

		await getPrisma().journalEntry.updateMany({
			where: { id: entryId, projectId, userId },
			data: {
				title: parsed.data.title,
				content: parsed.data.content,
				timeLogged: parsed.data.timeLogged,
				lapseUrl: parsed.data.lapseUrl
			}
		});

		return { journalUpdated: true };
	},

	deleteJournalEntry: async ({ locals, params, request }) => {
		const gate = await requireMutableProject(locals.user, params.id);
		if (!gate.ok) return gate.response;
		const { projectId, userId, project } = gate;

		const form = await request.formData();
		const entryId = Number(form.get('entryId'));
		if (!Number.isSafeInteger(entryId) || entryId <= 0) {
			return fail(400, { journalEditError: 'invalid entry.' });
		}
		if (await isEntryLockedByApproval(project, projectId, userId, entryId)) {
			return fail(403, {
				journalEditError: 'this entry was part of an approved ship and cannot be deleted.'
			});
		}

		await getPrisma().journalEntry.deleteMany({
			where: { id: entryId, projectId, userId }
		});

		return { journalDeleted: true };
	},

	deleteProject: async ({ locals, params, cookies }) => {
		const gate = await requireMutableProject(locals.user, params.id);
		if (!gate.ok) return gate.response;
		const { project, userId } = gate;

		if (project.ships.length > 0) {
			return fail(409, { deleteError: 'it already shipped, so it cant be deleted.' });
		}
		try {
			await deleteProject(userId, project.id);
		} catch (err) {
			if (err instanceof ProjectLockedError) {
				return fail(409, { deleteError: 'it already shipped, so it cant be deleted.' });
			}
			throw err;
		}
		cookies.set('project_deleted', '1', { path: '/projects', maxAge: 15 });
		redirect(303, '/projects');
	},

	removeFromQueue: async ({ locals, params }) => {
		if (!locals.user) redirect(303, '/account');
		const projectId = Number(params.id);
		if (!Number.isSafeInteger(projectId) || projectId <= 0) error(404, 'Not found');

		const project = await getOwnedProject(locals.user.id, projectId);
		if (!project) error(404, 'Not found');

		const pendingShip = project.ships[0];
		if (!pendingShip || pendingShip.status !== 'pending') {
			return fail(409, { queueError: 'this project is not currently in the review queue.' });
		}

		const prisma = getPrisma();
		const claimCutoff = new Date(Date.now() - CLAIM_MINUTES * 60_000);
		const existingClaim = await prisma.reviewClaim.findUnique({
			where: { shipId: pendingShip.id },
			select: { shipId: true, lastSeenAt: true }
		});
		if (existingClaim && existingClaim.lastSeenAt >= claimCutoff) {
			return fail(409, {
				queueError: 'a reviewer has already claimed this ship, so it cannot be withdrawn.'
			});
		}

		const deleted = await prisma.$transaction(async (tx) => {
			if (existingClaim) {
				await tx.reviewClaim.deleteMany({
					where: { shipId: pendingShip.id, lastSeenAt: { lt: claimCutoff } }
				});
			}
			return tx.ship.deleteMany({
				where: { id: pendingShip.id, projectId, status: 'pending', claim: null }
			});
		});
		if (deleted.count === 0) {
			return fail(409, { queueError: 'that ship was already claimed or reviewed.' });
		}

		await logEvent({
			actorType: 'user',
			actorId: locals.user.slackId || String(locals.user.id),
			domain: 'ship',
			action: 'ship.withdraw',
			targetType: 'ship',
			targetId: String(pendingShip.id),
			details: { projectId }
		});

		return { removedFromQueue: true };
	}
};
