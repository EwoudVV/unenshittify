import type { Pitch } from '@prisma/client';
import type { ModalView } from '@slack/types';
import type { RoleStore } from '../roles.ts';
import {
	formatTextWithAttachments,
	isTeamOnlyNote,
	startsWithStaffSkipPrefix,
	type SlackFileAttachment
} from '../tickets/blocks.ts';
import {
	resolveSlackReplyAuthor,
	type SlackApiClient,
	type SlackUserProfile,
	type ThreadAttachment,
	type ThreadMessage
} from '../tickets/service.ts';
import {
	blocksContainPitchLauncher,
	buildPitchLauncherBlocks,
	buildPitchPublicBlocks,
	buildPitchReviewCardBlocks,
	buildPitchThreadReplyBlocks,
	buildRejectPitchModal,
	buildSubmitPitchModal,
	formatStructuredPitchText,
	hasStructuredPitchFields,
	type PitchSubmitModalMetadata,
	type StructuredPitchFields
} from './blocks.ts';
import { escapeMrkdwn, PITCH_MESSAGES } from './messages.ts';
import type { PitchStore } from './store.ts';

export interface PitchSlackClient extends SlackApiClient {
	views?: {
		open(args: { trigger_id: string; view: ModalView }): Promise<{ ok?: boolean }>;
		update?(args: { view_id: string; view: ModalView }): Promise<{ ok?: boolean }>;
	};
	pins?: {
		list(args: { channel: string }): Promise<{
			ok?: boolean;
			items?: Array<{ message?: { ts?: string; blocks?: unknown } }>;
		}>;
		add(args: { channel: string; timestamp: string }): Promise<{ ok?: boolean }>;
	};
}

export interface PitchServiceConfig {
	/** Optional private channel where review buttons live instead of in #unenshittify-pitches. */
	reviewChannelId?: string;
	workspaceUrl: string;
	/** Public URL of the /pitch web submission form, linked from the pinned Slack launcher. */
	pitchPageUrl?: string | null;
}

export type PitchMutationResult =
	| { ok: true; pitch: Pitch; changed: boolean }
	| { ok: false; reason: 'not_found' | 'reason_required' };

export class PitchService {
	private readonly profileCache = new Map<
		string,
		{ at: number; profile: SlackUserProfile; ok: boolean }
	>();

	constructor(
		private readonly pitches: PitchStore,
		private readonly roles: RoleStore,
		private readonly slack: PitchSlackClient,
		private readonly config: PitchServiceConfig
	) {}

	private get hasReviewChannel(): boolean {
		return Boolean(this.config.reviewChannelId);
	}

	async canReviewPitch(slackUserId: string): Promise<boolean> {
		return this.roles.hasPitchReviewAccess(slackUserId);
	}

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

	/**
	 * Ensures the pinned "Submit a Tier 4 Pitch" launcher button exists in `#unenshittify-pitches`.
	 * Safe on restart: checks existing pins before posting a new message.
	 */
	async ensureLauncherMessage(channelId: string): Promise<'exists' | 'posted' | 'skipped'> {
		if (!channelId) return 'skipped';
		try {
			if (this.slack.pins?.list) {
				const pinned = await this.slack.pins.list({ channel: channelId });
				if (pinned.ok && pinned.items?.some((i) => blocksContainPitchLauncher(i.message?.blocks))) {
					return 'exists';
				}
			}
		} catch (error) {
			console.warn(
				'Could not read pins in #unenshittify-pitches (needs pins:read scope):',
				error instanceof Error ? error.message : error
			);
			return 'skipped';
		}

		try {
			const posted = await this.slack.chat.postMessage({
				channel: channelId,
				blocks: buildPitchLauncherBlocks(this.config.pitchPageUrl),
				text: PITCH_MESSAGES.launcherFallbackText
			});
			if (!posted.ok || !posted.ts) return 'skipped';

			if (this.slack.pins?.add) {
				try {
					await this.slack.pins.add({ channel: channelId, timestamp: posted.ts });
				} catch (error) {
					console.warn(
						'Posted pitch launcher message, but could not pin it (needs pins:write scope):',
						error instanceof Error ? error.message : error
					);
				}
			}
			return 'posted';
		} catch (error) {
			console.error('Failed to post pitch launcher message:', error);
			return 'skipped';
		}
	}

	async openSubmitModal(input: { triggerId: string; channelId: string }): Promise<boolean> {
		if (!this.slack.views?.open || !input.channelId) return false;
		try {
			const res = await this.slack.views.open({
				trigger_id: input.triggerId,
				view: buildSubmitPitchModal(input.channelId)
			});
			return res.ok !== false;
		} catch (error) {
			console.error('Failed to open submit pitch modal:', error);
			return false;
		}
	}

	async updateSubmitModal(input: {
		viewId: string;
		metadata: PitchSubmitModalMetadata;
	}): Promise<boolean> {
		if (!this.slack.views?.update || !input.viewId || !input.metadata.channelId) return false;
		try {
			const res = await this.slack.views.update({
				view_id: input.viewId,
				view: buildSubmitPitchModal(input.metadata.channelId, input.metadata)
			});
			return res.ok !== false;
		} catch (error) {
			console.error('Failed to update submit pitch modal:', error);
			return false;
		}
	}

	/**
	 * Creates a structured pitch from the Slack modal: posts the formatted pitch card directly as
	 * a top-level message in `#unenshittify-pitches`, stores its `ts` as `threadTs` and
	 * `publicResponseTs`, adds `:thinking_face:`, posts the receipt reply in its thread, and
	 * optionally posts a card in the private review channel.
	 */
	async createStructuredPitch(input: {
		slackUserId: string;
		channelId: string;
		fields: StructuredPitchFields;
	}): Promise<Pitch | null> {
		const profile = await this.fetchUserProfile(input.slackUserId);
		const originalText = formatStructuredPitchText(input.fields);
		const reviewChannelId = this.config.reviewChannelId || null;

		const draftPitch = {
			id: 0,
			slackUserId: input.slackUserId,
			slackDisplayName: profile.displayName,
			slackAvatarUrl: profile.avatarUrl,
			channelId: input.channelId,
			threadTs: '',
			publicResponseTs: null,
			reviewChannelId,
			reviewMessageTs: null,
			projectName: input.fields.projectName,
			kind: input.fields.kind,
			replacesWhat: input.fields.replacesWhat,
			scopeSummary: input.fields.scopeSummary,
			estimateAndPlan: input.fields.estimateAndPlan,
			extraLinks: input.fields.extraLinks,
			originalText,
			status: 'pending' as const,
			rejectionReason: null,
			decidedBySlackId: null,
			decidedByName: null,
			decidedAt: null,
			createdAt: new Date(),
			updatedAt: new Date()
		};

		let cardTs: string | undefined;
		try {
			const posted = await this.slack.chat.postMessage({
				channel: input.channelId,
				blocks: buildPitchPublicBlocks(draftPitch, { showActions: false }),
				text: `New Tier 4 pitch: ${input.fields.projectName} by ${profile.displayName}`
			});
			if (posted.ok && posted.ts) {
				cardTs = posted.ts;
			}
		} catch (error) {
			console.error('Failed to post structured pitch card:', error);
		}

		if (!cardTs) return null;

		let pitch = await this.pitches.create({
			slackUserId: input.slackUserId,
			slackDisplayName: profile.displayName,
			slackAvatarUrl: profile.avatarUrl,
			channelId: input.channelId,
			threadTs: cardTs,
			reviewChannelId,
			projectName: input.fields.projectName,
			kind: input.fields.kind,
			replacesWhat: input.fields.replacesWhat,
			scopeSummary: input.fields.scopeSummary,
			estimateAndPlan: input.fields.estimateAndPlan,
			extraLinks: input.fields.extraLinks,
			originalText
		});

		try {
			const replyResult = await this.slack.chat.postMessage({
				channel: pitch.channelId,
				thread_ts: pitch.threadTs,
				blocks: buildPitchThreadReplyBlocks(pitch, { showActions: !this.hasReviewChannel }),
				text: PITCH_MESSAGES.pitchReceivedFallbackText
			});
			if (replyResult.ok && replyResult.ts) {
				pitch = await this.pitches.setPublicResponseTs(pitch.id, replyResult.ts);
			}
		} catch (error) {
			console.error('Failed to post pitch thread reply:', error);
		}

		await this.safeAddReaction(pitch.channelId, pitch.threadTs, 'thinking_face');

		if (reviewChannelId) {
			try {
				const reviewResult = await this.slack.chat.postMessage({
					channel: reviewChannelId,
					blocks: buildPitchReviewCardBlocks(pitch, this.config.workspaceUrl),
					text: `New Tier 4 pitch: ${escapeMrkdwn(input.fields.projectName)} by ${escapeMrkdwn(pitch.slackDisplayName)}`
				});
				if (reviewResult.ok && reviewResult.ts) {
					pitch = await this.pitches.setReviewMessage(pitch.id, reviewChannelId, reviewResult.ts);
				}
			} catch (error) {
				console.error('Failed to post pitch review card:', error);
			}
		}

		return pitch;
	}

	async createPitchFromMessage(input: {
		slackUserId: string;
		channelId: string;
		messageTs: string;
		text?: string;
		files?: SlackFileAttachment[];
	}): Promise<Pitch> {
		const existing = await this.pitches.findByThreadTs(input.messageTs);
		if (existing) {
			return existing;
		}

		const profile = await this.fetchUserProfile(input.slackUserId);
		const originalText = formatTextWithAttachments(input.text, input.files).slice(0, 4000);
		const reviewChannelId = this.config.reviewChannelId || null;

		let pitch = await this.pitches.create({
			slackUserId: input.slackUserId,
			slackDisplayName: profile.displayName,
			slackAvatarUrl: profile.avatarUrl,
			channelId: input.channelId,
			threadTs: input.messageTs,
			reviewChannelId,
			originalText
		});

		try {
			const publicResult = await this.slack.chat.postMessage({
				channel: pitch.channelId,
				thread_ts: pitch.threadTs,
				blocks: buildPitchThreadReplyBlocks(pitch, { showActions: !this.hasReviewChannel }),
				text: PITCH_MESSAGES.pitchReceivedFallbackText
			});
			if (publicResult.ok && publicResult.ts) {
				pitch = await this.pitches.setPublicResponseTs(pitch.id, publicResult.ts);
			}
		} catch (error) {
			console.error('Failed to post public pitch response:', error);
		}

		await this.safeAddReaction(pitch.channelId, pitch.threadTs, 'thinking_face');

		if (reviewChannelId) {
			try {
				const reviewResult = await this.slack.chat.postMessage({
					channel: reviewChannelId,
					blocks: buildPitchReviewCardBlocks(pitch, this.config.workspaceUrl),
					text: `New Tier 4 pitch from ${escapeMrkdwn(pitch.slackDisplayName)}`
				});
				if (reviewResult.ok && reviewResult.ts) {
					pitch = await this.pitches.setReviewMessage(pitch.id, reviewChannelId, reviewResult.ts);
				}
			} catch (error) {
				console.error('Failed to post pitch review card:', error);
			}
		}

		return pitch;
	}

	async approvePitch(input: {
		pitchId: number;
		actorSlackId?: string | null;
		actorName?: string | null;
	}): Promise<PitchMutationResult> {
		const existing = await this.pitches.findById(input.pitchId);
		if (!existing) {
			return { ok: false, reason: 'not_found' };
		}
		if (existing.status === 'approved') {
			return { ok: true, pitch: existing, changed: false };
		}

		const decidedByName = await this.resolveActorName(input.actorSlackId, input.actorName);
		const updated = await this.pitches.decide(existing.id, {
			status: 'approved',
			decidedBySlackId: input.actorSlackId ?? null,
			decidedByName,
			rejectionReason: null
		});
		if (!updated) return { ok: false, reason: 'not_found' };

		await Promise.all([
			this.postThreadMessage(updated, PITCH_MESSAGES.pitchApproved(input.actorSlackId)),
			this.syncReaction(updated.channelId, updated.threadTs, 'white_check_mark'),
			this.updatePublicResponse(updated),
			this.updateReviewCard(updated)
		]);

		return { ok: true, pitch: updated, changed: true };
	}

	async rejectPitch(input: {
		pitchId: number;
		actorSlackId?: string | null;
		actorName?: string | null;
		reason: string;
	}): Promise<PitchMutationResult> {
		const trimmedReason = input.reason.trim();
		if (!trimmedReason) {
			return { ok: false, reason: 'reason_required' };
		}

		const existing = await this.pitches.findById(input.pitchId);
		if (!existing) {
			return { ok: false, reason: 'not_found' };
		}
		if (existing.status === 'rejected' && existing.rejectionReason === trimmedReason) {
			return { ok: true, pitch: existing, changed: false };
		}

		const decidedByName = await this.resolveActorName(input.actorSlackId, input.actorName);
		const updated = await this.pitches.decide(existing.id, {
			status: 'rejected',
			decidedBySlackId: input.actorSlackId ?? null,
			decidedByName,
			rejectionReason: trimmedReason.slice(0, 2000)
		});
		if (!updated) return { ok: false, reason: 'not_found' };

		await Promise.all([
			this.postThreadMessage(
				updated,
				PITCH_MESSAGES.pitchRejected(input.actorSlackId, updated.rejectionReason ?? trimmedReason)
			),
			this.syncReaction(updated.channelId, updated.threadTs, 'x'),
			this.updatePublicResponse(updated),
			this.updateReviewCard(updated)
		]);

		return { ok: true, pitch: updated, changed: true };
	}

	async reopenPitch(input: {
		pitchId: number;
		actorSlackId?: string | null;
	}): Promise<PitchMutationResult> {
		const existing = await this.pitches.findById(input.pitchId);
		if (!existing) {
			return { ok: false, reason: 'not_found' };
		}
		if (existing.status === 'pending') {
			return { ok: true, pitch: existing, changed: false };
		}

		const updated = await this.pitches.reopen(existing.id);
		if (!updated) return { ok: false, reason: 'not_found' };

		await Promise.all([
			this.postThreadMessage(updated, PITCH_MESSAGES.pitchReopened(input.actorSlackId)),
			this.syncReaction(updated.channelId, updated.threadTs, 'thinking_face'),
			this.updatePublicResponse(updated),
			this.updateReviewCard(updated)
		]);

		return { ok: true, pitch: updated, changed: true };
	}

	async openRejectModal(input: {
		pitchId: number;
		triggerId: string;
		originChannelId: string;
	}): Promise<boolean> {
		const pitch = await this.pitches.findById(input.pitchId);
		if (!pitch || !this.slack.views?.open) return false;
		try {
			const res = await this.slack.views.open({
				trigger_id: input.triggerId,
				view: buildRejectPitchModal(pitch, input.originChannelId)
			});
			return res.ok !== false;
		} catch (error) {
			console.error('Failed to open reject pitch modal:', error);
			return false;
		}
	}

	async replyToPitch(input: {
		pitchId: number;
		actorName: string;
		actorSlackId?: string | null;
		text: string;
	}): Promise<{ ok: true } | { ok: false; reason: 'not_found' | 'slack_failed' | 'internal_note' }> {
		const pitch = await this.pitches.findById(input.pitchId);
		if (!pitch) {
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
				channel: pitch.channelId,
				thread_ts: pitch.threadTs,
				text: input.text,
				username: displayName,
				...(avatarUrl ? { icon_url: avatarUrl } : {})
			});
			if (res.ok === false) return { ok: false, reason: 'slack_failed' };
			return { ok: true };
		} catch (error) {
			console.error('Failed to post web reply to pitch thread:', error);
			return { ok: false, reason: 'slack_failed' };
		}
	}

	async fetchThreadMessages(pitch: Pitch): Promise<ThreadMessage[]> {
		try {
			const result = await this.slack.conversations.replies({
				channel: pitch.channelId,
				ts: pitch.threadTs,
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
			const profileMap = new Map<string, SlackUserProfile>(profileEntries);
			const messages: ThreadMessage[] = [];

			for (const msg of result.messages) {
				const userId = msg.user ?? null;
				const author = resolveSlackReplyAuthor(msg, profileMap);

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
			console.error('Failed to fetch pitch thread messages from Slack:', error);
			return [];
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
			console.error('Failed to send pitch ephemeral notice:', error);
		}
	}

	private async resolveActorName(
		actorSlackId?: string | null,
		actorName?: string | null
	): Promise<string> {
		const provided = actorName?.trim();
		if (provided) return provided;
		if (actorSlackId) {
			const profile = await this.fetchUserProfile(actorSlackId);
			return profile.displayName;
		}
		return 'Pitch Team';
	}

	private async postThreadMessage(pitch: Pitch, text: string): Promise<void> {
		try {
			await this.slack.chat.postMessage({
				channel: pitch.channelId,
				thread_ts: pitch.threadTs,
				text
			});
		} catch (error) {
			console.error('Failed to post in the pitch thread:', error);
		}
	}

	private async updatePublicResponse(pitch: Pitch): Promise<void> {
		const showActions = !pitch.reviewMessageTs;
		const updates: Promise<unknown>[] = [];

		// Keep the top-level structured pitch card's status in sync (buttons stay in the thread reply).
		if (hasStructuredPitchFields(pitch) && pitch.threadTs && pitch.publicResponseTs !== pitch.threadTs) {
			updates.push(
				this.slack.chat
					.update({
						channel: pitch.channelId,
						ts: pitch.threadTs,
						blocks: buildPitchPublicBlocks(pitch, { showActions: false }),
						text: pitch.projectName
							? `Tier 4 pitch: ${escapeMrkdwn(pitch.projectName)}`
							: PITCH_MESSAGES.pitchReceivedFallbackText
					})
					.catch((error) => {
						console.error('Failed to update public pitch card:', error);
					})
			);
		}

		if (pitch.publicResponseTs) {
			updates.push(
				this.slack.chat
					.update({
						channel: pitch.channelId,
						ts: pitch.publicResponseTs,
						blocks: buildPitchThreadReplyBlocks(pitch, { showActions }),
						text: PITCH_MESSAGES.pitchReceivedFallbackText
					})
					.catch((error) => {
						console.error('Failed to update public pitch thread reply:', error);
					})
			);
		}

		await Promise.all(updates);
	}

	private async updateReviewCard(pitch: Pitch): Promise<void> {
		if (!pitch.reviewChannelId || !pitch.reviewMessageTs) return;
		try {
			await this.slack.chat.update({
				channel: pitch.reviewChannelId,
				ts: pitch.reviewMessageTs,
				blocks: buildPitchReviewCardBlocks(pitch, this.config.workspaceUrl),
				text: `Tier 4 pitch from ${escapeMrkdwn(pitch.slackDisplayName)}`
			});
		} catch (error) {
			console.error('Failed to update pitch review card:', error);
		}
	}

	private async syncReaction(
		channel: string,
		timestamp: string,
		active: 'thinking_face' | 'white_check_mark' | 'x'
	): Promise<void> {
		const all = ['thinking_face', 'white_check_mark', 'x'] as const;
		await Promise.all([
			...all
				.filter((name) => name !== active)
				.map((name) => this.safeRemoveReaction(channel, timestamp, name)),
			this.safeAddReaction(channel, timestamp, active)
		]);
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
