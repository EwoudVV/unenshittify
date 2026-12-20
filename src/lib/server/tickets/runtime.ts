import crypto from 'node:crypto';
import type { App } from '@slack/bolt';
import { WebClient } from '@slack/web-api';
import {
	DOCS_URL,
	SLACK_APP_TOKEN,
	SLACK_BOT_TOKEN,
	SLACK_HELP_CHANNEL_ID,
	SLACK_SIGNING_SECRET,
	SLACK_STAFF_CHANNEL_ID,
	SLACK_TICKETS_CHANNEL_ID,
	SLACK_WORKSPACE_URL
} from '$app/env/private';
import { PrismaRoleStore, type RoleStore } from '../roles.ts';
import { StaffChannel, StaffRoleStore, slackChannelMembers } from '../staff.ts';
import {
	ACTION_IDS,
	containsBroadcastMention,
	startsWithStaffSkipPrefix,
	type SlackFileAttachment
} from './blocks.ts';
import { TICKET_MESSAGES } from './messages.ts';
import { TicketService, type SlackApiClient } from './service.ts';
import { PrismaTicketStore, type TicketStore } from './store.ts';

const EVENT_DEDUPE_TTL_MS = 5 * 60 * 1000;
const MAX_SEEN_EVENTS = 5000;
const seenEvents = new Map<string, number>();

export function isDuplicateEvent(eventId?: string): boolean {
	if (!eventId) return false;
	const now = Date.now();
	const existing = seenEvents.get(eventId);
	if (existing !== undefined) {
		if (existing > now) return true;
		seenEvents.delete(eventId);
	}
	if (seenEvents.size >= MAX_SEEN_EVENTS) {
		for (const [key, expiresAt] of seenEvents.entries()) {
			if (expiresAt <= now) seenEvents.delete(key);
		}
		while (seenEvents.size >= MAX_SEEN_EVENTS) {
			const oldest = seenEvents.keys().next().value;
			if (oldest === undefined) break;
			seenEvents.delete(oldest);
		}
	}
	seenEvents.set(eventId, now + EVENT_DEDUPE_TTL_MS);
	return false;
}

const globalForSlack = globalThis as typeof globalThis & {
	slackWebClient?: WebClient;
	slackBoltApp?: App;
	slackSocketStarted?: boolean;
	staffChannel?: StaffChannel;
	ticketService?: TicketService;
};

export function getSlackWebClient(): WebClient {
	if (!globalForSlack.slackWebClient) {
		globalForSlack.slackWebClient = new WebClient(SLACK_BOT_TOKEN ?? '');
	}
	return globalForSlack.slackWebClient;
}

/** everyone in the staff channel, kept for a few minutes and shared by every staff check */
function getStaffChannel(): StaffChannel {
	if (!globalForSlack.staffChannel) {
		globalForSlack.staffChannel = new StaffChannel(
			SLACK_STAFF_CHANNEL_ID,
			slackChannelMembers(SLACK_BOT_TOKEN)
		);
	}
	return globalForSlack.staffChannel;
}

/** who counts as staff: team_members, plus everyone in the staff channel */
export function getStaffRoles(): RoleStore {
	return new StaffRoleStore(new PrismaRoleStore(), getStaffChannel());
}

export function getTicketService(): TicketService {
	if (!globalForSlack.ticketService) {
		globalForSlack.ticketService = new TicketService(
			new PrismaTicketStore(),
			getStaffRoles(),
			getSlackWebClient() as unknown as SlackApiClient,
			{
				ticketsChannelId: SLACK_TICKETS_CHANNEL_ID ?? '',
				workspaceUrl: SLACK_WORKSPACE_URL,
				docsUrl: DOCS_URL
			}
		);
	}
	return globalForSlack.ticketService;
}

export interface SlackMessageEventPayload {
	type?: string;
	channel?: string;
	user?: string;
	bot_id?: string;
	subtype?: string;
	thread_ts?: string;
	ts?: string;
	text?: string;
	files?: SlackFileAttachment[];
}

export async function handleSlackMessageEvent(
	msg: SlackMessageEventPayload,
	eventId?: string,
	deps: {
		helpChannelId?: string;
		ticketsChannelId?: string;
		service?: TicketService;
		roles?: RoleStore;
	} = {}
): Promise<boolean> {
	if (isDuplicateEvent(eventId)) return false;

	const ticketsChannelId = deps.ticketsChannelId ?? SLACK_TICKETS_CHANNEL_ID;
	if (ticketsChannelId && msg.channel === ticketsChannelId) {
		return relayTicketThreadReply(msg, ticketsChannelId, deps.service);
	}

	const helpChannelId = deps.helpChannelId ?? SLACK_HELP_CHANNEL_ID;
	if (!helpChannelId) return false;
	if (msg.type && msg.type !== 'message') return false;
	if (!msg.channel || msg.channel !== helpChannelId) return false;
	if (msg.bot_id) return false;
	if (msg.thread_ts) return false;
	if (!msg.user || !msg.ts) return false;
	if (msg.subtype && msg.subtype !== 'file_share') return false;

	// Never open a ticket on @channel / @here / @everyone pings so nobody gets double-pinged
	if (containsBroadcastMention(msg.text)) return false;

	// Allow support/admin staff to post clean announcements (e.g. starting with 📌 or [no-ticket]) without spawning a ticket
	if (startsWithStaffSkipPrefix(msg.text)) {
		const roles = deps.roles ?? getStaffRoles();
		if (await roles.hasSupportAccess(msg.user)) {
			return false;
		}
	}

	const service = deps.service ?? getTicketService();
	await service.createTicketFromMessage({
		slackUserId: msg.user,
		channelId: msg.channel,
		messageTs: msg.ts,
		text: msg.text,
		files: msg.files
	});
	return true;
}

/** a staff reply under a ticket card goes to the askers help thread */
async function relayTicketThreadReply(
	msg: SlackMessageEventPayload,
	ticketsChannelId: string,
	service?: TicketService
): Promise<boolean> {
	if (msg.type && msg.type !== 'message') return false;
	if (msg.bot_id) return false;
	if (!msg.user || !msg.thread_ts || msg.thread_ts === msg.ts) return false;
	// edits, deletes and joins arent replies. thread_broadcast is a reply also sent to the channel
	if (msg.subtype && msg.subtype !== 'file_share' && msg.subtype !== 'thread_broadcast') {
		return false;
	}
	return (service ?? getTicketService()).relayStaffReply({
		ticketsChannelId,
		ticketsThreadTs: msg.thread_ts,
		slackUserId: msg.user,
		text: msg.text,
		files: msg.files
	});
}

export async function handleTicketButtonAction(
	input: {
		actionId: string;
		value?: string;
		actorSlackId: string;
	},
	deps: {
		tickets?: TicketStore;
		service?: TicketService;
	} = {}
): Promise<void> {
	const ticketId = Number.parseInt(input.value ?? '', 10);
	if (!Number.isFinite(ticketId)) return;

	const tickets = deps.tickets ?? new PrismaTicketStore();
	const service = deps.service ?? getTicketService();

	const ticket = await tickets.findById(ticketId);
	if (!ticket) return;

	if (input.actionId === ACTION_IDS.PUBLIC_RESOLVE) {
		if (!(await service.canActOnTicket(ticket, input.actorSlackId))) {
			await service.sendEphemeralNotice({
				channelId: ticket.channelId,
				userId: input.actorSlackId,
				threadTs: ticket.threadTs,
				text: TICKET_MESSAGES.unauthorizedResolve
			});
			return;
		}
		await service.resolveTicket({ ticketId, actorSlackId: input.actorSlackId });
		return;
	}

	if (input.actionId === ACTION_IDS.PUBLIC_REOPEN) {
		if (!(await service.canActOnTicket(ticket, input.actorSlackId))) {
			await service.sendEphemeralNotice({
				channelId: ticket.channelId,
				userId: input.actorSlackId,
				threadTs: ticket.threadTs,
				text: TICKET_MESSAGES.unauthorizedReopen
			});
			return;
		}
		await service.reopenTicket({ ticketId, actorSlackId: input.actorSlackId });
		return;
	}

	if (input.actionId === ACTION_IDS.TICKETS_CHANNEL_RESOLVE) {
		if (!(await service.canActOnTicket(ticket, input.actorSlackId))) {
			await service.sendEphemeralNotice({
				channelId: ticket.ticketsChannelId,
				userId: input.actorSlackId,
				text: TICKET_MESSAGES.unauthorizedTicketsChannelResolve
			});
			return;
		}
		await service.resolveTicket({ ticketId, actorSlackId: input.actorSlackId });
	}
}

export function verifySlackSignature(
	rawBody: string,
	timestampHeader: string | null,
	signatureHeader: string | null,
	signingSecret = SLACK_SIGNING_SECRET
): boolean {
	if (!signingSecret || !timestampHeader || !signatureHeader) return false;
	const ts = Number.parseInt(timestampHeader, 10);
	if (!Number.isFinite(ts)) return false;
	if (Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) return false;

	const baseString = `v0:${timestampHeader}:${rawBody}`;
	const expected = `v0=${crypto.createHmac('sha256', signingSecret).update(baseString).digest('hex')}`;

	const a = Buffer.from(expected, 'utf8');
	const b = Buffer.from(signatureHeader, 'utf8');
	if (a.length !== b.length) return false;
	return crypto.timingSafeEqual(a, b);
}

/**
 * Starts Slack Bolt Socket Mode when SLACK_APP_TOKEN and SLACK_BOT_TOKEN are configured.
 * Safe across Vite HMR reloads via globalThis guard.
 * Never throws: errors are logged. Bolt is only loaded here, so the site boots without it.
 */
export async function startSlackSocketModeIfConfigured(): Promise<void> {
	if (globalForSlack.slackSocketStarted) return;
	if (!SLACK_APP_TOKEN || !SLACK_BOT_TOKEN) return;
	if (!SLACK_HELP_CHANNEL_ID) {
		console.warn(
			'SLACK_APP_TOKEN is set, but SLACK_HELP_CHANNEL_ID is missing; skipping Socket Mode.'
		);
		return;
	}

	globalForSlack.slackSocketStarted = true;

	try {
		const bolt = await import('@slack/bolt');
		const app = new bolt.App({
			token: SLACK_BOT_TOKEN,
			signingSecret: SLACK_SIGNING_SECRET ?? 'socket-mode-unused',
			appToken: SLACK_APP_TOKEN,
			socketMode: true,
			// otherwise bolt checks the bot token (auth.test) inside the constructor, where a bad
			// token or an unreachable slack is an unhandled rejection that crashes the server
			deferInitialization: true
		});

		app.event('message', async ({ event, body }) => {
			const eventId = (body as { event_id?: string }).event_id;
			await handleSlackMessageEvent(event as unknown as SlackMessageEventPayload, eventId);
		});

		for (const actionId of Object.values(ACTION_IDS)) {
			app.action(actionId, async ({ ack, action, body }) => {
				await ack();
				const button = action as { value?: string };
				await handleTicketButtonAction({
					actionId,
					value: button.value,
					actorSlackId: body.user.id
				});
			});
		}

		await app.init();
		await app.start();
		globalForSlack.slackBoltApp = app;
		console.log('Wipey Slack bot connected via Socket Mode');
		// look the staff channel up once now, so a missing scope or invite shows in the log right away
		void getStaffChannel().warm();
	} catch (error) {
		globalForSlack.slackSocketStarted = false;
		console.error('Failed to start Slack Socket Mode:', error);
	}
}

/** closes the socket mode connection, so the process can exit when the site shuts down */
export async function stopSlackSocketMode(): Promise<void> {
	const app = globalForSlack.slackBoltApp;
	globalForSlack.slackBoltApp = undefined;
	globalForSlack.slackSocketStarted = false;
	await app?.stop();
}
