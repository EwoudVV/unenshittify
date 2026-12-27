import { SLACK_WORKSPACE_URL } from '$app/env/private';
import { fail } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { PITCH_MESSAGES, type PitchReviewProblem } from '#lib/server/pitches/messages.ts';
import { PrismaPitchStore } from '#lib/server/pitches/store.ts';
import { pitchVersion } from '#lib/server/pitches/version.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { fetchPublicSlackProfile } from '#lib/server/slackProfiles.ts';
import { getPitchService } from '#lib/server/tickets/runtime.ts';
import type { ThreadMessage } from '#lib/server/tickets/service.ts';
import type { Actions, PageServerLoad } from './$types';

const store = new PrismaPitchStore();

const PROBLEM_STATUS: Record<PitchReviewProblem, number> = {
	not_found: 404,
	reason_required: 400,
	self_review: 403,
	changed: 409,
	project_deleted: 409,
	project_failed: 500
};

function refused(form: 'status' | 'reject', reason: PitchReviewProblem) {
	return fail(PROBLEM_STATUS[reason], { form, problem: PITCH_MESSAGES.reviewProblem(reason) });
}

/** what the reviewer had on screen, see pitchVersion */
function seenVersion(form: FormData): string | undefined {
	return String(form.get('version') ?? '') || undefined;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const { user } = await requireStaff(locals, 'pitchReview');

	const rawSelected = Number.parseInt(url.searchParams.get('pitch') ?? '', 10);
	const [listed, counts] = await Promise.all([store.listForReview(), store.counts()]);
	// a link to an older decided pitch still opens it
	const linked =
		rawSelected > 0 && !listed.some((p) => p.id === rawSelected)
			? await store.findById(rawSelected)
			: null;
	const allPitches = linked ? [...listed, linked] : listed;

	const prisma = getPrisma();
	const allSlackIds = new Set<string>();
	for (const p of allPitches) {
		if (p.slackUserId) allSlackIds.add(p.slackUserId);
		if (p.decidedBySlackId) allSlackIds.add(p.decidedBySlackId);
	}
	if (user.slackId) allSlackIds.add(user.slackId);

	const dbUsers =
		allSlackIds.size > 0
			? await prisma.user.findMany({
					where: { slackId: { in: Array.from(allSlackIds) } },
					select: {
						slackId: true,
						slackAvatarUrl: true,
						firstName: true,
						lastName: true,
						slackUsername: true
					}
				})
			: [];
	const dbUserBySlack = new Map(dbUsers.map((u) => [u.slackId, u]));

	// Backfill missing Slack avatars in the background so SSR never blocks on Slack HTTP
	const missingAvatars = new Set<string>();
	for (const p of allPitches) {
		if (p.slackUserId && !p.slackAvatarUrl && !dbUserBySlack.get(p.slackUserId)?.slackAvatarUrl) {
			missingAvatars.add(p.slackUserId);
		}
	}
	if (missingAvatars.size > 0) {
		void Promise.all(
			Array.from(missingAvatars)
				.slice(0, 16)
				.map(async (slackId) => {
					try {
						const profile = await fetchPublicSlackProfile(slackId);
						if (!profile?.avatar) return;
						if (prisma.pitch?.updateMany) {
							await prisma.pitch.updateMany({
								where: { slackUserId: slackId, slackAvatarUrl: null },
								data: { slackAvatarUrl: profile.avatar }
							});
						}
						await prisma.user.updateMany({
							where: { slackId, slackAvatarUrl: null },
							data: { slackAvatarUrl: profile.avatar }
						});
					} catch {
						// non-fatal
					}
				})
		);
	}

	const resolveHandle = (slackId: string | null | undefined, fallbackName: string): string => {
		if (!slackId) return fallbackName;
		const uname = dbUserBySlack.get(slackId)?.slackUsername?.trim();
		return uname ? `@${uname}` : fallbackName;
	};

	const resolveAvatar = (
		slackId: string | null | undefined,
		existing?: string | null
	): string | null => {
		if (existing) return existing;
		if (!slackId) return null;
		return dbUserBySlack.get(slackId)?.slackAvatarUrl ?? null;
	};

	const selectedPitch =
		(Number.isFinite(rawSelected) ? allPitches.find((p) => p.id === rawSelected) : undefined) ??
		allPitches.find((p) => p.status === 'pending') ??
		allPitches[0] ??
		null;

	const baseMentions: Record<string, string> = {};
	for (const [slackId, u] of dbUserBySlack.entries()) {
		if (!slackId) continue;
		if (u.slackUsername?.trim()) {
			baseMentions[slackId] = `@${u.slackUsername.trim()}`;
		} else {
			const full = `${u.firstName} ${u.lastName}`.trim();
			if (full) baseMentions[slackId] = `@${full}`;
		}
	}

	// Stream Slack thread + mention lookups so switching pitches renders immediately
	const threadPromise: Promise<{ messages: ThreadMessage[]; mentions: Record<string, string> }> =
		selectedPitch
			? (async () => {
					const localUsers = new Map(dbUserBySlack);
					const localBackfill = new Map<string, { avatar: string | null; name: string | null }>();
					const localHandle = (slackId: string | null | undefined, fallbackName: string) => {
						if (!slackId) return fallbackName;
						const uname = localUsers.get(slackId)?.slackUsername?.trim();
						return uname ? `@${uname}` : fallbackName;
					};
					const localAvatar = (slackId: string | null | undefined, existing?: string | null) =>
						existing ??
						(slackId
							? (localUsers.get(slackId)?.slackAvatarUrl ??
								localBackfill.get(slackId)?.avatar ??
								null)
							: null);

					let messages = await getPitchService().fetchThreadMessages(selectedPitch);
					if (messages.length === 0) {
						messages = [
							{
								text: selectedPitch.originalText,
								user: selectedPitch.slackUserId,
								displayName: selectedPitch.slackDisplayName,
								avatarUrl: localAvatar(selectedPitch.slackUserId, selectedPitch.slackAvatarUrl),
								ts: selectedPitch.threadTs,
								isBot: false,
								createdAt: selectedPitch.createdAt.toISOString()
							}
						];
					}

					const mentionedIds = new Set<string>();
					for (const m of messages) {
						for (const match of m.text.matchAll(/<@([A-Z0-9]+)(?:\|[^>]+)?>/g)) {
							mentionedIds.add(match[1]);
						}
					}
					const unknownMentionIds = Array.from(mentionedIds).filter((id) => !localUsers.has(id));
					if (unknownMentionIds.length > 0) {
						const extraUsers = await prisma.user.findMany({
							where: { slackId: { in: unknownMentionIds } },
							select: {
								slackId: true,
								slackAvatarUrl: true,
								firstName: true,
								lastName: true,
								slackUsername: true
							}
						});
						for (const u of extraUsers) {
							localUsers.set(u.slackId, u);
						}
					}

					const msgMissing = Array.from(
						new Set([
							...messages
								.filter((m) => m.user && !m.avatarUrl && !localAvatar(m.user))
								.map((m) => m.user as string),
							...Array.from(mentionedIds).filter((id) => !localUsers.has(id))
						])
					);
					if (msgMissing.length > 0) {
						await Promise.all(
							msgMissing.slice(0, 12).map(async (slackId) => {
								try {
									const profile = await fetchPublicSlackProfile(slackId);
									if (profile) {
										localBackfill.set(slackId, { avatar: profile.avatar, name: profile.name });
									}
								} catch {
									// non-fatal
								}
							})
						);
					}

					const mentions: Record<string, string> = { ...baseMentions };
					for (const [slackId, u] of localUsers.entries()) {
						if (!slackId || mentions[slackId]) continue;
						if (u.slackUsername?.trim()) {
							mentions[slackId] = `@${u.slackUsername.trim()}`;
						} else {
							const full = `${u.firstName} ${u.lastName}`.trim();
							if (full) mentions[slackId] = `@${full}`;
						}
					}
					for (const [slackId, p] of localBackfill.entries()) {
						if (!mentions[slackId] && p.name) {
							mentions[slackId] = `@${p.name}`;
						}
					}

					return {
						messages: messages.map((m) => ({
							...m,
							displayName: m.isBot ? m.displayName : localHandle(m.user, m.displayName),
							avatarUrl: m.avatarUrl ?? localAvatar(m.user)
						})),
						mentions
					};
				})().catch(() => ({ messages: [], mentions: baseMentions }))
			: Promise.resolve({ messages: [], mentions: baseMentions });

	const workspaceUrl = (SLACK_WORKSPACE_URL || 'https://hackclub.slack.com')
		.trim()
		.replace(/\/+$/, '');
	const slackThreadUrl = selectedPitch
		? `${workspaceUrl}/archives/${selectedPitch.channelId}/p${selectedPitch.threadTs.replace('.', '')}`
		: null;

	const linkedProjectIds = Array.from(
		new Set(allPitches.map((p) => p.projectId).filter((id): id is number => Boolean(id)))
	);
	const tierEventRows =
		linkedProjectIds.length > 0
			? await prisma.auditEvent.findMany({
					where: {
						domain: 'project',
						action: 'project.tier_change',
						projectId: { in: linkedProjectIds }
					},
					orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
					take: 100,
					select: { id: true, projectId: true, details: true, createdAt: true }
				})
			: [];
	const tierChangesByProject: Record<
		number,
		Array<{ id: number; fromTier: string | null; toTier: string | null; createdAt: string }>
	> = {};
	for (const ev of tierEventRows) {
		if (!ev.projectId) continue;
		const d = (ev.details ?? {}) as { fromTier?: string | null; toTier?: string | null };
		if (d.fromTier !== 'tier4' && d.toTier !== 'tier4') continue;
		(tierChangesByProject[ev.projectId] ??= []).push({
			id: ev.id,
			fromTier: d.fromTier ?? null,
			toTier: d.toTier ?? null,
			createdAt: ev.createdAt.toISOString()
		});
	}

	const linkedProjects =
		linkedProjectIds.length > 0
			? await prisma.project.findMany({
					where: { id: { in: linkedProjectIds } },
					select: { id: true, name: true, tier: true, deletedAt: true }
				})
			: [];

	return {
		projects: Object.fromEntries(
			linkedProjects.map((project) => [
				project.id,
				{ name: project.name, tier: project.tier, deleted: project.deletedAt !== null }
			])
		),
		pitches: allPitches.map((p) => ({
			id: p.id,
			version: pitchVersion(p),
			slackUserId: p.slackUserId,
			slackDisplayName: resolveHandle(p.slackUserId, p.slackDisplayName),
			slackAvatarUrl: resolveAvatar(p.slackUserId, p.slackAvatarUrl),
			channelId: p.channelId,
			threadTs: p.threadTs,
			projectName: p.projectName,
			kind: p.kind,
			projectId: p.projectId,
			replacesWhat: p.replacesWhat,
			scopeSummary: p.scopeSummary,
			estimateAndPlan: p.estimateAndPlan,
			extraLinks: p.extraLinks,
			originalText: p.originalText,
			status: p.status,
			rejectionReason: p.rejectionReason,
			decidedByName: p.decidedByName
				? resolveHandle(p.decidedBySlackId, p.decidedByName)
				: null,
			decidedAt: p.decidedAt ? p.decidedAt.toISOString() : null,
			createdAt: p.createdAt.toISOString(),
			updatedAt: p.updatedAt.toISOString()
		})),
		counts,
		tierChangesByProject,
		viewerSlackId: user.slackId ?? null,
		selectedId: selectedPitch?.id ?? null,
		thread: threadPromise,
		mentions: baseMentions,
		slackThreadUrl
	};
};

export const actions: Actions = {
	reply: async ({ locals, request }) => {
		const { user } = await requireStaff(locals, 'pitchReview');
		const form = await request.formData();
		const pitchId = Number.parseInt(String(form.get('pitchId') ?? ''), 10);
		const text = String(form.get('message') ?? '').trim();

		if (!Number.isFinite(pitchId) || pitchId <= 0) {
			return fail(400, { form: 'reply', problem: 'pick a pitch first.' });
		}
		if (!text) {
			return fail(400, { form: 'reply', problem: 'write a reply first.' });
		}
		if (text.length > 2000) {
			return fail(400, { form: 'reply', problem: 'keep replies under 2000 characters.' });
		}

		const actorName = `${user.firstName} ${user.lastName}`.trim() || 'pitch reviewer';
		const res = await getPitchService().replyToPitch({
			pitchId,
			actorName,
			actorSlackId: user.slackId,
			text
		});
		if (!res.ok) {
			return fail(res.reason === 'not_found' ? 404 : res.reason === 'internal_note' ? 400 : 502, {
				form: 'reply',
				problem:
					res.reason === 'not_found'
						? 'that pitch is gone.'
						: res.reason === 'internal_note'
							? 'messages starting with ! are internal-only and cannot be sent to the public thread.'
							: 'could not post to slack — check bot token or channel permissions.'
			});
		}
		return { form: 'reply', ok: true };
	},

	approve: async ({ locals, request }) => {
		const { user } = await requireStaff(locals, 'pitchReview');
		const form = await request.formData();
		const pitchId = Number.parseInt(String(form.get('pitchId') ?? ''), 10);
		if (!Number.isFinite(pitchId) || pitchId <= 0) {
			return fail(400, { form: 'status', problem: 'invalid pitch id.' });
		}
		const actorName = `${user.firstName} ${user.lastName}`.trim() || 'pitch reviewer';
		const res = await getPitchService().approvePitch({
			pitchId,
			actorSlackId: user.slackId,
			actorName,
			seenVersion: seenVersion(form)
		});
		if (!res.ok) return refused('status', res.reason);
		return { form: 'status', status: 'approved', projectId: res.pitch.projectId };
	},

	reject: async ({ locals, request }) => {
		const { user } = await requireStaff(locals, 'pitchReview');
		const form = await request.formData();
		const pitchId = Number.parseInt(String(form.get('pitchId') ?? ''), 10);
		const reason = String(form.get('reason') ?? '').trim();
		if (!Number.isFinite(pitchId) || pitchId <= 0) {
			return fail(400, { form: 'reject', problem: 'invalid pitch id.' });
		}
		if (!reason) {
			return fail(400, { form: 'reject', problem: 'please enter a reason for rejecting this pitch.' });
		}
		if (reason.length > 2000) {
			return fail(400, { form: 'reject', problem: 'keep the rejection reason under 2000 characters.' });
		}
		const actorName = `${user.firstName} ${user.lastName}`.trim() || 'pitch reviewer';
		const res = await getPitchService().rejectPitch({
			pitchId,
			actorSlackId: user.slackId,
			actorName,
			reason,
			seenVersion: seenVersion(form)
		});
		if (!res.ok) return refused('reject', res.reason);
		return { form: 'reject', ok: true, status: 'rejected' };
	},

	reopen: async ({ locals, request }) => {
		const { user } = await requireStaff(locals, 'pitchReview');
		const form = await request.formData();
		const pitchId = Number.parseInt(String(form.get('pitchId') ?? ''), 10);
		if (!Number.isFinite(pitchId) || pitchId <= 0) {
			return fail(400, { form: 'status', problem: 'invalid pitch id.' });
		}
		const res = await getPitchService().reopenPitch({
			pitchId,
			actorSlackId: user.slackId,
			seenVersion: seenVersion(form)
		});
		if (!res.ok) return refused('status', res.reason);
		return { form: 'status', status: 'pending' };
	}
};
