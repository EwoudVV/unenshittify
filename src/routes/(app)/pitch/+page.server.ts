import { SLACK_PITCHES_CHANNEL_ID, SLACK_WORKSPACE_URL } from '$app/env/private';
import type { ProjectKind } from '@prisma/client';
import { fail, redirect } from '@sveltejs/kit';
import {
	MAX_BOM_ROWS,
	formatEstimateAndPlan,
	type BomItem
} from '#lib/server/pitches/blocks.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { getPitchService } from '#lib/server/tickets/runtime.ts';
import type { Actions, PageServerLoad } from './$types';

function requireUser(user: App.Locals['user']): NonNullable<App.Locals['user']> {
	if (!user) redirect(303, '/auth/login?next=/pitch');
	return user;
}

function buildThreadUrl(channelId: string, threadTs: string): string {
	const base = (SLACK_WORKSPACE_URL || 'https://hackclub.slack.com').trim().replace(/\/+$/, '');
	return `${base}/archives/${channelId}/p${threadTs.replace('.', '')}`;
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = requireUser(locals.user);
	const mine = user.slackId
		? await getPrisma().pitch.findMany({
				where: { slackUserId: user.slackId },
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
				take: 20
			})
		: [];

	return {
		slackConfigured: Boolean(SLACK_PITCHES_CHANNEL_ID),
		myPitches: mine.map((p) => ({
			id: p.id,
			projectName: p.projectName ?? `Pitch #${p.id}`,
			kind: p.kind,
			status: p.status,
			rejectionReason: p.rejectionReason,
			createdAt: p.createdAt.toISOString(),
			threadUrl: buildThreadUrl(p.channelId, p.threadTs)
		}))
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const user = requireUser(locals.user);
		const form = await request.formData();

		const projectName = String(form.get('projectName') ?? '').trim();
		const rawKind = String(form.get('kind') ?? '').trim();
		const replacesWhat = String(form.get('replacesWhat') ?? '').trim();
		const scopeSummary = String(form.get('scopeSummary') ?? '').trim();
		const hours = String(form.get('hours') ?? '').trim();
		const demo = String(form.get('demo') ?? '').trim();
		const extraLinks = String(form.get('extraLinks') ?? '').trim() || null;
		const bomJson = String(form.get('bomJson') ?? '[]');

		const values = { projectName, kind: rawKind, replacesWhat, scopeSummary, hours, demo, extraLinks: extraLinks ?? '' };

		if (!user.slackId) {
			return fail(400, {
				problem: 'link your slack account via hack club auth before submitting a pitch.',
				values
			});
		}

		if (!SLACK_PITCHES_CHANNEL_ID) {
			return fail(503, {
				problem: 'pitches channel is not configured on this server yet (SLACK_PITCHES_CHANNEL_ID).',
				values
			});
		}

		const fieldErrors: Record<string, string> = {};
		if (!projectName) fieldErrors.projectName = 'enter a project name.';
		if (rawKind !== 'software' && rawKind !== 'hardware') {
			fieldErrors.kind = 'choose software or hardware.';
		}
		if (replacesWhat.length < 10) {
			fieldErrors.replacesWhat = 'explain what it replaces and how it got worse (at least 10 characters).';
		}
		if (scopeSummary.length < 20) {
			fieldErrors.scopeSummary = "describe what you're building and why it's tier 4 (at least 20 characters).";
		}
		if (!hours) fieldErrors.hours = 'enter your estimated hours.';
		if (rawKind === 'software' && !demo) {
			fieldErrors.demo = 'explain how you will demo your project.';
		}

		let bom: BomItem[] = [];
		if (rawKind === 'hardware') {
			try {
				const parsed = JSON.parse(bomJson);
				if (Array.isArray(parsed)) {
					bom = parsed
						.filter(
							(r): r is { item: string; price: number | string } =>
								Boolean(r) && typeof r.item === 'string' && (typeof r.price === 'number' || typeof r.price === 'string')
						)
						.map((r) => ({
							item: r.item.trim().slice(0, 80),
							price: Math.round(Number(r.price) * 100) / 100
						}))
						.filter((r) => r.item.length > 0 && Number.isFinite(r.price) && r.price >= 0)
						.slice(0, MAX_BOM_ROWS);
				}
			} catch {
				fieldErrors.bom = 'could not read BOM rows. please re-check your items.';
			}
		}

		if (Object.keys(fieldErrors).length > 0) {
			return fail(400, {
				problem: 'please fix the highlighted fields.',
				fieldErrors,
				values
			});
		}

		const kind = rawKind as ProjectKind;
		const pitch = await getPitchService().createStructuredPitch({
			slackUserId: user.slackId,
			channelId: SLACK_PITCHES_CHANNEL_ID,
			fields: {
				projectName: projectName.slice(0, 120),
				kind,
				replacesWhat: replacesWhat.slice(0, 1000),
				scopeSummary: scopeSummary.slice(0, 1500),
				estimateAndPlan: formatEstimateAndPlan({ hours, kind, demo, bom }),
				extraLinks: extraLinks ? extraLinks.slice(0, 500) : null
			}
		});

		if (!pitch) {
			return fail(502, {
				problem: 'could not post your pitch to slack right now — please try again in a moment.',
				values
			});
		}

		return {
			ok: true,
			submitted: {
				id: pitch.id,
				projectName: pitch.projectName ?? projectName,
				threadUrl: buildThreadUrl(pitch.channelId, pitch.threadTs)
			}
		};
	}
};
