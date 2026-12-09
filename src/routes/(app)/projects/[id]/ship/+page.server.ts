import { CDN_API_KEY, CDN_URL, SEASON_START } from '$app/env/private';
import { error, fail, redirect } from '@sveltejs/kit';
import { uploadScreenshot } from '#lib/server/cdn.ts';
import {
	fetchHackatimeProjects,
	type HackatimeGap,
	secondsToHours
} from '#lib/server/hackatime.ts';
import { currentTracker, type HoursSource, trackerIdFor } from '#lib/server/hours.ts';
import {
	getOwnedProject,
	missingForShip,
	type RepoProblem,
	repoProblem
} from '#lib/server/projects.ts';
import {
	AlreadyWaitingError,
	createShip,
	hasPersonalInfo,
	lastApprovedShipAt,
	parseShipForm
} from '#lib/server/ships.ts';
import { MAX_SCREENSHOTS } from '#lib/ships.ts';
import type { Actions, PageServerLoad } from './$types';

const cdnKey = () => CDN_API_KEY ?? process.env.CDN_API_KEY;

/** the project, if this person may ship it right now. otherwise a redirect or a 404 */
async function shippable(locals: App.Locals, rawId: string) {
	const user = locals.user;
	if (!user) redirect(303, '/account');
	const projectId = Number(rawId);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) error(404, 'Not found');
	const project = await getOwnedProject(user.id, projectId);
	if (!project) error(404, 'Not found');
	// the project page says why: not verified yet, or a ship is already waiting
	if (
		!user.yswsEligible ||
		project.ships[0]?.status === 'pending' ||
		missingForShip(project).length > 0
	) {
		redirect(303, `/projects/${project.id}`);
	}
	return { user, project };
}

/** hours count from the season start, or from the last approved ship if thats later */
function countFrom(lastApproved: Date | null): Date | null {
	const seasonText = SEASON_START ?? process.env.SEASON_START;
	const season = seasonText ? new Date(`${seasonText}T00:00:00Z`) : null;
	const start = season && !Number.isNaN(season.getTime()) ? season : null;
	if (start && lastApproved) return start > lastApproved ? start : lastApproved;
	return start ?? lastApproved;
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { user, project } = await shippable(locals, params.id);
	// checked as the page opens, so a missing license shows up before they fill everything in.
	// it never throws, so it can run while hackatime loads
	const repoCheck = project.repoUrl ? repoProblem(project.repoUrl) : Promise.resolve(null);
	const since = countFrom(await lastApprovedShipAt(project.id));

	// source: kairos or hackatime, whichever the site reads hours from right now. gap: kairos
	// answered without their hackatime time, and why
	let hackatime: {
		source: HoursSource;
		state: string;
		projects: { name: string; hours: number }[];
		gap?: HackatimeGap;
	} | null = null;
	if (project.kind === 'software') {
		const tracker = currentTracker();
		// hackatime: the linked hackatime id is exact, the slack id finds everyone else.
		// kairos only knows slack ids
		const identifier = trackerIdFor(tracker.source, user);
		if (!identifier) {
			hackatime = { source: tracker.source, state: 'no_slack', projects: [] };
		} else {
			const result = await fetchHackatimeProjects(identifier, {
				since: since ?? undefined,
				baseUrl: tracker.baseUrl,
				apiKey: tracker.apiKey
			});
			hackatime = result.ok
				? {
						source: tracker.source,
						state: 'ok',
						projects: result.projects
							.filter((p) => p.seconds > 0)
							.map((p) => ({ name: p.name, hours: secondsToHours(p.seconds) })),
						gap: result.hackatimeGap
					}
				: { source: tracker.source, state: result.reason, projects: [] };
		}
	}

	return {
		project: {
			id: project.id,
			name: project.name,
			kind: project.kind,
			demoUrl: project.demoUrl ?? '',
			hackatimeProject: project.hackatimeProject
		},
		isUpdate: project.ships.length > 0,
		since: since?.toISOString() ?? null,
		hackatime,
		needsPersonal: !(await hasPersonalInfo(user.id)),
		shippingOpen: Boolean(cdnKey()),
		maxScreenshots: MAX_SCREENSHOTS,
		repo: await repoCheck
	};
};

const UPLOAD_PROBLEMS = {
	not_image:
		'screenshots have to be png, jpg or webp, and not animated. hq doesnt take gifs or videos',
	too_big: 'each screenshot has to be under 8 mb',
	not_set_up: 'screenshot uploads arent set up yet',
	quota: 'the screenshot upload is full right now. tell us in #unenshittify-help',
	failed: 'the screenshot upload didnt work. try again in a bit'
} as const;

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const { user, project } = await shippable(locals, params.id);
		const form = await request.formData();
		// saved on the ship, so its review reads the same place even if the site switches
		const hoursSource = project.kind === 'software' ? currentTracker().source : null;

		const parsed = parseShipForm(form, {
			kind: project.kind,
			needsPersonal: !(await hasPersonalInfo(user.id)),
			hoursSource
		});
		const files = form
			.getAll('screenshots')
			.filter((file): file is File => file instanceof File && file.size > 0);
		const errors: Record<string, string> = parsed.ok ? {} : { ...parsed.errors };
		// the repo can have changed since it was added: check its still public with a license
		const repo: RepoProblem | null = project.repoUrl
			? await repoProblem(project.repoUrl)
			: { message: 'add your repo to the project first' };
		if (repo) errors.repo = repo.message;
		if (files.length === 0) errors.screenshots = 'add at least one screenshot';
		else if (files.length > MAX_SCREENSHOTS)
			errors.screenshots = `at most ${MAX_SCREENSHOTS} screenshots`;
		if (!parsed.ok || Object.keys(errors).length > 0) {
			return fail(400, {
				values: parsed.values,
				errors,
				addLicenseUrl: repo?.addLicenseUrl ?? null
			});
		}

		// only upload once everything else is fine, so a typo doesnt leave files on the cdn
		const screenshots: string[] = [];
		for (const file of files) {
			const uploaded = await uploadScreenshot(file, {
				apiKey: cdnKey(),
				baseUrl: CDN_URL ?? process.env.CDN_URL
			});
			if (!uploaded.ok) {
				return fail(400, {
					values: parsed.values,
					errors: { screenshots: UPLOAD_PROBLEMS[uploaded.reason] }
				});
			}
			screenshots.push(uploaded.url);
		}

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
