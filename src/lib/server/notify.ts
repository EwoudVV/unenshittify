import { SLACK_BOT_TOKEN } from '$app/env/private';
import type { ShipStatus } from '@prisma/client';
import { type ChosenOption, formatRolls, type ItemKind, orderLabel } from '../shop.ts';
import { getSlackWebClient } from './tickets/runtime.ts';

/** slack reads <, > and & as formatting (mentions like <!channel>), so the text has to escape them */
export function slackEscape(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function reviewMessage(input: {
	projectName: string;
	projectUrl: string;
	status: ShipStatus;
	note: string | null;
	rolls: number | null;
}): string {
	const name = `*${slackEscape(input.projectName)}*`;
	const rolls = input.rolls === null ? '' : ` you got ${input.rolls} rolls.`;
	const lines: Record<ShipStatus, string> = {
		pending: `your ship of ${name} is waiting for review.`,
		approved: `your ship of ${name} got approved!${rolls}`,
		approved_with_hours_cut: `your ship of ${name} got approved, with some hours cut.${rolls}`,
		sent_back: `your ship of ${name} got sent back. fix it and ship again whenever youre ready.`,
		rejected: `your ship of ${name} got rejected.`
	};
	const note = input.note
		? `\n${input.note
				.split('\n')
				.map((line) => `> ${slackEscape(line)}`)
				.join('\n')}`
		: '';
	return `${lines[input.status]}${note}\n${input.projectUrl}`;
}

/**
 * wipey dms the result of a review (docs/submissions.md: "when a review is done wipey should
 * dm them the result and the notes"). best effort: a failed dm never undoes a review
 */
export async function dmReviewResult(input: {
	slackId: string | null;
	projectName: string;
	projectUrl: string;
	status: ShipStatus;
	note: string | null;
	rolls: number | null;
}): Promise<void> {
	if (!input.slackId || !(SLACK_BOT_TOKEN ?? process.env.SLACK_BOT_TOKEN)) return;
	try {
		await getSlackWebClient().chat.postMessage({
			channel: input.slackId,
			text: reviewMessage(input),
			unfurl_links: false,
			unfurl_media: false
		});
	} catch (err) {
		const code = (err as { data?: { error?: string } }).data?.error ?? 'error';
		console.warn(`wipey couldnt dm a review result (${code})`);
	}
}

export function orderMessage(input: {
	itemName: string;
	kind: ItemKind;
	quantity: number;
	/** what they picked, so the dm says which one it was */
	options: readonly ChosenOption[];
	status: 'fulfilled' | 'rejected' | 'cancelled';
	/** rolls that went back, for rejected and cancelled orders */
	refund: number | null;
	reason: string | null;
	trackingUrl: string | null;
	note: string | null;
	ordersUrl: string;
}): string {
	const label = orderLabel(input.itemName, input.quantity, input.kind, input.options);
	const item = `*${slackEscape(input.itemName)}*${slackEscape(label.slice(input.itemName.length))}`;
	const back = input.refund === null ? '' : ` your ${formatRolls(input.refund)} are back.`;
	const lines: Record<typeof input.status, string> = {
		fulfilled: `your order of ${item} got sent!`,
		rejected: `your order of ${item} got rejected.${back}`,
		cancelled: `your order of ${item} got cancelled.${back}`
	};
	const parts = [lines[input.status]];
	if (input.trackingUrl) parts.push(`tracking: ${slackEscape(input.trackingUrl)}`);
	const quote = input.status === 'fulfilled' ? input.note : input.reason;
	if (quote)
		parts.push(
			quote
				.split('\n')
				.map((line) => `> ${slackEscape(line)}`)
				.join('\n')
		);
	parts.push(input.ordersUrl);
	return parts.join('\n');
}

/**
 * wipey dms someone when their order changes (docs/submissions.md: "wipey dms them when their
 * order changes"). best effort: a failed dm never undoes the decision
 */
export async function dmOrderUpdate(input: {
	slackId: string | null;
	itemName: string;
	kind: ItemKind;
	quantity: number;
	options: readonly ChosenOption[];
	status: 'fulfilled' | 'rejected' | 'cancelled';
	refund: number | null;
	reason: string | null;
	trackingUrl: string | null;
	note: string | null;
	ordersUrl: string;
}): Promise<void> {
	if (!input.slackId || !(SLACK_BOT_TOKEN ?? process.env.SLACK_BOT_TOKEN)) return;
	try {
		await getSlackWebClient().chat.postMessage({
			channel: input.slackId,
			text: orderMessage(input),
			unfurl_links: false,
			unfurl_media: false
		});
	} catch (err) {
		const code = (err as { data?: { error?: string } }).data?.error ?? 'error';
		console.warn(`wipey couldnt dm an order update (${code})`);
	}
}
