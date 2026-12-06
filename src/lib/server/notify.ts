import { SLACK_BOT_TOKEN } from '$app/env/private';
import type { ShipStatus } from '@prisma/client';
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
