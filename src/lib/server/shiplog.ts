import { SLACK_BOT_TOKEN, SLACK_SHIPLOG_CHANNEL_ID } from '$app/env/private';
import type { ShipStatus, ShipType } from '@prisma/client';
import { slackEscape } from './notify.ts';
import { getPrisma } from './prisma.ts';
import { getSlackWebClient } from './tickets/runtime.ts';

/**
 * the public shiplog: wipey posts review results in a public channel, like
 * #atlantis-checkpoint, so people talk about them in the thread instead of dming reviewers.
 * approvals and sent back ships go in. rejections never do, because some of them are fraud.
 * hidden (test or fraud) projects never get posted, and hiding a project deletes its posts
 */

export const SHIPLOG_STATUSES: readonly ShipStatus[] = [
	'approved',
	'approved_with_hours_cut',
	'sent_back'
];

const APPROVED: readonly ShipStatus[] = ['approved', 'approved_with_hours_cut'];

function shiplogChannel(): string | null {
	return (SLACK_SHIPLOG_CHANNEL_ID ?? process.env.SLACK_SHIPLOG_CHANNEL_ID)?.trim() || null;
}

const hasBotToken = () => Boolean(SLACK_BOT_TOKEN ?? process.env.SLACK_BOT_TOKEN);

export interface ShiplogPost {
	makerSlackId: string | null;
	reviewerSlackId: string | null;
	projectName: string;
	/** what it replaces, as the maker wrote it */
	replacesWhat: string | null;
	status: ShipStatus;
	/** hardware only: design review or build */
	shipType: ShipType | null;
	/** the project had an approved ship (not a design review) before this one */
	isUpdate: boolean;
	/** sent back at the quick check, not in the full review */
	quickCheck: boolean;
	/** the note the reviewer wrote to the maker */
	note: string | null;
	demoUrl: string | null;
	repoUrl: string | null;
}

/** what wipey posts. the note is quoted like in the result dm, links stay plain so slack links them */
export function shiplogMessage(post: ShiplogPost): string {
	const maker = post.makerSlackId ? `<@${post.makerSlackId}>` : 'someone';
	const reviewer = post.reviewerSlackId ? `<@${post.reviewerSlackId}>` : 'the team';
	const name = `*${slackEscape(post.projectName)}*`;
	const replaces = post.replacesWhat?.trim()
		? `, a replacement for ${slackEscape(post.replacesWhat.trim())}`
		: '';

	let head: string;
	if (post.status === 'sent_back') {
		const where = post.quickCheck ? 'at the quick check ' : '';
		head = `${maker}, ${name} got sent back ${where}by ${reviewer}. it isnt rejected: fix it and ship again.`;
	} else if (post.shipType === 'design') {
		head = `${maker} got the design of ${name}${replaces} approved by ${reviewer}. on to building it!`;
	} else if (post.isUpdate) {
		head = `${maker} shipped an update to ${name}${replaces}, and ${reviewer} approved it!`;
	} else {
		head = `${maker} shipped ${name}${replaces}, and ${reviewer} approved it!`;
	}

	const lines = [head];
	if (post.note?.trim()) {
		lines.push(
			post.note
				.trim()
				.split('\n')
				.map((line) => `> ${slackEscape(line)}`)
				.join('\n')
		);
	}
	const links = [
		post.demoUrl ? `demo: ${slackEscape(post.demoUrl)}` : null,
		post.repoUrl ? `code: ${slackEscape(post.repoUrl)}` : null
	].filter(Boolean);
	if (post.status !== 'sent_back' && links.length > 0) lines.push(links.join(' · '));
	return lines.join('\n');
}

/**
 * posts one result in the shiplog. returns "channel/ts" so it can be deleted later, or null
 * when the shiplog is off, the result doesnt go in it, or slack said no. never throws
 */
export async function postShiplog(post: ShiplogPost): Promise<string | null> {
	const channel = shiplogChannel();
	if (!channel || !hasBotToken() || !SHIPLOG_STATUSES.includes(post.status)) return null;
	try {
		const res = await getSlackWebClient().chat.postMessage({
			channel,
			text: shiplogMessage(post),
			unfurl_links: false,
			unfurl_media: false
		});
		return typeof res.ts === 'string' ? `${channel}/${res.ts}` : null;
	} catch (err) {
		const code = (err as { data?: { error?: string } }).data?.error ?? 'error';
		console.warn(`wipey couldnt post to the shiplog (${code})`);
		return null;
	}
}

/**
 * after a review decision: posts it in the shiplog unless the project is hidden, and saves
 * where the post went on the ship. best effort: a slack or database problem here never undoes
 * the review, it only gets logged
 */
export async function shareReview(input: {
	shipId: number;
	reviewerSlackId: string | null;
	note: string | null;
	quickCheck: boolean;
}): Promise<void> {
	if (!shiplogChannel()) return;
	try {
		const db = getPrisma();
		const ship = await db.ship.findUnique({
			where: { id: input.shipId },
			select: {
				status: true,
				shipType: true,
				demoUrl: true,
				projectId: true,
				project: {
					select: {
						name: true,
						replacesWhat: true,
						repoUrl: true,
						isHidden: true,
						deletedAt: true,
						user: { select: { slackId: true } }
					}
				}
			}
		});
		if (!ship || ship.project.isHidden || ship.project.deletedAt) return;
		if (!SHIPLOG_STATUSES.includes(ship.status)) return;

		// an update: the project already had an approved ship that wasnt a design review
		const earlier = APPROVED.includes(ship.status)
			? await db.ship.count({
					where: {
						projectId: ship.projectId,
						id: { lt: input.shipId },
						status: { in: [...APPROVED] },
						NOT: { shipType: 'design' }
					}
				})
			: 0;

		const posted = await postShiplog({
			makerSlackId: ship.project.user.slackId,
			reviewerSlackId: input.reviewerSlackId,
			projectName: ship.project.name,
			replacesWhat: ship.project.replacesWhat,
			status: ship.status,
			shipType: ship.shipType,
			isUpdate: ship.shipType !== 'design' && earlier > 0,
			quickCheck: input.quickCheck,
			note: input.note,
			demoUrl: ship.demoUrl || null,
			repoUrl: ship.project.repoUrl
		});
		if (posted) {
			await db.ship.update({ where: { id: input.shipId }, data: { shiplogPost: posted } });
		}
	} catch (err) {
		console.warn(`couldnt share a review in the shiplog (${(err as Error).message})`);
	}
}

/**
 * when a project gets hidden (test or fraud): deletes everything the shiplog posted about it.
 * a post slack cant delete stays saved, so it can be retried by hiding the project again
 */
export async function unshareProject(projectId: number): Promise<number> {
	let deleted = 0;
	try {
		const db = getPrisma();
		const ships = await db.ship.findMany({
			where: { projectId, shiplogPost: { not: null } },
			select: { id: true, shiplogPost: true }
		});
		if (ships.length === 0 || !hasBotToken()) return 0;
		for (const ship of ships) {
			const [channel, ts] = (ship.shiplogPost ?? '').split('/');
			if (!channel || !ts) continue;
			try {
				await getSlackWebClient().chat.delete({ channel, ts });
			} catch (err) {
				const code = (err as { data?: { error?: string } }).data?.error ?? 'error';
				// already gone counts as deleted
				if (code !== 'message_not_found') {
					console.warn(`wipey couldnt delete a shiplog post (${code})`);
					continue;
				}
			}
			await db.ship.update({ where: { id: ship.id }, data: { shiplogPost: null } });
			deleted += 1;
		}
	} catch (err) {
		console.warn(`couldnt clear the shiplog for a hidden project (${(err as Error).message})`);
	}
	return deleted;
}
