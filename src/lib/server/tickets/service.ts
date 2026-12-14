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
				ts?: string;
			}>;
		}>;
	};
}

export interface SlackUserProfile {
	displayName: string;
	avatarUrl: string | null;
}

export interface ThreadMessage {
	text: string;
	user: string | null;
	displayName: string;
	avatarUrl: string | null;
	ts: string;
	isBot: boolean;
	createdAt: string;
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

	async fetchUserProfile(slackUserId: string): Promise<SlackUserProfile> {
		try {
			const result = await this.slack.users.info({ user: slackUserId });
			const profile = result.user?.profile;
			const displayName = profile?.display_name?.trim() || profile?.real_name?.trim() || 'Unknown';
			const avatarUrl = profile?.image_192 || profile?.image_72 || null;
			return { displayName, avatarUrl };
		} catch {
			return { displayName: 'Unknown', avatarUrl: null };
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

		await this.postThreadMessage(updated, TICKET_MESSAGES.ticketResolved(input.actorSlackId));

		await this.safeRemoveReaction(updated.channelId, updated.threadTs, 'thinking_face');
		await this.safeAddReaction(updated.channelId, updated.threadTs, 'white_check_mark');
		await this.updatePublicResponse(updated);
		updated = await this.deleteTicketsChannelMessage(updated);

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
		await this.updatePublicResponse(updated);
		await this.safeRemoveReaction(updated.channelId, updated.threadTs, 'white_check_mark');
		await this.safeAddReaction(updated.channelId, updated.threadTs, 'thinking_face');

		await this.postThreadMessage(updated, TICKET_MESSAGES.ticketReopened(input.actorSlackId));

		return { ok: true, ticket: updated, changed: true };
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

			const profileCache = new Map<string, SlackUserProfile>();
			const messages: ThreadMessage[] = [];

			for (const msg of result.messages) {
				const userId = msg.user ?? null;
				let profile: SlackUserProfile = { displayName: 'Bot', avatarUrl: null };

				if (userId) {
					const cached = profileCache.get(userId);
					if (cached) {
						profile = cached;
					} else {
						profile = await this.fetchUserProfile(userId);
						profileCache.set(userId, profile);
					}
				}

				const ts = msg.ts ?? '';
				const epochMs = Number.parseFloat(ts) * 1000;
				const createdAt = Number.isFinite(epochMs)
					? new Date(epochMs).toISOString()
					: new Date().toISOString();

				messages.push({
					text: msg.text ?? '',
					user: userId,
					displayName: profile.displayName,
					avatarUrl: profile.avatarUrl,
					ts,
					isBot: Boolean(msg.bot_id),
					createdAt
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

		// the card goes away, but if the team talked under it, that thread stays. leave the help
		// thread's link there so the talk can still be found
		await this.linkHelpThreadUnderCard(ticket, ticket.ticketsMessageTs);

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

	private async linkHelpThreadUnderCard(ticket: Ticket, cardTs: string): Promise<void> {
		try {
			const result = await this.slack.conversations.replies({
				channel: ticket.ticketsChannelId,
				ts: cardTs,
				limit: 2
			});
			if (!result.ok || (result.messages?.length ?? 0) < 2) return;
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
		if (ticket.ticketsMessageTs || !ticket.ticketsChannelId) return ticket;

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
