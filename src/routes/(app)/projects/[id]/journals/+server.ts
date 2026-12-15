import { BACKEND_API_KEY } from '$app/env/private';
import { error, json, redirect } from '@sveltejs/kit';
import { staffAccess } from '#lib/server/access.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import type { RequestHandler } from './$types';

const CLI_UA_RE = /\b(curl|wget|httpie|undici|node-fetch|python-requests|httpx|go-http-client|bun)\b/i;

function wantsJson(request: Request, url: URL): boolean {
	if (url.searchParams.get('format') === 'json') return true;
	const accept = (request.headers.get('accept') ?? '').toLowerCase();
	if (accept.includes('application/json')) return true;
	const ua = request.headers.get('user-agent') ?? '';
	if (CLI_UA_RE.test(ua)) return true;
	if (!accept.includes('text/html')) return true;
	return false;
}

function hasValidApiKey(request: Request): boolean {
	const expected = (BACKEND_API_KEY ?? process.env.BACKEND_API_KEY ?? '').trim();
	if (expected.length < 32) return false;
	const auth = request.headers.get('authorization');
	const bearer = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : null;
	const headerKey = request.headers.get('x-api-key')?.trim() ?? null;
	return bearer === expected || headerKey === expected;
}

export const GET: RequestHandler = async ({ locals, params, request, url }) => {
	const projectId = Number(params.id);
	if (!Number.isSafeInteger(projectId) || projectId <= 0) {
		error(404, 'Not found');
	}

	if (!wantsJson(request, url)) {
		redirect(303, `/projects/${projectId}#timeline`);
	}

	const apiAuthorized = hasValidApiKey(request);
	if (!apiAuthorized && !locals.user) {
		error(401, 'Unauthorized');
	}

	const prisma = getPrisma();
	const project = await prisma.project.findFirst({
		where: { id: projectId, deletedAt: null },
		select: { id: true, userId: true, name: true, kind: true }
	});
	if (!project) {
		error(404, 'Not found');
	}

	if (!apiAuthorized && locals.user && project.userId !== locals.user.id) {
		const access = await staffAccess(locals.user).catch(() => null);
		const isStaff = Boolean(access?.admin || access?.review || access?.support || access?.fulfillment);
		if (!isStaff) {
			error(404, 'Not found');
		}
	}

	const journals = await prisma.journalEntry.findMany({
		where: { projectId: project.id },
		orderBy: { loggedAt: 'desc' },
		select: {
			id: true,
			title: true,
			content: true,
			timeLogged: true,
			lapseUrls: true,
			loggedAt: true,
			createdAt: true,
			updatedAt: true
		}
	});

	return json({
		project: {
			id: project.id,
			name: project.name,
			kind: project.kind
		},
		journals: journals.map((j) => ({
			id: j.id,
			title: j.title,
			content: j.content,
			timeLogged: Number(j.timeLogged),
			lapseUrls: j.lapseUrls,
			loggedAt: j.loggedAt.toISOString(),
			createdAt: j.createdAt.toISOString(),
			updatedAt: j.updatedAt.toISOString()
		}))
	});
};
