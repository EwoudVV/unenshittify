import type { Ticket } from '@prisma/client';
import type { KnownBlock } from '@slack/types';
import { escapeMrkdwn, TICKET_MESSAGES } from './messages.ts';

export const ACTION_IDS = {
	PUBLIC_RESOLVE: 'support_public_resolve',
	PUBLIC_REOPEN: 'support_public_reopen',
	TICKETS_CHANNEL_RESOLVE: 'support_tickets_resolve'
} as const;

export interface SlackFileAttachment {
	permalink?: string;
	name?: string;
}

export function buildSlackThreadUrl(
	workspaceUrl: string,
	channelId: string,
	messageTs: string | null | undefined
): string | null {
	if (!messageTs) return null;
	const base = workspaceUrl.replace(/\/+$/, '');
	return `${base}/archives/${channelId}/p${messageTs.replace('.', '')}`;
}

const BROADCAST_MENTION_RE = /<!(channel|here|everyone)(?:\|[^>]*)?>/i;
const BROADCAST_MENTION_GLOBAL_RE = /<!(channel|here|everyone)(?:\|[^>]*)?>/gi;
// user group pings, like <!subteam^S0123|@team>
const GROUP_MENTION_GLOBAL_RE = /<!subteam\^[A-Z0-9]+(?:\|([^>]*))?>/gi;
const STAFF_SKIP_PREFIXES = ['📌', ':pushpin:', '[no-ticket]', '[pin]'];

export function containsBroadcastMention(text: string | undefined | null): boolean {
	if (!text) return false;
	return BROADCAST_MENTION_RE.test(text);
}

// slack sends message text already escaped, so it isn't escaped again. this only turns its pings
// into plain text, so a copy in another message doesn't ping everyone (or a user group) again
export function sanitizeBroadcastMentions(text: string): string {
	return text
		.replace(BROADCAST_MENTION_GLOBAL_RE, (_match, target: string) => `@${target}`)
		.replace(GROUP_MENTION_GLOBAL_RE, (_match, label?: string) => label || '@group');
}

/** a reply in a ticket thread that starts with ! is a note for the team, not for the asker */
export function isTeamOnlyNote(text: string | undefined | null): boolean {
	return (text ?? '').trimStart().startsWith('!');
}

export function startsWithStaffSkipPrefix(text: string | undefined | null): boolean {
	const trimmed = (text ?? '').trimStart().toLowerCase();
	return STAFF_SKIP_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

export function formatTextWithAttachments(
	text: string | undefined | null,
	files?: SlackFileAttachment[] | null
): string {
	const base = sanitizeBroadcastMentions((text ?? '').trim());
	if (!files || files.length === 0) {
		return base || '(attachment only)';
	}

	const links = files
		.filter((f) => Boolean(f.permalink))
		.map((f) => `<${f.permalink}|${escapeMrkdwn(f.name?.trim() || 'attachment')}>`);

	if (links.length === 0) {
		return base || '(attachment only)';
	}

	return `${base}\n\n📎 *Attachments:*\n${links.join('\n')}`.trim();
}

export function buildPublicBlocks(ticket: Ticket, docsUrl: string): KnownBlock[] {
	const button =
		ticket.status === 'resolved'
			? {
					type: 'button' as const,
					text: { type: 'plain_text' as const, text: 'Reopen', emoji: true },
					action_id: ACTION_IDS.PUBLIC_REOPEN,
					value: String(ticket.id)
				}
			: {
					type: 'button' as const,
					text: { type: 'plain_text' as const, text: 'Mark Resolved', emoji: true },
					style: 'primary' as const,
					action_id: ACTION_IDS.PUBLIC_RESOLVE,
					value: String(ticket.id)
				};

	return [
		{
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: TICKET_MESSAGES.ticketOpened(docsUrl)
			}
		},
		{
			type: 'actions',
			elements: [button]
		}
	];
}

export function buildTicketsChannelBlocks(ticket: Ticket, workspaceUrl: string): KnownBlock[] {
	const threadUrl = buildSlackThreadUrl(workspaceUrl, ticket.channelId, ticket.threadTs);
	const statusEmoji = ticket.status === 'resolved' ? ':white_check_mark:' : ':large_yellow_circle:';
	const statusLabel =
		ticket.status === 'resolved'
			? ticket.resolvedByName
				? `Resolved by ${escapeMrkdwn(ticket.resolvedByName)}`
				: 'Resolved'
			: 'Open';

	const headerElements: Array<
		{ type: 'image'; image_url: string; alt_text: string } | { type: 'mrkdwn'; text: string }
	> = [];

	if (ticket.slackAvatarUrl) {
		headerElements.push({
			type: 'image',
			image_url: ticket.slackAvatarUrl,
			alt_text: ticket.slackDisplayName
		});
	}

	headerElements.push({
		type: 'mrkdwn',
		text: `*${escapeMrkdwn(ticket.slackDisplayName)}* (<@${ticket.slackUserId}>)`
	});

	const blocks: KnownBlock[] = [
		{
			type: 'context',
			elements: headerElements
		},
		{
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: sanitizeBroadcastMentions(ticket.originalText).slice(0, 2900)
			}
		},
		{
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: threadUrl
						? `${statusEmoji} *${statusLabel}* | <${threadUrl}|View thread>`
						: `${statusEmoji} *${statusLabel}*`
				}
			]
		}
	];

	// No Claim button — only Mark Resolved while open
	if (ticket.status !== 'resolved') {
		blocks.push({
			type: 'actions',
			elements: [
				{
					type: 'button',
					text: { type: 'plain_text', text: 'Mark Resolved', emoji: true },
					style: 'primary',
					action_id: ACTION_IDS.TICKETS_CHANNEL_RESOLVE,
					value: String(ticket.id)
				}
			]
		});
	}

	return blocks;
}
