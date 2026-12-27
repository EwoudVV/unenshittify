import type { Pitch } from '@prisma/client';
import type { ModalView } from '@slack/types';
import { parsePitchPlan } from '../../pitchPlan.ts';
import type { RoleStore } from '../roles.ts';
import { buildSlackThreadUrl, formatTextWithAttachments, isTeamOnlyNote, startsWithStaffSkipPrefix, type SlackFileAttachment } from '../tickets/blocks.ts';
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
	buildWithdrawnPitchBlocks,
	formatStructuredPitchText,
	formText,
	hasStructuredPitchFields,
	MAX_MODAL_METADATA,
	type PitchSubmitModalMetadata,
	type StructuredPitchFields
} from './blocks.ts';
import { escapeMrkdwn, PITCH_MESSAGES, type PitchReviewProblem } from './messages.ts';
import type { PitchProjectCreationResult, PitchStore } from './store.ts';
import { pitchVersion } from './version.ts';

export interface PitchSlackClient extends SlackApiClient {
	views?: {
		open(args: { trigger_id: string; view: ModalView }): Promise<{ ok?: boolean }>;
		update?(args: { view_id: string; view: ModalView }): Promise<{ ok?: boolean }>;
	};
	conversations: SlackApiClient['conversations'] & {
		/** newest first */
		history?(args: { channel: string; limit?: number }): Promise<{
			ok?: boolean;
			messages?: Array<{ ts?: string; bot_id?: string; blocks?: unknown }>;
		}>;
	};
}

export interface PitchServiceConfig {
	/** Optional private channel where review buttons live instead of in #unenshittify-pitches. */
	reviewChannelId?: string;
	workspaceUrl: string;
	/** Public URL of the /pitch web submission form, linked from the Slack launcher. */
	pitchPageUrl?: string | null;
	/** Optional hook to auto-create a Tier 4 Project row when a pitch is approved. */
	onApproved?: (pitch: Pitch) => Promise<PitchProjectCreationResult>;
}

export type PitchMutationResult =
	| { ok: true; pitch: Pitch; changed: boolean }
	| { ok: false; reason: PitchReviewProblem };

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

	/** one move at a time, so two pitches at once dont leave two launchers */
	private launcherQueue: Promise<unknown> = Promise.resolve();

	/**
	 * keeps wipeys own message with the submit buttons in #unenshittify-pitches. at startup it only
	 * gets posted when its missing. with move it goes to the bottom, which happens after every new
	 * pitch and never after other messages: /se anchor also reposts itself at the bottom, and the two
	 * would keep chasing each other. never throws
	 */
	ensureLauncherMessage(
		channelId: string,
		options: { move?: boolean } = {}
	): Promise<'exists' | 'posted' | 'skipped'> {
		const run = this.launcherQueue.then(() => this.placeLauncher(channelId, options.move ?? false));
		this.launcherQueue = run;
		return run;
	}

	private async placeLauncher(
		channelId: string,
		move: boolean
	): Promise<'exists' | 'posted' | 'skipped'> {
		if (!channelId || !this.slack.conversations.history) return 'skipped';
		try {
			const history = await this.slack.conversations.history({ channel: channelId, limit: 200 });
			// without knowing whats there, posting could leave a second one
			if (!history.ok || !history.messages) return 'skipped';
			const old = history.messages.filter((m) => m.bot_id && blocksContainPitchLauncher(m.blocks));
			const [newest, ...extra] = old;
			const stays = Boolean(newest) && (!move || newest === history.messages[0]);
			if (!stays) {
				const posted = await this.slack.chat.postMessage({
					channel: channelId,
					blocks: buildPitchLauncherBlocks(this.config.pitchPageUrl),
					text: PITCH_MESSAGES.launcherFallbackText
				});
				if (!posted.ok || !posted.ts) return 'skipped';
			}
			// the old ones go after the new one is up, so there is always one to press
			for (const message of stays ? extra : old) {
				if (!message.ts) continue;
				await this.slack.chat
					.delete({ channel: channelId, ts: message.ts })
					.catch((error) => console.warn('Could not remove an old pitch launcher:', error));
			}
			return stays ? 'exists' : 'posted';
		} catch (error) {
			console.error('Failed to place the pitch launcher:', error);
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

	async openEditModal(input: { pitchId: number; triggerId: string }): Promise<boolean> {
		const pitch = await this.pitches.findById(input.pitchId);
		if (!pitch || !this.slack.views?.open) return false;
		const plan = parsePitchPlan(pitch.estimateAndPlan);
		try {
			const view = buildSubmitPitchModal(
				pitch.channelId,
				{
					channelId: pitch.channelId,
					editPitchId: pitch.id,
					kind: pitch.kind ?? undefined,
					bom: plan.bom,
					bomSeq: 0,
					...(pitch.projectId && pitch.projectName ? { lockedName: pitch.projectName } : {})
				},
				{
					projectName: pitch.projectName ?? '',
					replacesWhat: pitch.replacesWhat ?? '',
					scopeSummary: pitch.scopeSummary ?? '',
					hours: plan.hours,
					demo: plan.demo,
					extraLinks: pitch.extraLinks ?? ''
				}
			);
			// a long bom from the website doesnt fit in a slack modal
			if ((view.private_metadata?.length ?? 0) > MAX_MODAL_METADATA) return false;
			const res = await this.slack.views.open({ trigger_id: input.triggerId, view });
			return res.ok !== false;
		} catch (error) {
			console.error('Failed to open edit pitch modal:', error);
			return false;
		}
	}

	async editStructuredPitch(input: {
		pitchId: number;
		actorSlackId: string;
		fields: StructuredPitchFields;
	}): Promise<
		| { ok: true; pitch: Pitch; resubmitted: boolean }
		| { ok: false; reason: 'not_found' | 'forbidden' | 'approved' | 'changed' }
	> {
		const existing = await this.pitches.findById(input.pitchId);
		if (!existing) return { ok: false, reason: 'not_found' };
		if (existing.slackUserId !== input.actorSlackId) return { ok: false, reason: 'forbidden' };
		if (existing.status === 'approved') return { ok: false, reason: 'approved' };

		const resubmitted = existing.status === 'rejected';
		// a pitch for a project that already exists cant turn into a pitch for something else
		const fields: StructuredPitchFields = {
			...input.fields,
			...(existing.projectId && existing.projectName ? { projectName: existing.projectName } : {}),
			...(existing.projectId && existing.kind ? { kind: existing.kind } : {})
		};
		const updated = await this.pitches.updateContent(
			existing.id,
			{
				projectName: fields.projectName,
				kind: fields.kind,
				replacesWhat: fields.replacesWhat,
				scopeSummary: fields.scopeSummary,
				estimateAndPlan: fields.estimateAndPlan,
				extraLinks: fields.extraLinks,
				originalText: formatStructuredPitchText(fields),
				resubmit: resubmitted
			},
			existing
		);
		if (!updated) return { ok: false, reason: 'changed' };

		const latestPitch = await this.repostReviewCard(updated);

		await Promise.all([
			this.updatePublicResponse(latestPitch),
			...(resubmitted
				? [this.syncReaction(latestPitch.channelId, latestPitch.threadTs, 'thinking_face')]
				: []),
			this.postThreadMessage(
				latestPitch,
				PITCH_MESSAGES.pitchUpdated(input.actorSlackId, resubmitted)
			)
		]);

		return { ok: true, pitch: latestPitch, resubmitted };
	}

	/** the maker can delete their own pitch, and anyone in the staff channel can delete any */
	async canDeletePitch(pitch: Pitch, slackUserId: string): Promise<boolean> {
		return pitch.slackUserId === slackUserId || this.roles.hasSupportAccess(slackUserId);
	}

	async deletePitch(input: {
		pitchId: number;
		actorSlackId: string;
	}): Promise<
		| { ok: true; deletedMessages: boolean }
		| { ok: false; reason: 'not_found' | 'forbidden' | 'not_pending' | 'changed' }
	> {
		const existing = await this.pitches.findById(input.pitchId);
		if (!existing) return { ok: false, reason: 'not_found' };
		if (!(await this.canDeletePitch(existing, input.actorSlackId))) {
			return { ok: false, reason: 'forbidden' };
		}
		if (existing.status !== 'pending') return { ok: false, reason: 'not_pending' };
		const byTeam = existing.slackUserId !== input.actorSlackId;
		const goneNote = byTeam
			? PITCH_MESSAGES.pitchDeletedByTeam(input.actorSlackId)
			: PITCH_MESSAGES.pitchWithdrawn(existing.slackUserId);

		// Same thread-safety rule as tickets: only delete the card if nobody else replied in the thread.
		const { hasHumanReplies, ownNotes } = await this.readThreadReplies(existing);
		// the row goes first: if someone approved it just now, slack is left alone
		if (!(await this.pitches.deleteById(existing.id, existing, byTeam ? input.actorSlackId : null))) {
			return { ok: false, reason: 'changed' };
		}
		if (!hasHumanReplies) {
			await Promise.all([
				...ownNotes.map((ts) =>
					this.slack.chat.delete({ channel: existing.channelId, ts }).catch(() => {})
				),
				existing.publicResponseTs
					? this.slack.chat
							.delete({ channel: existing.channelId, ts: existing.publicResponseTs })
							.catch(() => {})
					: Promise.resolve()
			]);
			// the card goes last: slack leaves "this message was deleted" behind if it still has replies
			await this.slack.chat
				.delete({ channel: existing.channelId, ts: existing.threadTs })
				.catch(() => {});
		} else {
			await Promise.all([
				this.slack.chat
					.update({
						channel: existing.channelId,
						ts: existing.threadTs,
						blocks: buildWithdrawnPitchBlocks(existing, goneNote),
						text: goneNote
					})
					.catch(() => {}),
				existing.publicResponseTs
					? this.slack.chat
							.update({
								channel: existing.channelId,
								ts: existing.publicResponseTs,
								blocks: [
									{
										type: 'context',
										elements: [
											{
												type: 'mrkdwn',
												text: goneNote
											}
										]
									}
								],
								text: goneNote
							})
							.catch(() => {})
					: Promise.resolve(),
				this.safeRemoveReaction(existing.channelId, existing.threadTs, 'thinking_face')
			]);
		}

		if (existing.reviewChannelId && existing.reviewMessageTs) {
			await this.slack.chat
				.delete({ channel: existing.reviewChannelId, ts: existing.reviewMessageTs })
				.catch(() => {});
		}

		return { ok: true, deletedMessages: !hasHumanReplies };
	}

	/** did a person reply, and which replies are only wipeys own notes (like "updated this pitch") */
	private async readThreadReplies(
		pitch: Pitch
	): Promise<{ hasHumanReplies: boolean; ownNotes: string[] }> {
		try {
			const res = await this.slack.conversations.replies({
				channel: pitch.channelId,
				ts: pitch.threadTs,
				limit: 100
			});
			if (!res.ok || !res.messages) return { hasHumanReplies: true, ownNotes: [] };
			const cards = new Set([pitch.threadTs, pitch.publicResponseTs]);
			const replies = res.messages.filter((m) => m.ts && !cards.has(m.ts));
			// a reviewer replying from the website is posted by wipey too, but under their name
			const notes = replies.filter(
				(m) => m.bot_id && resolveSlackReplyAuthor(m, new Map()).isBot
			);
			return {
				hasHumanReplies: notes.length < replies.length,
				ownNotes: notes.map((m) => m.ts as string)
			};
		} catch {
			return { hasHumanReplies: true, ownNotes: [] };
		}
	}

	private getReviewThreadUrl(pitch: Pitch): string | null {
		if (!pitch.reviewChannelId || !pitch.reviewMessageTs) return null;
		return buildSlackThreadUrl(
			this.config.workspaceUrl,
			pitch.reviewChannelId,
			pitch.reviewMessageTs
		);
	}

	/**
	 * Creates a structured pitch from the Slack modal or /pitch website form: posts the clean
	 * top-level pitch card in `#unenshittify-pitches`, optionally posts the review card in the
	 * private review channel FIRST so the confirmation reply can link straight to it, then posts
	 * the `:wavey:` thread reply with maker Edit/Delete buttons.
	 */
	async createStructuredPitch(input: {
		slackUserId: string;
		channelId: string;
		fields: StructuredPitchFields;
		/** Set when pitching to upgrade an existing project to Tier 4 (no new project created on approval). */
		projectId?: number | null;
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
			projectId: input.projectId ?? null,
			createdAt: new Date(),
			updatedAt: new Date()
		};

		let cardTs: string | undefined;
		try {
			const posted = await this.slack.chat.postMessage({
				channel: input.channelId,
				blocks: buildPitchPublicBlocks(draftPitch, { showActions: false }),
				text: `New Tier 4 pitch: ${formText(input.fields.projectName, 200)} by ${formText(profile.displayName, 200)}`
			});
			if (posted.ok && posted.ts) {
				cardTs = posted.ts;
			}
		} catch (error) {
			console.error('Failed to post structured pitch card:', error);
		}

		if (!cardTs) return null;

		let pitch: Pitch;
		try {
			pitch = await this.pitches.create({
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
				projectId: input.projectId ?? null,
				originalText
			});
		} catch (error) {
			// nobody could approve a card without a pitch behind it, so it goes away again
			console.error('Failed to save a pitch, taking its card down:', error);
			await this.slack.chat.delete({ channel: input.channelId, ts: cardTs }).catch(() => {});
			return null;
		}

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

		const reviewUrl = this.getReviewThreadUrl(pitch);
		try {
			const replyResult = await this.slack.chat.postMessage({
				channel: pitch.channelId,
				thread_ts: pitch.threadTs,
				blocks: buildPitchThreadReplyBlocks(pitch, {
					showOwnerActions: true,
					reviewUrl
				}),
				text: PITCH_MESSAGES.pitchReceivedFallbackText
			});
			if (replyResult.ok && replyResult.ts) {
				pitch = await this.pitches.setPublicResponseTs(pitch.id, replyResult.ts);
			}
		} catch (error) {
			console.error('Failed to post pitch thread reply:', error);
		}

		await this.safeAddReaction(pitch.channelId, pitch.threadTs, 'thinking_face');
		// not awaited: the maker doesnt have to wait for it
		void this.ensureLauncherMessage(pitch.channelId, { move: true });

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
				blocks: buildPitchThreadReplyBlocks(pitch, { showOwnerActions: true }),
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
		/** pitchVersion of what the reviewer had on screen */
		seenVersion?: string;
	}): Promise<PitchMutationResult> {
		const existing = await this.pitches.findById(input.pitchId);
		if (!existing) {
			return { ok: false, reason: 'not_found' };
		}
		if (input.actorSlackId && existing.slackUserId === input.actorSlackId) {
			return { ok: false, reason: 'self_review' };
		}
		if (existing.status === 'approved') {
			return { ok: true, pitch: existing, changed: false };
		}
		if (input.seenVersion && input.seenVersion !== pitchVersion(existing)) {
			return { ok: false, reason: 'changed' };
		}

		const decidedByName = await this.resolveActorName(input.actorSlackId, input.actorName);
		let updated = await this.pitches.decide(
			existing.id,
			{
				status: 'approved',
				decidedBySlackId: input.actorSlackId ?? null,
				decidedByName,
				rejectionReason: null
			},
			existing
		);
		if (!updated) return { ok: false, reason: 'changed' };

		let approvalOptions: {
			projectName?: string | null;
			projectUrl?: string | null;
			upgraded?: boolean;
			needsSignIn?: boolean;
		} = {};
		if (this.config.onApproved) {
			try {
				const created = await this.config.onApproved(updated);
				if (created.created) {
					updated = { ...updated, projectId: created.projectId };
					approvalOptions = {
						projectName: created.name,
						projectUrl: this.buildProjectUrl(created.projectId)
					};
				} else if ('upgraded' in created) {
					updated = { ...updated, projectId: created.projectId };
					approvalOptions = {
						projectName: created.name,
						projectUrl: this.buildProjectUrl(created.projectId),
						upgraded: true
					};
				} else if (created.reason === 'already_exists') {
					updated = { ...updated, projectId: created.projectId };
					approvalOptions = {
						projectUrl: this.buildProjectUrl(created.projectId)
					};
				} else if (created.reason === 'no_user') {
					approvalOptions = { needsSignIn: true };
				} else if (created.reason === 'project_deleted') {
					await this.pitches.reopen(updated.id, updated, input.actorSlackId ?? null);
					return { ok: false, reason: 'project_deleted' };
				} else {
					return { ok: false, reason: 'changed' };
				}
			} catch (error) {
				console.error('Failed to auto-create Tier 4 project from approved pitch:', error);
				// nothing was said in slack yet, so the pitch can go back to waiting for another try
				await this.pitches.reopen(updated.id, updated, input.actorSlackId ?? null);
				return { ok: false, reason: 'project_failed' };
			}
		}

		await Promise.all([
			this.postThreadMessage(
				updated,
				PITCH_MESSAGES.pitchApproved(input.actorSlackId, approvalOptions)
			),
			this.syncReaction(updated.channelId, updated.threadTs, 'white_check_mark'),
			this.updatePublicResponse(updated),
			this.updateReviewCard(updated)
		]);

		return { ok: true, pitch: updated, changed: true };
	}

	private buildProjectUrl(projectId: number): string | null {
		const base = this.config.pitchPageUrl;
		if (!base) return null;
		try {
			return new URL(`/projects/${projectId}`, base).toString();
		} catch {
			return null;
		}
	}

	async rejectPitch(input: {
		pitchId: number;
		actorSlackId?: string | null;
		actorName?: string | null;
		reason: string;
		seenVersion?: string;
	}): Promise<PitchMutationResult> {
		const trimmedReason = input.reason.trim();
		if (!trimmedReason) {
			return { ok: false, reason: 'reason_required' };
		}

		const existing = await this.pitches.findById(input.pitchId);
		if (!existing) {
			return { ok: false, reason: 'not_found' };
		}
		if (input.actorSlackId && existing.slackUserId === input.actorSlackId) {
			return { ok: false, reason: 'self_review' };
		}
		if (existing.status === 'rejected' && existing.rejectionReason === trimmedReason) {
			return { ok: true, pitch: existing, changed: false };
		}
		if (input.seenVersion && input.seenVersion !== pitchVersion(existing)) {
			return { ok: false, reason: 'changed' };
		}

		const decidedByName = await this.resolveActorName(input.actorSlackId, input.actorName);
		const updated = await this.pitches.decide(
			existing.id,
			{
				status: 'rejected',
				decidedBySlackId: input.actorSlackId ?? null,
				decidedByName,
				rejectionReason: trimmedReason.slice(0, 2000)
			},
			existing
		);
		if (!updated) return { ok: false, reason: 'changed' };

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
		seenVersion?: string;
	}): Promise<PitchMutationResult> {
		const existing = await this.pitches.findById(input.pitchId);
		if (!existing) {
			return { ok: false, reason: 'not_found' };
		}
		if (input.actorSlackId && existing.slackUserId === input.actorSlackId) {
			return { ok: false, reason: 'self_review' };
		}
		if (existing.status === 'pending') {
			return { ok: true, pitch: existing, changed: false };
		}

		if (input.seenVersion && input.seenVersion !== pitchVersion(existing)) {
			return { ok: false, reason: 'changed' };
		}

		const updated = await this.pitches.reopen(existing.id, existing, input.actorSlackId ?? null);
		if (!updated) return { ok: false, reason: 'changed' };

		await Promise.all([
			this.postThreadMessage(updated, PITCH_MESSAGES.pitchReopened(input.actorSlackId)),
			this.syncReaction(updated.channelId, updated.threadTs, 'thinking_face'),
			this.updatePublicResponse(updated),
			this.updateReviewCard(updated)
		]);

		return { ok: true, pitch: updated, changed: true };
	}

	/** redraws the cards from whats saved, for when someone pressed a button on an old one */
	async refreshCards(pitchId: number): Promise<void> {
		const pitch = await this.pitches.findById(pitchId);
		if (!pitch) return;
		await Promise.all([this.updatePublicResponse(pitch), this.updateReviewCard(pitch)]);
	}

	/** where a maker edits this pitch on the website */
	editUrl(pitchId: number): string | null {
		return this.config.pitchPageUrl ? `${this.config.pitchPageUrl}?edit=${pitchId}` : null;
	}

	async openRejectModal(input: {
		pitchId: number;
		triggerId: string;
		originChannelId: string;
		seenVersion?: string;
	}): Promise<boolean> {
		const pitch = await this.pitches.findById(input.pitchId);
		if (!pitch || !this.slack.views?.open) return false;
		try {
			const res = await this.slack.views.open({
				trigger_id: input.triggerId,
				view: buildRejectPitchModal(pitch, input.originChannelId, input.seenVersion)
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

	/**
	 * tells one person something they really have to see: in the channel, only for them, or as a
	 * message from wipey when that doesnt work (theyre not in the channel, say)
	 */
	async notifyPerson(input: { channelId: string; userId: string; text: string }): Promise<void> {
		try {
			const res = await this.slack.chat.postEphemeral({
				channel: input.channelId,
				user: input.userId,
				text: input.text
			});
			if (res?.ok !== false) return;
		} catch {
			// not in the channel, most likely
		}
		try {
			await this.slack.chat.postMessage({ channel: input.userId, text: input.text });
		} catch (error) {
			console.error('Failed to tell someone their pitch was not saved:', error);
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
						blocks: buildPitchThreadReplyBlocks(pitch, {
							showOwnerActions: true,
							reviewUrl: this.getReviewThreadUrl(pitch)
						}),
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

	/** Reposts the private review card so edited pitches bubble to the bottom (latest) of the review channel. */
	private async repostReviewCard(pitch: Pitch): Promise<Pitch> {
		const channelId = pitch.reviewChannelId || this.config.reviewChannelId;
		if (!channelId) return pitch;
		const oldTs = pitch.reviewMessageTs;
		try {
			const posted = await this.slack.chat.postMessage({
				channel: channelId,
				blocks: buildPitchReviewCardBlocks(pitch, this.config.workspaceUrl),
				text: pitch.projectName
					? `Updated Tier 4 pitch: ${escapeMrkdwn(pitch.projectName)} by ${escapeMrkdwn(pitch.slackDisplayName)}`
					: `Updated Tier 4 pitch from ${escapeMrkdwn(pitch.slackDisplayName)}`
			});
			if (!posted.ok || !posted.ts) {
				await this.updateReviewCard(pitch);
				return pitch;
			}
			const updated = await this.pitches.setReviewMessage(pitch.id, channelId, posted.ts);
			if (oldTs && oldTs !== posted.ts) {
				await this.slack.chat.delete({ channel: channelId, ts: oldTs }).catch(() => {});
			}
			return updated;
		} catch (error) {
			console.error('Failed to repost pitch review card:', error);
			await this.updateReviewCard(pitch);
			return pitch;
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
