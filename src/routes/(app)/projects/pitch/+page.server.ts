import { SLACK_WORKSPACE_URL } from '$app/env/private';
import { fail, redirect } from '@sveltejs/kit';
import { PITCH_MESSAGES } from '#lib/server/pitches/messages.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { buildSlackThreadUrl } from '#lib/server/tickets/blocks.ts';
import { getPitchService } from '#lib/server/tickets/runtime.ts';
import type { Actions, PageServerLoad } from './$types';

function requireUser(user: App.Locals['user']): NonNullable<App.Locals['user']> {
	if (!user) redirect(303, '/auth/login?next=/projects/pitch');
	return user;
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = requireUser(locals.user);
	const workspaceUrl = (SLACK_WORKSPACE_URL || 'https://hackclub.slack.com').trim();
	const prisma = getPrisma();
	const [rows, tierEventRows] = await Promise.all([
		user.slackId
			? prisma.pitch.findMany({
					where: { slackUserId: user.slackId },
					orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
					take: 50,
					select: {
						id: true,
						projectName: true,
						kind: true,
						status: true,
						rejectionReason: true,
						projectId: true,
						channelId: true,
						threadTs: true,
						createdAt: true
					}
				})
			: Promise.resolve([]),
		prisma.auditEvent.findMany({
			where: {
				domain: 'project',
				action: 'project.tier_change',
				affectedUserId: user.id
			},
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take: 50,
			select: {
				id: true,
				projectId: true,
				details: true,
				createdAt: true
			}
		})
	]);

	const tierChanges = tierEventRows
		.map((ev) => {
			const d = (ev.details ?? {}) as {
				projectName?: string;
				fromTier?: string | null;
				toTier?: string | null;
				source?: string;
			};
			if (d.fromTier !== 'tier4' && d.toTier !== 'tier4') return null;
			return {
				id: ev.id,
				projectId: ev.projectId,
				projectName: d.projectName || (ev.projectId ? `Project #${ev.projectId}` : 'Project'),
				fromTier: d.fromTier ?? null,
				toTier: d.toTier ?? null,
				source: d.source ?? 'owner_change',
				createdAt: ev.createdAt.toISOString()
			};
		})
		.filter((item): item is NonNullable<typeof item> => item !== null);

	// a project can be deleted after its pitch, and then theres nothing to open
	const linkedIds = [...rows, ...tierChanges]
		.map((row) => row.projectId)
		.filter((id): id is number => id !== null);
	const existing =
		linkedIds.length > 0
			? await prisma.project.findMany({
					where: { id: { in: linkedIds }, deletedAt: null },
					select: { id: true }
				})
			: [];
	const openable = new Set(existing.map((project) => project.id));
	const openId = (id: number | null) => (id !== null && openable.has(id) ? id : null);

	return {
		slackLinked: Boolean(user.slackId),
		pitches: rows.map((p) => ({
			id: p.id,
			projectName: p.projectName ?? `Pitch #${p.id}`,
			kind: p.kind,
			status: p.status,
			rejectionReason: p.rejectionReason,
			projectId: openId(p.projectId),
			projectDeleted: p.projectId !== null && !openable.has(p.projectId),
			createdAt: p.createdAt.toISOString(),
			threadUrl: buildSlackThreadUrl(workspaceUrl, p.channelId, p.threadTs)
		})),
		tierChanges: tierChanges.map((ev) => ({ ...ev, projectId: openId(ev.projectId) }))
	};
};

export const actions: Actions = {
	delete: async ({ locals, request }) => {
		const user = requireUser(locals.user);
		if (!user.slackId) {
			return fail(400, { problem: 'link your slack account first.' });
		}
		const form = await request.formData();
		const pitchId = Number.parseInt(String(form.get('pitchId') ?? ''), 10);
		if (!Number.isFinite(pitchId) || pitchId <= 0) {
			return fail(400, { problem: 'invalid pitch id.' });
		}

		const res = await getPitchService().deletePitch({
			pitchId,
			actorSlackId: user.slackId
		});
		if (!res.ok) {
			const status = res.reason === 'not_found' ? 404 : res.reason === 'forbidden' ? 403 : 400;
			const problem =
				res.reason === 'not_found'
					? 'that pitch no longer exists.'
					: res.reason === 'forbidden'
						? PITCH_MESSAGES.unauthorizedPitchOwnerAction
						: PITCH_MESSAGES.ownerActionProblem(res.reason);
			return fail(status, { problem });
		}
		return { ok: true, deleted: true };
	}
};
