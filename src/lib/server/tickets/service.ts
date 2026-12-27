import type { Ticket } from '@prisma/client';
import type { KnownBlock } from '@slack/types';
import type { RoleStore } from '../roles.ts';
import {
	buildPublicBlocks,
	buildSlackThreadUrl,
	buildTicketsChannelBlocks,
	formatTextWithAttachments,
	isTeamOnlyNote,
	sanitizeBroadcastMentions,
	startsWithStaffSkipPrefix,
	type SlackFileAttachment
} from './blocks.ts';
import { escapeMrkdwn, TICKET_MESSAGES } from './messages.ts';
import type { TicketStore } from './store.ts';

export interface SlackApiClient {
	users: {
		info(args: { user: string }): Promise<{
			user?: {
				profile?: {
					display_name?: string;
					real_name?: string;
					image_192?: string;
					image_72?: string;
				};
			};
		}>;
	};
	chat: {
		postMessage(args: {
			channel: string;
			text: string;
			thread_ts?: string;
			blocks?: KnownBlock[];
			/** with chat:write.customize, the message shows this name and picture instead of wipey's */
			username?: string;
			icon_url?: string;
		}): Promise<{ ok?: boolean; ts?: string }>;
		update(args: {
			channel: string;
			ts: string;
			text: string;
			blocks?: KnownBlock[];
		}): Promise<{ ok?: boolean }>;
		delete(args: { channel: string; ts: string }): Promise<{ ok?: boolean }>;
		postEphemeral(args: {
			channel: string;
			user: string;
			text: string;
			thread_ts?: string;
		}): Promise<{ ok?: boolean }>;
	};
	reactions: {
		add(args: { channel: string; timestamp: string; name: string }): Promise<{ ok?: boolean }>;
		remove(args: { channel: string; timestamp: string; name: string }): Promise<{ ok?: boolean }>;
	};
	conversations: {
		replies(args: { channel: string; ts: string; limit?: number }): Promise<{
			ok?: boolean;
			messages?: Array<{
				text?: string;
				user?: string;
				bot_id?: string;
				username?: string;
				icons?: {
					image_36?: string;
					image_48?: string;
					image_72?: string;
					image_192?: string;
				};
				bot_profile?: {
					name?: string;
					icons?: {
						image_36?: string;
						image_48?: string;
						image_72?: string;
					};
				};
				ts?: string;
				files?: Array<{
					id?: string;
					name?: string;
					title?: string;
					mimetype?: string;
					filetype?: string;
					size?: number;
					url_private?: string;
					url_private_download?: string;
					thumb_360?: string;
					thumb_480?: string;
					thumb_720?: string;
					permalink?: string;
				}>;
			}>;
		}>;
	};
}

export interface SlackUserProfile {
	displayName: string;
	avatarUrl: string | null;
}

export interface ThreadAttachment {
	id: string;
	name: string;
	mimetype: string;
	filetype: string;
	size: number | null;
	isImage: boolean;
	previewUrl: string | null;
	downloadUrl: string | null;
	permalink: string | null;
}

export interface ThreadMessage {
	text: string;
	user: string | null;
	displayName: string;
	avatarUrl: string | null;
	ts: string;
	isBot: boolean;
	createdAt: string;
	files?: ThreadAttachment[];
}

export interface SlackThreadAuthorFields {
	user?: string;
	bot_id?: string;
	username?: string;
	icons?: {
		image_36?: string;
		image_48?: string;
		image_72?: string;
		image_192?: string;
	};
	bot_profile?: {
		name?: string;
		icons?: {
			image_36?: string;
			image_48?: string;
			image_72?: string;
		};
	};
}

/**
 * Resolves the display author for a Slack thread reply. Relayed staff replies posted via
 * `chat:write.customize` carry `bot_id` with a custom `username` (and `icons`) rather than `user`,
 * so we show the real sender instead of "Bot".
 */
export function resolveSlackReplyAuthor(
	msg: SlackThreadAuthorFields,
	profileMap: ReadonlyMap<string, SlackUserProfile>
): { displayName: string; avatarUrl: string | null; isBot: boolean } {
	const userId = msg.user ?? null;
	const profile = userId ? profileMap.get(userId) : undefined;
	const hasBotId = Boolean(msg.bot_id);

	if (userId && !hasBotId) {
		return {
			displayName: profile?.displayName ?? 'Unknown',
			avatarUrl: profile?.avatarUrl ?? null,
			isBot: false
		};
	}

	const customUsername = msg.username?.trim() || null;
	const botProfileName = msg.bot_profile?.name?.trim() || null;
	const customAvatar =
		msg.icons?.image_192 ||
		msg.icons?.image_72 ||
		msg.icons?.image_48 ||
		msg.icons?.image_36 ||
		null;
	const botAvatar =
		msg.bot_profile?.icons?.image_72 ||
		msg.bot_profile?.icons?.image_48 ||
		msg.bot_profile?.icons?.image_36 ||
		null;

	const matchesBotName =
		!customUsername ||
		(botProfileName !== null && customUsername.toLowerCase() === botProfileName.toLowerCase()) ||
		(profile?.displayName !== undefined &&
			customUsername.toLowerCase() === profile.displayName.toLowerCase());

	if (customUsername && !matchesBotName) {
		return {
			displayName: customUsername,
			avatarUrl: customAvatar,
			isBot: false
		};
	}

	return {
		displayName: profile?.displayName ?? customUsername ?? botProfileName ?? 'Bot',
		avatarUrl: profile?.avatarUrl ?? customAvatar ?? botAvatar,
		isBot: hasBotId || !userId
	};
}

export interface TicketServiceConfig {
	ticketsChannelId: string;
	workspaceUrl: string;
	docsUrl: string;
}

export type TicketMutationResult =
	{ ok: true; ticket: Ticket; changed: boolean } | { ok: false; reason: 'not_found' };

export class TicketService {
	constructor(
		private readonly tickets: TicketStore,
		private readonly roles: RoleStore,
		private readonly slack: SlackApiClient,
		private readonly config: TicketServiceConfig
	) {}

	async canActOnTicket(ticket: Ticket, slackUserId: string): Promise<boolean> {
		if (ticket.slackUserId === slackUserId) {
			return true;
		}
		return this.roles.hasSupportAccess(slackUserId);
	}

	private readonly profileCache = new Map<
		string,
		{ at: number; profile: SlackUserProfile; ok: boolean }
	>();

	async fetchUserProfile(slackUserId: string): Promise<SlackUserProfile> {
		const now = Date.now();
		if (!process.env.VITEST) {
			const cached = this.profileCache.get(slackUserId);
			if (cached && now - cached.at < (cached.ok ? 60 * 60_000 : 10 * 60_000)) {
				return cached.profile;
			}
		}
		try {
			const result = await this.slack.users.info({ user: slackUserId });
			const profile = result.user?.profile;
			const displayName = profile?.display_name?.trim() || profile?.real_name?.trim() || 'Unknown';
			const avatarUrl = profile?.image_192 || profile?.image_72 || null;
			const resolved = { displayName, avatarUrl };
			if (!process.env.VITEST) {
				this.profileCache.set(slackUserId, { at: now, profile: resolved, ok: true });
			}
			return resolved;
		} catch {
			const fallback = { displayName: 'Unknown', avatarUrl: null };
			if (!process.env.VITEST) {
				this.profileCache.set(slackUserId, { at: now, profile: fallback, ok: false });
			}
			return fallback;
		}
	}

	async createTicketFromMessage(input: {
		slackUserId: string;
		channelId: string;
		messageTs: string;
		text?: string;
		files?: SlackFileAttachment[];
	}): Promise<Ticket> {
		const existing = await this.tickets.findByThreadTs(input.messageTs);
		if (existing) {
			return existing;
		}

		const profile = await this.fetchUserProfile(input.slackUserId);
		const originalText = formatTextWithAttachments(input.text, input.files).slice(0, 4000);

		let ticket = await this.tickets.create({
			slackUserId: input.slackUserId,
			slackDisplayName: profile.displayName,
			slackAvatarUrl: profile.avatarUrl,
			channelId: input.channelId,
			threadTs: input.messageTs,
			ticketsChannelId: this.config.ticketsChannelId,
			originalText
		});

		try {
			const publicResult = await this.slack.chat.postMessage({
				channel: ticket.channelId,
				thread_ts: ticket.threadTs,
				blocks: buildPublicBlocks(ticket, this.config.docsUrl),
				text: TICKET_MESSAGES.ticketOpenedFallbackText
			});

			if (publicResult.ok && publicResult.ts) {
				ticket = await this.tickets.setPublicResponseTs(ticket.id, publicResult.ts);
			}
		} catch (error) {
			console.error('Failed to post public ticket response:', error);
		}

		await this.safeAddReaction(ticket.channelId, ticket.threadTs, 'thinking_face');

		if (ticket.ticketsChannelId) {
			try {
				const ticketsCardResult = await this.slack.chat.postMessage({
					channel: ticket.ticketsChannelId,
					blocks: buildTicketsChannelBlocks(ticket, this.config.workspaceUrl),
					text: `New support question from ${escapeMrkdwn(ticket.slackDisplayName)}`
				});

				if (ticketsCardResult.ok && ticketsCardResult.ts) {
					ticket = await this.tickets.setTicketsMessageTs(ticket.id, ticketsCardResult.ts);
				}
			} catch (error) {
				console.error('Failed to post #unenshittify-tickets message:', error);
			}
		}

		return ticket;
	}

	/**
	 * a reply in the thread under a ticket's card in the tickets channel goes to the asker's
	 * thread in the help channel, posted by wipey with the staffer's name and picture (like other
	 * ysws help bots). notes starting with ! stay in the tickets channel. returns whether it went
	 */
	async relayStaffReply(input: {
		ticketsChannelId: string;
		ticketsThreadTs: string;
		slackUserId: string;
		text?: string;
		files?: SlackFileAttachment[];
	}): Promise<boolean> {
		const ticket = await this.tickets.findByTicketsMessage(
			input.ticketsChannelId,
			input.ticketsThreadTs
		);
		if (!ticket) return false;
		if (isTeamOnlyNote(input.text)) return false;
		// a resolved card can stay up for what the team said under it. that talk is not for the asker
		if (ticket.status === 'resolved') {
			await this.sendEphemeralNotice({
				channelId: input.ticketsChannelId,
				userId: input.slackUserId,
				threadTs: input.ticketsThreadTs,
				text: TICKET_MESSAGES.relayResolved
			});
			return false;
		}

		const text = sanitizeBroadcastMentions((input.text ?? '').trim());
		const hasFiles = Boolean(input.files && input.files.length > 0);
		// files in the private tickets channel cant be opened by the asker, so they arent copied
		if (hasFiles) {
			await this.sendEphemeralNotice({
				channelId: input.ticketsChannelId,
				userId: input.slackUserId,
				threadTs: input.ticketsThreadTs,
				text: TICKET_MESSAGES.filesNotRelayed
			});
		}
		if (!text) return false;

		const profile = await this.fetchUserProfile(input.slackUserId);
		try {
			const result = await this.slack.chat.postMessage({
				channel: ticket.channelId,
				thread_ts: ticket.threadTs,
				text: text.slice(0, 4000),
				username: profile.displayName,
				...(profile.avatarUrl ? { icon_url: profile.avatarUrl } : {})
			});
			if (result.ok) return true;
		} catch (error) {
			console.error('Failed to relay a ticket reply to the help thread:', error);
		}
		await this.sendEphemeralNotice({
			channelId: input.ticketsChannelId,
			userId: input.slackUserId,
			threadTs: input.ticketsThreadTs,
			text: TICKET_MESSAGES.relayFailed
		});
		return false;
	}

	async resolveTicket(input: {
		ticketId: number;
		actorSlackId?: string | null;
		actorName?: string | null;
	}): Promise<TicketMutationResult> {
		const existing = await this.tickets.findById(input.ticketId);
		if (!existing) {
			return { ok: false, reason: 'not_found' };
		}
		if (existing.status === 'resolved') {
			return { ok: true, ticket: existing, changed: false };
		}

		let resolvedName = input.actorName?.trim() || '';
		if (!resolvedName && input.actorSlackId) {
			const profile = await this.fetchUserProfile(input.actorSlackId);
			resolvedName = profile.displayName;
		}
		if (!resolvedName) {
			resolvedName = 'Backend API';
		}

		let updated = await this.tickets.markResolvedIfOpen(
			existing.id,
			input.actorSlackId ?? null,
			resolvedName
		);
		if (!updated) {
			const latest = await this.tickets.findById(existing.id);
			if (!latest) return { ok: false, reason: 'not_found' };
			return { ok: true, ticket: latest, changed: false };
		}

		const [, , , , deletedUpdated] = await Promise.all([
			this.postThreadMessage(updated, TICKET_MESSAGES.ticketResolved(input.actorSlackId)),
			this.safeRemoveReaction(updated.channelId, updated.threadTs, 'thinking_face'),
			this.safeAddReaction(updated.channelId, updated.threadTs, 'white_check_mark'),
			this.updatePublicResponse(updated),
			this.deleteTicketsChannelMessage(updated)
		]);
		updated = deletedUpdated;

		return { ok: true, ticket: updated, changed: true };
	}

	async reopenTicket(input: {
		ticketId: number;
		actorSlackId?: string | null;
	}): Promise<TicketMutationResult> {
		const existing = await this.tickets.findById(input.ticketId);
		if (!existing) {
			return { ok: false, reason: 'not_found' };
		}
		if (existing.status === 'open') {
			return { ok: true, ticket: existing, changed: false };
		}

		let updated = await this.tickets.markOpenIfResolved(existing.id);
		if (!updated) {
			const latest = await this.tickets.findById(existing.id);
			if (!latest) return { ok: false, reason: 'not_found' };
			return { ok: true, ticket: latest, changed: false };
		}
		updated = await this.recreateTicketsChannelMessage(updated);
		await Promise.all([
			this.updatePublicResponse(updated),
			this.safeRemoveReaction(updated.channelId, updated.threadTs, 'white_check_mark'),
			this.safeAddReaction(updated.channelId, updated.threadTs, 'thinking_face'),
			this.postThreadMessage(updated, TICKET_MESSAGES.ticketReopened(input.actorSlackId))
		]);

		return { ok: true, ticket: updated, changed: true };
	}

	async replyToTicket(input: {
		ticketId: number;
		actorName: string;
		actorSlackId?: string | null;
		text: string;
	}): Promise<{ ok: true } | { ok: false; reason: 'not_found' | 'slack_failed' | 'internal_note' }> {
		const ticket = await this.tickets.findById(input.ticketId);
		if (!ticket) {
			return { ok: false, reason: 'not_found' };
		}
		if (isTeamOnlyNote(input.text) || startsWithStaffSkipPrefix(input.text)) {
			return { ok: false, reason: 'internal_note' };
		}

		let displayName = input.actorName;
		let avatarUrl: string | undefined;
		if (input.actorSlackId) {
			const profile = await this.fetchUserProfile(input.actorSlackId).catch(() => null);
			if (profile?.displayName) displayName = profile.displayName;
			if (profile?.avatarUrl) avatarUrl = profile.avatarUrl;
		}

		try {
			const res = await this.slack.chat.postMessage({
				channel: ticket.channelId,
				thread_ts: ticket.threadTs,
				text: input.text,
				username: displayName,
				...(avatarUrl ? { icon_url: avatarUrl } : {})
			});
			if (res.ok === false) return { ok: false, reason: 'slack_failed' };
			return { ok: true };
		} catch (error) {
			console.error('Failed to post web reply to ticket thread:', error);
			return { ok: false, reason: 'slack_failed' };
		}
	}

	async sendEphemeralNotice(input: {
		channelId: string;
		userId: string;
		text: string;
		threadTs?: string;
	}): Promise<void> {
		try {
			await this.slack.chat.postEphemeral({
				channel: input.channelId,
				user: input.userId,
				text: input.text,
				...(input.threadTs ? { thread_ts: input.threadTs } : {})
			});
		} catch (error) {
			console.error('Failed to send ephemeral notice:', error);
		}
	}

	async fetchThreadMessages(ticket: Ticket): Promise<ThreadMessage[]> {
		try {
			const result = await this.slack.conversations.replies({
				channel: ticket.channelId,
				ts: ticket.threadTs,
				limit: 100
			});

			if (!result.ok || !result.messages) {
				return [];
			}

			const uniqueUserIds = Array.from(
				new Set(
					result.messages
						.map((m) => m.user ?? null)
						.filter((id): id is string => Boolean(id))
				)
			);
			const profileEntries = await Promise.all(
				uniqueUserIds.map(async (id) => [id, await this.fetchUserProfile(id)] as const)
			);
			const profileCache = new Map<string, SlackUserProfile>(profileEntries);
			const messages: ThreadMessage[] = [];

			for (const msg of result.messages) {
				const userId = msg.user ?? null;
				const author = resolveSlackReplyAuthor(msg, profileCache);

				const ts = msg.ts ?? '';
				const epochMs = Number.parseFloat(ts) * 1000;
				const createdAt = Number.isFinite(epochMs)
					? new Date(epochMs).toISOString()
					: new Date().toISOString();

				const files: ThreadAttachment[] = (msg.files ?? [])
					.filter((f) => Boolean(f.url_private || f.permalink || f.thumb_480 || f.thumb_360))
					.map((f, idx) => {
						const mimetype = f.mimetype ?? '';
						const isImage = mimetype.startsWith('image/');
						const rawPreview = isImage
							? (f.thumb_720 ?? f.thumb_480 ?? f.thumb_360 ?? f.url_private ?? null)
							: null;
						const rawDownload = f.url_private_download ?? f.url_private ?? null;
						return {
							id: f.id ?? `${ts}-file-${idx}`,
							name: f.title?.trim() || f.name?.trim() || 'attachment',
							mimetype,
							filetype: f.filetype ?? '',
							size: typeof f.size === 'number' ? f.size : null,
							isImage,
							previewUrl: rawPreview
								? `/api/tickets/file?url=${encodeURIComponent(rawPreview)}`
								: null,
							downloadUrl: rawDownload
								? `/api/tickets/file?url=${encodeURIComponent(rawDownload)}&download=1`
								: f.permalink ?? null,
							permalink: f.permalink ?? null
						};
					});

				messages.push({
					text: msg.text ?? '',
					user: author.isBot ? userId : userId && !msg.bot_id ? userId : null,
					displayName: author.displayName,
					avatarUrl: author.avatarUrl,
					ts,
					isBot: author.isBot,
					createdAt,
					...(files.length > 0 ? { files } : {})
				});
			}

			return messages;
		} catch (error) {
			console.error('Failed to fetch thread messages from Slack:', error);
			return [];
		}
	}

	private async postThreadMessage(ticket: Ticket, text: string): Promise<void> {
		try {
			await this.slack.chat.postMessage({
				channel: ticket.channelId,
				thread_ts: ticket.threadTs,
				text
			});
		} catch (error) {
			console.error('Failed to post in the ticket thread:', error);
		}
	}

	private async updatePublicResponse(ticket: Ticket): Promise<void> {
		if (!ticket.publicResponseTs) return;

		try {
			await this.slack.chat.update({
				channel: ticket.channelId,
				ts: ticket.publicResponseTs,
				blocks: buildPublicBlocks(ticket, this.config.docsUrl),
				text: TICKET_MESSAGES.ticketOpenedFallbackText
			});
		} catch (error) {
			console.error('Failed to update public ticket response:', error);
		}
	}

	private async deleteTicketsChannelMessage(ticket: Ticket): Promise<Ticket> {
		if (!ticket.ticketsMessageTs) return ticket;

		// if the team talked under the card (or we can't verify safely), keep the card so their
		// discussion isn't lost: update it to resolved and leave the help thread's link when replies exist
		const replyState = await this.ticketsCardReplyState(ticket, ticket.ticketsMessageTs);
		if (replyState !== 'none') {
			await this.updateTicketsChannelCard(ticket, ticket.ticketsMessageTs);
			if (replyState === 'has_replies') {
				await this.postHelpThreadLinkUnderCard(ticket, ticket.ticketsMessageTs);
			}
			return ticket;
		}

		try {
			await this.slack.chat.delete({
				channel: ticket.ticketsChannelId,
				ts: ticket.ticketsMessageTs
			});
			return await this.tickets.setTicketsMessageTs(ticket.id, null);
		} catch (error) {
			console.error('Failed to delete #unenshittify-tickets message:', error);
			return ticket;
		}
	}

	private async ticketsCardReplyState(
		ticket: Ticket,
		cardTs: string
	): Promise<'none' | 'has_replies' | 'unknown'> {
		try {
			const result = await this.slack.conversations.replies({
				channel: ticket.ticketsChannelId,
				ts: cardTs,
				limit: 2
			});
			if (!result.ok) return 'unknown';
			return (result.messages?.length ?? 0) >= 2 ? 'has_replies' : 'none';
		} catch (error) {
			console.error('Failed to check replies under the ticket card:', error);
			return 'unknown';
		}
	}

	private async updateTicketsChannelCard(ticket: Ticket, cardTs: string): Promise<void> {
		try {
			const statusText =
				ticket.status === 'resolved'
					? `Resolved support question from ${escapeMrkdwn(ticket.slackDisplayName)}`
					: `Support question from ${escapeMrkdwn(ticket.slackDisplayName)}`;
			await this.slack.chat.update({
				channel: ticket.ticketsChannelId,
				ts: cardTs,
				blocks: buildTicketsChannelBlocks(ticket, this.config.workspaceUrl),
				text: statusText
			});
		} catch (error) {
			console.error('Failed to update #unenshittify-tickets card:', error);
		}
	}

	private async postHelpThreadLinkUnderCard(ticket: Ticket, cardTs: string): Promise<void> {
		try {
			const url = buildSlackThreadUrl(this.config.workspaceUrl, ticket.channelId, ticket.threadTs);
			if (!url) return;
			await this.slack.chat.postMessage({
				channel: ticket.ticketsChannelId,
				thread_ts: cardTs,
				text: TICKET_MESSAGES.ticketsThreadResolved(url, ticket.resolvedByName)
			});
		} catch (error) {
			console.error('Failed to link the help thread under the ticket card:', error);
		}
	}

	private async recreateTicketsChannelMessage(ticket: Ticket): Promise<Ticket> {
		if (!ticket.ticketsChannelId) return ticket;
		if (ticket.ticketsMessageTs) {
			await this.updateTicketsChannelCard(ticket, ticket.ticketsMessageTs);
			return ticket;
		}

		try {
			const result = await this.slack.chat.postMessage({
				channel: ticket.ticketsChannelId,
				blocks: buildTicketsChannelBlocks(ticket, this.config.workspaceUrl),
				text: `Support question reopened for ${escapeMrkdwn(ticket.slackDisplayName)}`
			});
			if (result.ok && result.ts) {
				return await this.tickets.setTicketsMessageTs(ticket.id, result.ts);
			}
			return ticket;
		} catch (error) {
			console.error('Failed to recreate #unenshittify-tickets message:', error);
			return ticket;
		}
	}

	private async safeAddReaction(channel: string, timestamp: string, name: string): Promise<void> {
		try {
			await this.slack.reactions.add({ channel, timestamp, name });
		} catch {
			// Ignore already_reacted or transient reaction failures
		}
	}

	private async safeRemoveReaction(
		channel: string,
		timestamp: string,
		name: string
	): Promise<void> {
		try {
			await this.slack.reactions.remove({ channel, timestamp, name });
		} catch {
			// Ignore no_reaction failures
		}
	}
}
