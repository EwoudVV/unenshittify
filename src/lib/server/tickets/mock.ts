import type { Ticket } from '@prisma/client';
import type { ThreadMessage } from './service.ts';

const extraReplies = new Map<string, ThreadMessage[]>();

export function isMockTicket(ticket: Pick<Ticket, 'channelId' | 'threadTs'>): boolean {
	return ticket.channelId === 'CMOCKSUPPORT' || ticket.threadTs.startsWith('mock.');
}

function seededReplies(ticket: Ticket): ThreadMessage[] {
	const base = ticket.createdAt.getTime();
	const ts = (offsetMins: number) => ((base + offsetMins * 60_000) / 1000).toFixed(6);
	const iso = (offsetMins: number) => new Date(base + offsetMins * 60_000).toISOString();

	const root: ThreadMessage = {
		text: ticket.originalText,
		user: ticket.slackUserId,
		displayName: ticket.slackDisplayName,
		avatarUrl: ticket.slackAvatarUrl,
		ts: ticket.threadTs,
		isBot: false,
		createdAt: ticket.createdAt.toISOString()
	};

	const botAck: ThreadMessage = {
		text: `opened ticket #${ticket.id} — someone from support will jump in shortly :yay:`,
		user: 'UBOT0001',
		displayName: 'unenshittify bot',
		avatarUrl: null,
		ts: ts(1),
		isBot: true,
		createdAt: iso(1)
	};

	if (ticket.threadTs === 'mock.1734150000.000100') {
		return [
			root,
			botAck,
			{
				text: 'i already tried re-logging into hackatime and refreshing /projects, still blank :/',
				user: ticket.slackUserId,
				displayName: ticket.slackDisplayName,
				avatarUrl: ticket.slackAvatarUrl,
				ts: ts(6),
				isBot: false,
				createdAt: iso(6)
			}
		];
	}

	if (ticket.threadTs === 'mock.1734150000.000200') {
		return [
			root,
			botAck,
			{
				text: 'repo is here if you want to check: github.com/torvalds/test-cli — tests pass on linux & macos',
				user: ticket.slackUserId,
				displayName: ticket.slackDisplayName,
				avatarUrl: ticket.slackAvatarUrl,
				ts: ts(12),
				isBot: false,
				createdAt: iso(12)
			}
		];
	}

	if (ticket.threadTs === 'mock.1734150000.000300') {
		return [root, botAck];
	}

	if (ticket.threadTs === 'mock.1734150000.000400') {
		return [
			root,
			botAck,
			{
				text: 'yep! reviewers need to clone and test it, so please make the repo public before hitting ship :thumbsup:',
				user: 'U099XEGJQSW',
				displayName: 'Priyadarshan Mahankuda',
				avatarUrl:
					'https://avatars.slack-edge.com/2026-08-11/11825220265488_80088ef3869bd046c412_512.png',
				ts: ts(9),
				isBot: false,
				createdAt: iso(9)
			},
			{
				text: 'got it, made it public now — thank you!! :yay:',
				user: ticket.slackUserId,
				displayName: ticket.slackDisplayName,
				avatarUrl: ticket.slackAvatarUrl,
				ts: ts(14),
				isBot: false,
				createdAt: iso(14)
			}
		];
	}

	if (ticket.threadTs === 'mock.1734150000.000500') {
		return [
			root,
			botAck,
			{
				text: 'head to /settings to save your shipping address — physical shop items pull it from there automatically!',
				user: 'U099XEGJQSW',
				displayName: 'Priyadarshan Mahankuda',
				avatarUrl:
					'https://avatars.slack-edge.com/2026-08-11/11825220265488_80088ef3869bd046c412_512.png',
				ts: ts(7),
				isBot: false,
				createdAt: iso(7)
			}
		];
	}

	return [root, botAck];
}

export function getMockThreadMessages(ticket: Ticket): ThreadMessage[] {
	return [...seededReplies(ticket), ...(extraReplies.get(ticket.threadTs) ?? [])];
}

export function appendMockReply(
	ticket: Ticket,
	input: {
		actorName: string;
		actorSlackId: string | null;
		actorAvatarUrl?: string | null;
		text: string;
	}
): ThreadMessage {
	const now = new Date();
	const msg: ThreadMessage = {
		text: input.text,
		user: input.actorSlackId ?? 'USTAFF',
		displayName: input.actorName,
		avatarUrl: input.actorAvatarUrl ?? null,
		ts: `${Math.floor(now.getTime() / 1000)}.${String(now.getMilliseconds()).padStart(6, '0')}`,
		isBot: false,
		createdAt: now.toISOString()
	};
	const existing = extraReplies.get(ticket.threadTs) ?? [];
	extraReplies.set(ticket.threadTs, [...existing, msg]);
	return msg;
}
