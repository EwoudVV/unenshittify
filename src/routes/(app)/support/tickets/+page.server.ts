import { SLACK_WORKSPACE_URL } from '$app/env/private';
import { fail } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { fetchPublicSlackProfile } from '#lib/server/slackProfiles.ts';
import { appendMockReply, getMockThreadMessages, isMockTicket } from '#lib/server/tickets/mock.ts';
import { getTicketService } from '#lib/server/tickets/runtime.ts';
import type { ThreadMessage } from '#lib/server/tickets/service.ts';
import { PrismaTicketStore } from '#lib/server/tickets/store.ts';
import type { Actions, PageServerLoad } from './$types';

const store = new PrismaTicketStore();

export const load: PageServerLoad = async ({ locals, url }) => {
	const { user } = await requireStaff(locals, 'support');

	const [rawTickets, counts, rawLeaderboard] = await Promise.all([
		store.list({ limit: 150 }),
		store.counts(),
		store.leaderboard(50)
	]);
	const allTickets = rawTickets.filter((t) => !t.threadTs.startsWith('mock.lb.'));

	// Collect all Slack IDs that may need avatar / profile resolution
	const prisma = getPrisma();
	const allSlackIds = new Set<string>();
	for (const t of allTickets) {
		if (t.slackUserId) allSlackIds.add(t.slackUserId);
	}
	for (const entry of rawLeaderboard) {
		if (entry.slackUserId && entry.slackUserId !== 'backend') {
			allSlackIds.add(entry.slackUserId);
		}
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

	// Backfill missing Slack avatars via public Slack profile lookup
	const missingAvatars = new Set<string>();
	for (const t of allTickets) {
		if (t.slackUserId && !t.slackAvatarUrl && !dbUserBySlack.get(t.slackUserId)?.slackAvatarUrl) {
			missingAvatars.add(t.slackUserId);
		}
	}
	for (const slackId of allSlackIds) {
		if (!dbUserBySlack.get(slackId)?.slackAvatarUrl) {
			missingAvatars.add(slackId);
		}
	}

	const backfilledAvatars = new Map<string, { avatar: string | null; name: string | null }>();
	if (missingAvatars.size > 0) {
		await Promise.all(
			Array.from(missingAvatars)
				.slice(0, 16)
				.map(async (slackId) => {
					try {
						const profile = await fetchPublicSlackProfile(slackId);
						if (!profile) return;
						backfilledAvatars.set(slackId, { avatar: profile.avatar, name: profile.name });
						if (prisma.ticket?.updateMany && profile.avatar) {
							await prisma.ticket.updateMany({
								where: { slackUserId: slackId, slackAvatarUrl: null },
								data: { slackAvatarUrl: profile.avatar }
							});
						}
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

	const resolveAvatar = (slackId: string | null | undefined, existing?: string | null): string | null => {
		if (existing) return existing;
		if (!slackId) return null;
		return (
			dbUserBySlack.get(slackId)?.slackAvatarUrl ??
			backfilledAvatars.get(slackId)?.avatar ??
			null
		);
	};

	const rawSelected = Number.parseInt(url.searchParams.get('ticket') ?? '', 10);
	const selectedTicket =
		(Number.isFinite(rawSelected) ? allTickets.find((t) => t.id === rawSelected) : undefined) ??
		allTickets.find((t) => t.status === 'open') ??
		allTickets[0] ??
		null;

	let messages: ThreadMessage[] = [];
	if (selectedTicket) {
		if (isMockTicket(selectedTicket)) {
			messages = getMockThreadMessages(selectedTicket);
		} else {
			messages = await getTicketService().fetchThreadMessages(selectedTicket);
			if (messages.length === 0) {
				messages = [
					{
						text: selectedTicket.originalText,
						user: selectedTicket.slackUserId,
						displayName: selectedTicket.slackDisplayName,
						avatarUrl: resolveAvatar(selectedTicket.slackUserId, selectedTicket.slackAvatarUrl),
						ts: selectedTicket.threadTs,
						isBot: false,
						createdAt: selectedTicket.createdAt.toISOString()
					}
				];
			}
		}

		// Ensure every message author & <@U...> mention has a Slack profile/username if available
		const mentionedIds = new Set<string>();
		for (const m of messages) {
			for (const match of m.text.matchAll(/<@([A-Z0-9]+)(?:\|[^>]+)?>/g)) {
				mentionedIds.add(match[1]);
			}
		}
		const unknownMentionIds = Array.from(mentionedIds).filter(
			(id) => !dbUserBySlack.has(id) && !backfilledAvatars.has(id)
		);
		if (unknownMentionIds.length > 0) {
			const extraUsers = await prisma.user.findMany({
				where: { slackId: { in: unknownMentionIds } },
				select: { slackId: true, slackAvatarUrl: true, firstName: true, lastName: true, slackUsername: true }
			});
			for (const u of extraUsers) {
				dbUserBySlack.set(u.slackId, u);
			}
		}

		const msgMissing = Array.from(
			new Set([
				...messages
					.filter((m) => m.user && !m.avatarUrl && !resolveAvatar(m.user))
					.map((m) => m.user as string),
				...Array.from(mentionedIds).filter((id) => !dbUserBySlack.has(id))
			])
		);
		if (msgMissing.length > 0) {
			await Promise.all(
				msgMissing.slice(0, 12).map(async (slackId) => {
					try {
						const profile = await fetchPublicSlackProfile(slackId);
						if (profile) {
							backfilledAvatars.set(slackId, { avatar: profile.avatar, name: profile.name });
						}
					} catch {
						// non-fatal
					}
				})
			);
		}
		messages = messages.map((m) => ({
			...m,
			displayName: m.isBot ? m.displayName : resolveHandle(m.user, m.displayName),
			avatarUrl: m.avatarUrl ?? resolveAvatar(m.user)
		}));
	}

	const mentions: Record<string, string> = {};
	for (const [slackId, u] of dbUserBySlack.entries()) {
		if (!slackId) continue;
		if (u.slackUsername?.trim()) {
			mentions[slackId] = `@${u.slackUsername.trim()}`;
		} else {
			const full = `${u.firstName} ${u.lastName}`.trim();
			if (full) mentions[slackId] = `@${full}`;
		}
	}
	for (const [slackId, p] of backfilledAvatars.entries()) {
		if (!mentions[slackId] && p.name) {
			mentions[slackId] = `@${p.name}`;
		}
	}

	const enrichedLeaderboard = rawLeaderboard.map((entry, index) => ({
		rank: index + 1,
		slackUserId: entry.slackUserId,
		name: resolveHandle(entry.slackUserId, entry.name),
		count: entry.count,
		avatarUrl: resolveAvatar(entry.slackUserId),
		isMe: Boolean(user.slackId && entry.slackUserId === user.slackId)
	}));

	const myIdx = user.slackId
		? enrichedLeaderboard.findIndex((e) => e.slackUserId === user.slackId)
		: -1;
	const myRank = {
		position: myIdx >= 0 ? myIdx + 1 : null,
		count: myIdx >= 0 ? enrichedLeaderboard[myIdx].count : 0,
		name: resolveHandle(user.slackId, `${user.firstName} ${user.lastName}`.trim() || 'you'),
		avatarUrl: resolveAvatar(user.slackId, user.slackAvatarUrl),
		slackUserId: user.slackId
	};

	const workspaceUrl = (SLACK_WORKSPACE_URL || 'https://hackclub.slack.com')
		.trim()
		.replace(/\/+$/, '');
	const slackThreadUrl = selectedTicket
		? `${workspaceUrl}/archives/${selectedTicket.channelId}/p${selectedTicket.threadTs.replace('.', '')}`
		: null;

	return {
		tickets: allTickets.map((t) => ({
			id: t.id,
			slackUserId: t.slackUserId,
			slackDisplayName: resolveHandle(t.slackUserId, t.slackDisplayName),
			slackAvatarUrl: resolveAvatar(t.slackUserId, t.slackAvatarUrl),
			channelId: t.channelId,
			threadTs: t.threadTs,
			originalText: t.originalText,
			status: t.status,
			resolvedByName: t.resolvedByName,
			resolvedAt: t.resolvedAt ? t.resolvedAt.toISOString() : null,
			createdAt: t.createdAt.toISOString(),
			updatedAt: t.updatedAt.toISOString()
		})),
		counts,
		leaderboard: enrichedLeaderboard.slice(0, 10),
		myRank,
		selectedId: selectedTicket?.id ?? null,
		messages,
		mentions,
		slackThreadUrl
	};
};

export const actions: Actions = {
	reply: async ({ locals, request }) => {
		const { user } = await requireStaff(locals, 'support');
		const form = await request.formData();
		const ticketId = Number.parseInt(String(form.get('ticketId') ?? ''), 10);
		const text = String(form.get('message') ?? '').trim();

		if (!Number.isFinite(ticketId) || ticketId <= 0) {
			return fail(400, { form: 'reply', problem: 'pick a ticket first.' });
		}
		if (!text) {
			return fail(400, { form: 'reply', problem: 'write a reply first.' });
		}
		if (text.length > 2000) {
			return fail(400, { form: 'reply', problem: 'keep replies under 2000 characters.' });
		}

		const actorName = `${user.firstName} ${user.lastName}`.trim() || 'support';
		const existing = await store.findById(ticketId);
		if (!existing) {
			return fail(404, { form: 'reply', problem: 'that ticket is gone.' });
		}
		if (isMockTicket(existing)) {
			appendMockReply(existing, {
				actorName,
				actorSlackId: user.slackId,
				actorAvatarUrl: user.slackAvatarUrl,
				text
			});
			return { form: 'reply', ok: true };
		}

		const res = await getTicketService().replyToTicket({
			ticketId,
			actorName,
			actorSlackId: user.slackId,
			text
		});
		if (!res.ok) {
			return fail(res.reason === 'not_found' ? 404 : 502, {
				form: 'reply',
				problem:
					res.reason === 'not_found'
						? 'that ticket is gone.'
						: 'could not post to slack — check bot token or channel permissions.'
			});
		}
		return { form: 'reply', ok: true };
	},

	resolve: async ({ locals, request }) => {
		const { user } = await requireStaff(locals, 'support');
		const form = await request.formData();
		const ticketId = Number.parseInt(String(form.get('ticketId') ?? ''), 10);
		if (!Number.isFinite(ticketId) || ticketId <= 0) {
			return fail(400, { form: 'status', problem: 'invalid ticket id.' });
		}
		const actorName = `${user.firstName} ${user.lastName}`.trim() || 'support';
		const res = await getTicketService().resolveTicket({
			ticketId,
			actorSlackId: user.slackId,
			actorName
		});
		if (!res.ok) {
			return fail(404, { form: 'status', problem: 'ticket not found.' });
		}
		return { form: 'status', status: 'resolved' };
	},

	reopen: async ({ locals, request }) => {
		const { user } = await requireStaff(locals, 'support');
		const form = await request.formData();
		const ticketId = Number.parseInt(String(form.get('ticketId') ?? ''), 10);
		if (!Number.isFinite(ticketId) || ticketId <= 0) {
			return fail(400, { form: 'status', problem: 'invalid ticket id.' });
		}
		const res = await getTicketService().reopenTicket({
			ticketId,
			actorSlackId: user.slackId
		});
		if (!res.ok) {
			return fail(404, { form: 'status', problem: 'ticket not found.' });
		}
		return { form: 'status', status: 'open' };
	}
};
