import { error, json } from '@sveltejs/kit';
import { hasValidPreflightCache, runPreflightChecks } from '#lib/server/preflight.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { getOwnedProject } from '#lib/server/projects.ts';
import type { RequestHandler } from './$types';

const REFRESH_COOLDOWN_MS = 15_000;
const refreshTimestamps = ((
	globalThis as { __uePreflightRefreshAt?: Map<string, number> }
).__uePreflightRefreshAt ??= new Map());

export const GET: RequestHandler = async ({ locals, params, url }) => {
	const user = locals.user;
	if (!user) throw error(401, 'unauthorized');

	const projectId = Number(params.id);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) throw error(404, 'Not found');

	const project = await getOwnedProject(user.id, projectId);
	if (!project) throw error(404, 'Not found');

	const journals = await getPrisma().journalEntry.findMany({
		where: { projectId: project.id, userId: user.id },
		orderBy: { loggedAt: 'desc' },
		take: 20,
		select: { id: true, title: true, content: true, loggedAt: true }
	});

	const projectInput = {
		id: project.id,
		name: project.name,
		description: project.description,
		kind: project.kind,
		repoUrl: project.repoUrl,
		demoUrl: project.demoUrl,
		coverImageUrl: project.coverImageUrl,
		whatGotWorse: project.whatGotWorse
	};

	const wantsRefresh = url.searchParams.get('refresh') === '1';
	const willFetch = wantsRefresh || !hasValidPreflightCache(projectInput, journals);
	if (willFetch) {
		const key = `${user.id}:${project.id}`;
		const now = Date.now();
		const last = refreshTimestamps.get(key) ?? 0;
		if (now - last < REFRESH_COOLDOWN_MS) {
			return json(
				{ error: 'too many pre-flight refreshes. wait a few seconds and try again.' },
				{ status: 429, headers: { 'retry-after': String(Math.ceil((REFRESH_COOLDOWN_MS - (now - last)) / 1000)) } }
			);
		}
		refreshTimestamps.set(key, now);
	}

	const report = await runPreflightChecks(projectInput, journals, { bypassCache: wantsRefresh });

	return json(report);
};
