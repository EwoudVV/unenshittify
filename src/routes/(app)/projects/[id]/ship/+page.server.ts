import { GITHUB_TOKEN } from '$app/env/private';
import { error, fail, redirect } from '@sveltejs/kit';
import { computeBomColumnTotal, getNumericBomColumns } from '#lib/bom.ts';
import { fetchRepoBomRows } from '#lib/server/bom.ts';
import { checkRepo } from '#lib/server/github.ts';
import { currentTracker } from '#lib/server/hours.ts';
import { runPreflightChecks } from '#lib/server/preflight.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { getOwnedProject, missingForShip } from '#lib/server/projects.ts';
import { AlreadyWaitingError, createShip, parseShipForm } from '#lib/server/ships.ts';
import { inferDemoType } from '#lib/ships.ts';
import type { Actions, PageServerLoad } from './$types';

// a ship attempt fetches github, the demo and the cover, so one try per project every 15s
const SHIP_COOLDOWN_MS = 15_000;
const shipAttemptAt = ((
	globalThis as { __ueShipAttemptAt?: Map<number, number> }
).__ueShipAttemptAt ??= new Map());

async function shippable(locals: App.Locals, rawId: string) {
	const user = locals.user;
	if (!user) redirect(303, '/account');
	const projectId = Number(rawId);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) error(404, 'Not found');
	const project = await getOwnedProject(user.id, projectId);
	if (!project) error(404, 'Not found');
	if (project.ships[0]?.status === 'pending' || missingForShip(project).length > 0) {
		redirect(303, `/projects/${project.id}`);
	}
	return { user, project };
}

/** the address from settings, and whether we still need their birthday (hca doesnt send it yet) */
async function personalDetails(userId: number) {
	const dbUser = await getPrisma().user.findUnique({
		where: { id: userId },
		select: {
			birthday: true,
			addressLine1: true,
			addressLine2: true,
			city: true,
			stateProvince: true,
			zipCode: true,
			country: true
		}
	});
	const hasAddress = Boolean(
		dbUser?.addressLine1?.trim() && dbUser?.city?.trim() && dbUser?.country?.trim()
	);
	return { dbUser, hasAddress, needsBirthday: !dbUser?.birthday };
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { user, project } = await shippable(locals, params.id);
	const bomRowsPromise =
		project.kind === 'hardware'
			? fetchRepoBomRows(project.repoUrl).catch(() => [])
			: Promise.resolve([]);
	const [journalsCount, personal] = await Promise.all([
		getPrisma().journalEntry.count({
			where: { projectId: project.id, userId: user.id }
		}),
		personalDetails(user.id)
	]);
	return {
		project: {
			id: project.id,
			name: project.name,
			description: project.description,
			kind: project.kind,
			replacesWhat: project.replacesWhat ?? '',
			whatGotWorse: project.whatGotWorse ?? '',
			gotWorseLink: project.gotWorseLink ?? '',
			hackatimeProject: project.hackatimeProject ?? '',
			trackedSeconds: project.trackedSeconds,
			journalsCount,
			repoUrl: project.repoUrl ?? '',
			demoUrl: project.demoUrl ?? '',
			coverImageUrl: project.coverImageUrl ?? ''
		},
		yswsEligible: user.yswsEligible,
		hasShippingDetails: personal.hasAddress,
		needsBirthday: personal.needsBirthday,
		bomRows: bomRowsPromise,
		inferredDemoType:
			project.kind === 'software' ? inferDemoType(project.demoUrl, project.repoUrl) : null,
		isUpdate: project.ships.length > 0
	};
};

export const actions: Actions = {
	default: async ({ locals, params, request, url }) => {
		const { user, project } = await shippable(locals, params.id);
		if (!user.yswsEligible) {
			return fail(400, {
				problem: 'verify your eligibility on Hack Club Auth (auth.hackclub.com) before shipping.'
			});
		}
		const personal = await personalDetails(user.id);
		if (!personal.hasAddress || !personal.dbUser) {
			return fail(400, {
				problem: 'add your shipping address in settings (/settings/shipping) before shipping.'
			});
		}
		const formData = await request.formData();

		// the birthday is asked on this page until hca sends it. the address always comes from
		// settings, never from the form, so parseShipForm gets the saved one
		if (personal.needsBirthday) {
			const a = personal.dbUser;
			formData.set('addressLine1', a.addressLine1 ?? '');
			formData.set('addressLine2', a.addressLine2 ?? '');
			formData.set('city', a.city ?? '');
			formData.set('stateProvince', a.stateProvince ?? '');
			formData.set('zipCode', a.zipCode ?? '');
			formData.set('country', a.country ?? '');
		}

		// the demo is always the one on the project (the one the checks looked at), never the repo:
		// a hardware final build needs real photos or a video of it working
		formData.set('demoUrl', project.demoUrl ?? '');
		if (project.kind === 'software') {
			if (!formData.get('demoType')) {
				formData.set('demoType', inferDemoType(project.demoUrl, project.repoUrl));
			}
			if (formData.getAll('hackatime').length === 0 && project.hackatimeProject) {
				formData.set('hackatime', project.hackatimeProject);
			}
		} else {
			if (!formData.get('journalLink')) {
				formData.set('journalLink', `${url.origin}/projects/${project.id}/journals`);
			}
			if (formData.get('stage') === 'design') {
				const rawCol = formData.get('bomCol');
				const colIdx = typeof rawCol === 'string' && rawCol.trim() !== '' ? Number(rawCol) : NaN;
				// the same (cached) rows the page showed, so the picked column is the same column
				const bomRows = await fetchRepoBomRows(project.repoUrl);
				const numericCols = getNumericBomColumns(bomRows);
				const computed =
					Number.isInteger(colIdx) && colIdx >= 0 && numericCols[colIdx]
						? computeBomColumnTotal(bomRows, colIdx, numericCols)
						: null;
				if (!computed || !(computed.rounded > 0)) {
					return fail(400, {
						problem: 'select the price/total column in your BOM.csv before shipping.',
						fieldErrors: { bomTotal: 'select the price/total column in your BOM.csv' }
					});
				}
				formData.set('bomTotal', String(computed.rounded));
			}
		}

		const hoursSource = project.kind === 'software' ? currentTracker().source : null;
		const parsed = parseShipForm(formData, {
			kind: project.kind,
			needsPersonal: personal.needsBirthday,
			hoursSource
		});
		if (!parsed.ok) {
			const firstErr = Object.values(parsed.errors)[0] ?? 'check the form fields below.';
			return fail(400, {
				problem: firstErr,
				fieldErrors: parsed.errors,
				values: parsed.values
			});
		}

		const now = Date.now();
		const waitMs = SHIP_COOLDOWN_MS - (now - (shipAttemptAt.get(project.id) ?? 0));
		if (waitMs > 0) {
			return fail(429, {
				problem: `wait ${Math.ceil(waitMs / 1000)} seconds and try shipping again.`
			});
		}
		shipAttemptAt.set(project.id, now);
		for (const [id, at] of shipAttemptAt) if (now - at > SHIP_COOLDOWN_MS) shipAttemptAt.delete(id);

		// Verify public GitHub repo (no license requirement)
		if (!project.repoUrl?.trim()) {
			return fail(400, { problem: 'add your repository URL to the project first.' });
		}
		const repo = await checkRepo(project.repoUrl, {
			token: GITHUB_TOKEN ?? process.env.GITHUB_TOKEN
		});
		if (repo.ok && !repo.isPublic) {
			return fail(400, { problem: 'the repository has to be public before shipping.' });
		}

		const journals = await getPrisma().journalEntry.findMany({
			where: { projectId: project.id, userId: user.id },
			orderBy: { loggedAt: 'desc' },
			take: 20,
			select: { id: true, title: true, content: true, loggedAt: true }
		});

		const report = await runPreflightChecks(
			{
				id: project.id,
				name: project.name,
				description: project.description,
				kind: project.kind,
				repoUrl: project.repoUrl,
				demoUrl: project.demoUrl,
				coverImageUrl: project.coverImageUrl,
				whatGotWorse: project.whatGotWorse
			},
			journals
		);

		if (!report.summary.canShip) {
			return fail(400, { problem: 'fix the failing pre-flight checks before shipping.' });
		}

		const screenshots = project.coverImageUrl ? [project.coverImageUrl] : [];

		try {
			await createShip({
				userId: user.id,
				project: { id: project.id, kind: project.kind, repoUrl: project.repoUrl },
				input: parsed.data,
				screenshots,
				hoursSource
			});
		} catch (err) {
			if (err instanceof AlreadyWaitingError) redirect(303, `/projects/${project.id}`);
			throw err;
		}

		redirect(303, `/projects/${project.id}?shipped=1`);
	}
};
