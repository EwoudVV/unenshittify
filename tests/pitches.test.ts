import type { Pitch, PitchStatus, Role, TeamMember } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
	blocksContainPitchLauncher,
	PITCH_ACTION_IDS,
	PITCH_REJECT_REASON_ACTION_ID,
	PITCH_REJECT_REASON_BLOCK_ID,
	PITCH_SUBMIT_FIELDS,
	buildBomSlackTableBlock,
	buildPitchLauncherBlocks,
	buildPitchPublicBlocks,
	buildPitchThreadReplyBlocks,
	buildSubmitPitchModal,
	derivePitchPageUrl,
	MAX_BOM_ROWS,
	pitchActionValue,
	type StructuredPitchFields
} from '../src/lib/server/pitches/blocks.ts';
import { PITCH_MESSAGES } from '../src/lib/server/pitches/messages.ts';
import { PitchService, type PitchSlackClient } from '../src/lib/server/pitches/service.ts';
import type {
	CreatePitchInput,
	PitchDecisionInput,
	PitchExpected,
	PitchStore
} from '../src/lib/server/pitches/store.ts';
import {
	memberHasPitchReviewAccess,
	memberHasSupportAccess,
	normalizeRoles,
	type RoleStore
} from '../src/lib/server/roles.ts';
import { StaffChannel, StaffRoleStore } from '../src/lib/server/staff.ts';
import {
	applyBomAddAction,
	handlePitchButtonAction,
	handleSlackMessageEvent,
	parsePitchRejectModalInput,
	parsePitchSubmitModalInput,
	savePitchFromModal
} from '../src/lib/server/tickets/runtime.ts';

class InMemoryPitchStore implements PitchStore {
	private rows: Pitch[] = [];
	private seq = 1;

	// hands out copies, like a real database: a row read earlier doesnt change by itself
	async findById(id: number): Promise<Pitch | null> {
		const row = this.row(id);
		return row ? { ...row } : null;
	}

	private row(id: number): Pitch | undefined {
		return this.rows.find((r) => r.id === id);
	}

	private expect(id: number, expected: PitchExpected): Pitch | null {
		const row = this.row(id);
		if (!row || row.status !== expected.status) return null;
		return row.updatedAt.getTime() === expected.updatedAt.getTime() ? row : null;
	}

	private lastStamp = 0;
	private stamp(): Date {
		this.lastStamp = Math.max(Date.now(), this.lastStamp + 1);
		return new Date(this.lastStamp);
	}

	async findByThreadTs(threadTs: string): Promise<Pitch | null> {
		return this.rows.find((r) => r.threadTs === threadTs) ?? null;
	}

	async create(input: CreatePitchInput): Promise<Pitch> {
		const now = new Date();
		const row: Pitch = {
			id: this.seq++,
			slackUserId: input.slackUserId,
			slackDisplayName: input.slackDisplayName,
			slackAvatarUrl: input.slackAvatarUrl,
			channelId: input.channelId,
			threadTs: input.threadTs,
			publicResponseTs: input.publicResponseTs ?? null,
			reviewChannelId: input.reviewChannelId,
			reviewMessageTs: null,
			projectName: input.projectName ?? null,
			kind: input.kind ?? null,
			replacesWhat: input.replacesWhat ?? null,
			scopeSummary: input.scopeSummary ?? null,
			estimateAndPlan: input.estimateAndPlan ?? null,
			extraLinks: input.extraLinks ?? null,
			originalText: input.originalText,
			status: 'pending',
			rejectionReason: null,
			decidedBySlackId: null,
			decidedByName: null,
			decidedAt: null,
			projectId: input.projectId ?? null,
			createdAt: now,
			updatedAt: now
		};
		this.rows.push(row);
		return { ...row };
	}

	async setPublicResponseTs(id: number, publicResponseTs: string | null): Promise<Pitch> {
		const row = this.row(id)!;
		row.publicResponseTs = publicResponseTs;
		row.updatedAt = this.stamp();
		return { ...row };
	}

	async setReviewMessage(
		id: number,
		reviewChannelId: string | null,
		reviewMessageTs: string | null
	): Promise<Pitch> {
		const row = this.row(id)!;
		row.reviewChannelId = reviewChannelId;
		row.reviewMessageTs = reviewMessageTs;
		row.updatedAt = this.stamp();
		return { ...row };
	}

	async decide(
		id: number,
		input: PitchDecisionInput,
		expected: PitchExpected
	): Promise<Pitch | null> {
		const row = this.expect(id, expected);
		if (!row) return null;
		row.status = input.status;
		row.decidedBySlackId = input.decidedBySlackId;
		row.decidedByName = input.decidedByName;
		row.rejectionReason = input.status === 'rejected' ? input.rejectionReason : null;
		row.decidedAt = new Date();
		row.updatedAt = this.stamp();
		return { ...row };
	}

	async reopen(id: number, expected: PitchExpected): Promise<Pitch | null> {
		const row = this.expect(id, expected);
		if (!row) return null;
		row.status = 'pending';
		row.decidedBySlackId = null;
		row.decidedByName = null;
		row.rejectionReason = null;
		row.decidedAt = null;
		row.updatedAt = this.stamp();
		return { ...row };
	}

	async updateContent(
		id: number,
		input: {
			projectName: string;
			kind: 'software' | 'hardware';
			replacesWhat: string;
			scopeSummary: string;
			estimateAndPlan: string;
			extraLinks: string | null;
			originalText: string;
			resubmit?: boolean;
		},
		expected: PitchExpected
	): Promise<Pitch | null> {
		const row = this.expect(id, expected);
		if (!row) return null;
		row.projectName = input.projectName;
		row.kind = input.kind;
		row.replacesWhat = input.replacesWhat;
		row.scopeSummary = input.scopeSummary;
		row.estimateAndPlan = input.estimateAndPlan;
		row.extraLinks = input.extraLinks;
		row.originalText = input.originalText;
		if (input.resubmit) {
			row.status = 'pending';
			row.decidedBySlackId = null;
			row.decidedByName = null;
			row.rejectionReason = null;
			row.decidedAt = null;
		}
		row.updatedAt = this.stamp();
		return { ...row };
	}

	teamDeletes: Array<{ id: number; by: string }> = [];

	async deleteById(id: number, expected: PitchExpected, teamSlackId?: string | null) {
		if (!this.expect(id, expected)) return false;
		if (teamSlackId) this.teamDeletes.push({ id, by: teamSlackId });
		const before = this.rows.length;
		this.rows = this.rows.filter((r) => r.id !== id);
		return this.rows.length < before;
	}

	async list(options?: { status?: PitchStatus; limit?: number; offset?: number }) {
		return this.rows
			.filter((r) => (options?.status ? r.status === options.status : true))
			.slice(options?.offset ?? 0, (options?.offset ?? 0) + (options?.limit ?? 50));
	}

	async counts() {
		const pending = this.rows.filter((r) => r.status === 'pending').length;
		const approved = this.rows.filter((r) => r.status === 'approved').length;
		const rejected = this.rows.filter((r) => r.status === 'rejected').length;
		return { all: pending + approved + rejected, pending, approved, rejected };
	}
}

class InMemoryRoleStore implements RoleStore {
	private members = new Map<string, TeamMember>();

	async getMember(slackUserId: string): Promise<TeamMember | null> {
		return this.members.get(slackUserId) ?? null;
	}

	async hasSupportAccess(slackUserId: string): Promise<boolean> {
		return memberHasSupportAccess(await this.getMember(slackUserId));
	}

	async hasPitchReviewAccess(slackUserId: string): Promise<boolean> {
		return memberHasPitchReviewAccess(await this.getMember(slackUserId));
	}

	async listMembers(roleFilter?: Role): Promise<TeamMember[]> {
		const all = [...this.members.values()];
		return roleFilter ? all.filter((m) => m.roles.includes(roleFilter)) : all;
	}

	async upsertMember(input: { slackUserId: string; roles: Role[] }): Promise<TeamMember> {
		const member: TeamMember = {
			slackUserId: input.slackUserId,
			roles: normalizeRoles(input.roles)
		};
		this.members.set(input.slackUserId, member);
		return member;
	}

	async removeMember(slackUserId: string): Promise<boolean> {
		return this.members.delete(slackUserId);
	}
}

function createMockSlack() {
	let seq = 100;
	const postMessageCalls: Array<Record<string, unknown>> = [];
	const updateCalls: Array<Record<string, unknown>> = [];
	const ephemeralCalls: Array<Record<string, unknown>> = [];
	const reactionsAdded: Array<Record<string, unknown>> = [];
	const reactionsRemoved: Array<Record<string, unknown>> = [];
	const deleteCalls: Array<Record<string, unknown>> = [];
	const modalCalls: Array<Record<string, unknown>> = [];
	/** top level messages, newest first like slack gives them */
	const channel: Array<{ ts: string; bot_id?: string; blocks?: unknown }> = [];

	const client: PitchSlackClient = {
		users: {
			info: vi.fn(async ({ user }: { user: string }) => ({
				user: {
					profile: {
						display_name:
							user === 'U_MAKER' ? 'MakerMia' : user === 'U_PITCH_REV' ? 'RevSam' : 'AdminAda',
						image_72: `https://example.com/${user}.png`
					}
				}
			}))
		},
		chat: {
			postMessage: vi.fn(async (args) => {
				postMessageCalls.push(args);
				seq += 1;
				const ts = `1700000000.000${seq}`;
				if (args.channel === 'C_PITCHES' && !args.thread_ts) {
					channel.unshift({ ts, bot_id: 'B_WIPEY', blocks: args.blocks });
				}
				return { ok: true, ts };
			}),
			update: vi.fn(async (args) => {
				updateCalls.push(args);
				return { ok: true };
			}),
			delete: vi.fn(async (args) => {
				deleteCalls.push(args);
				const at = channel.findIndex((m) => args.channel === 'C_PITCHES' && m.ts === args.ts);
				if (at >= 0) channel.splice(at, 1);
				return { ok: true };
			}),
			postEphemeral: vi.fn(async (args) => {
				ephemeralCalls.push(args);
				return { ok: true };
			})
		},
		reactions: {
			add: vi.fn(async (args) => {
				reactionsAdded.push(args);
				return { ok: true };
			}),
			remove: vi.fn(async (args) => {
				reactionsRemoved.push(args);
				return { ok: true };
			})
		},
		conversations: {
			replies: vi.fn(async () => ({ ok: true, messages: [] })),
			history: vi.fn(async () => ({ ok: true, messages: [...channel] }))
		},
		views: {
			open: vi.fn(async (args) => {
				modalCalls.push(args);
				return { ok: true };
			})
		}
	};

	return {
		client,
		postMessageCalls,
		updateCalls,
		deleteCalls,
		ephemeralCalls,
		reactionsAdded,
		reactionsRemoved,
		modalCalls,
		channel
	};
}

describe('Tier 4 pitches in #unenshittify-pitches', () => {
	it('creates a pitch with inline buttons when no private review channel is set and deduplicates repeats', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com'
		});

		const pitch = await service.createPitchFromMessage({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			messageTs: '1700000010.000100',
			text: 'My Tier 4 pitch for an open hardware synth'
		});

		const dup = await service.createPitchFromMessage({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			messageTs: '1700000010.000100',
			text: 'My Tier 4 pitch for an open hardware synth'
		});
		expect(dup.id).toBe(pitch.id);
		expect(slack.postMessageCalls).toHaveLength(1);
		expect(slack.reactionsAdded).toContainEqual({
			channel: 'C_PITCHES',
			timestamp: '1700000010.000100',
			name: 'thinking_face'
		});

		const actionBlocks = (
			slack.postMessageCalls[0].blocks as Array<{
				type: string;
				elements?: Array<{ action_id: string }>;
			}>
		).filter((b) => b.type === 'actions');
		expect(actionBlocks.map((b) => b.elements?.map((e) => e.action_id))).toEqual([
			[PITCH_ACTION_IDS.EDIT, PITCH_ACTION_IDS.DELETE]
		]);
	});

	it('posts buttons only to the optional private review channel when configured', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			reviewChannelId: 'C_PITCH_REVIEW',
			workspaceUrl: 'https://hackclub.slack.com'
		});

		const pitch = await service.createPitchFromMessage({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			messageTs: '1700000011.000100',
			text: 'Private review card test'
		});

		expect(pitch.reviewChannelId).toBe('C_PITCH_REVIEW');
		expect(pitch.reviewMessageTs).toBeTruthy();
		expect(slack.postMessageCalls).toHaveLength(2);

		const publicBlocks = slack.postMessageCalls[0].blocks as Array<{
			type: string;
			elements?: Array<{ action_id: string }>;
		}>;
		const publicActionIds = publicBlocks
			.filter((b) => b.type === 'actions')
			.flatMap((b) => b.elements?.map((e) => e.action_id) ?? []);
		expect(publicActionIds).toEqual([PITCH_ACTION_IDS.EDIT, PITCH_ACTION_IDS.DELETE]);

		const reviewBlocks = slack.postMessageCalls[1].blocks as Array<{
			type: string;
			elements?: Array<{ action_id: string }>;
		}>;
		const actions = reviewBlocks.find((b) => b.type === 'actions');
		expect(actions?.elements?.map((e) => e.action_id)).toEqual([
			PITCH_ACTION_IDS.APPROVE,
			PITCH_ACTION_IDS.REJECT
		]);
	});

	it('gates pitch review strictly to pitch_reviewer and admin (never general staff channel)', async () => {
		const store = new InMemoryPitchStore();
		const baseRoles = new InMemoryRoleStore();
		await baseRoles.upsertMember({ slackUserId: 'U_PITCH_REV', roles: ['pitch_reviewer'] });
		await baseRoles.upsertMember({ slackUserId: 'U_ADMIN', roles: ['admin'] });
		await baseRoles.upsertMember({ slackUserId: 'U_SUPPORT', roles: ['support', 'reviewer'] });

		const staffChannel = new StaffChannel('C_BTS', async () => ['U_BTS_ONLY']);
		const roles = new StaffRoleStore(baseRoles, staffChannel);
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com'
		});

		expect(await service.canReviewPitch('U_PITCH_REV')).toBe(true);
		expect(await service.canReviewPitch('U_ADMIN')).toBe(true);
		expect(await service.canReviewPitch('U_SUPPORT')).toBe(false);
		expect(await service.canReviewPitch('U_BTS_ONLY')).toBe(false);
		expect(await service.canReviewPitch('U_MAKER')).toBe(false);

		const pitch = await service.createPitchFromMessage({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			messageTs: '1700000012.000100',
			text: 'Role gate test'
		});

		// Unauthorized click sends ephemeral denial and makes no change
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.APPROVE,
				value: String(pitch.id),
				actorSlackId: 'U_SUPPORT',
				originChannelId: 'C_PITCHES'
			},
			{ pitches: store, service }
		);
		expect(slack.ephemeralCalls).toHaveLength(1);
		expect(slack.ephemeralCalls[0].text).toBe(PITCH_MESSAGES.unauthorizedPitchAction);
		expect((await store.findById(pitch.id))?.status).toBe('pending');
	});

	it('requires a non-empty reason to reject and supports flipping decisions cleanly', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		await roles.upsertMember({ slackUserId: 'U_PITCH_REV', roles: ['pitch_reviewer'] });
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com'
		});

		const pitch = await service.createPitchFromMessage({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			messageTs: '1700000013.000100',
			text: 'Decision flip test'
		});

		// Direct reject without reason fails
		const blank = await service.rejectPitch({
			pitchId: pitch.id,
			actorSlackId: 'U_PITCH_REV',
			reason: '   '
		});
		expect(blank).toEqual({ ok: false, reason: 'reason_required' });

		// Approve
		const approved = await service.approvePitch({
			pitchId: pitch.id,
			actorSlackId: 'U_PITCH_REV'
		});
		expect(approved.ok && approved.pitch.status).toBe('approved');
		expect(slack.reactionsAdded.at(-1)).toMatchObject({ name: 'white_check_mark' });
		expect(
			buildPitchThreadReplyBlocks(approved.ok ? approved.pitch : pitch).some(
				(b) => b.type === 'actions'
			)
		).toBe(false);

		// Click Reject opens modal instead of rejecting directly
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.REJECT,
				value: String(pitch.id),
				actorSlackId: 'U_PITCH_REV',
				triggerId: 'TRG_123',
				originChannelId: 'C_PITCHES'
			},
			{ pitches: store, service }
		);
		expect(slack.modalCalls).toHaveLength(1);
		expect(slack.modalCalls[0].trigger_id).toBe('TRG_123');

		// Modal validation rejects blank reason
		const emptyModal = await parsePitchRejectModalInput(
			{
				privateMetadata: JSON.stringify({ pitchId: pitch.id, originChannelId: 'C_PITCHES' }),
				actorSlackId: 'U_PITCH_REV',
				values: {
					[PITCH_REJECT_REASON_BLOCK_ID]: {
						[PITCH_REJECT_REASON_ACTION_ID]: { value: '   ' }
					}
				}
			},
			{ service }
		);
		expect(emptyModal).toEqual({
			ok: false,
			blockError: {
				[PITCH_REJECT_REASON_BLOCK_ID]: PITCH_MESSAGES.missingRejectionReason
			}
		});

		// Modal validation denies unauthorized user
		const unauthModal = await parsePitchRejectModalInput(
			{
				privateMetadata: JSON.stringify({ pitchId: pitch.id, originChannelId: 'C_PITCHES' }),
				actorSlackId: 'U_MAKER',
				values: {
					[PITCH_REJECT_REASON_BLOCK_ID]: {
						[PITCH_REJECT_REASON_ACTION_ID]: { value: 'Nope' }
					}
				}
			},
			{ service }
		);
		expect(unauthModal).toEqual({
			ok: false,
			blockError: {
				[PITCH_REJECT_REASON_BLOCK_ID]: PITCH_MESSAGES.unauthorizedPitchAction
			}
		});

		// Valid modal submission flips approved -> rejected with reason
		const validModal = await parsePitchRejectModalInput(
			{
				privateMetadata: JSON.stringify({ pitchId: pitch.id, originChannelId: 'C_PITCHES' }),
				actorSlackId: 'U_PITCH_REV',
				values: {
					[PITCH_REJECT_REASON_BLOCK_ID]: {
						[PITCH_REJECT_REASON_ACTION_ID]: { value: 'Needs clearer BOM scope' }
					}
				}
			},
			{ service }
		);
		expect(validModal).toEqual({
			ok: true,
			pitchId: pitch.id,
			reason: 'Needs clearer BOM scope'
		});

		const rejected = await service.rejectPitch({
			pitchId: pitch.id,
			actorSlackId: 'U_PITCH_REV',
			reason: 'Needs clearer BOM scope'
		});
		expect(rejected.ok && rejected.pitch.status).toBe('rejected');
		expect(rejected.ok && rejected.pitch.rejectionReason).toBe('Needs clearer BOM scope');
		expect(slack.reactionsAdded.at(-1)).toMatchObject({ name: 'x' });
		expect(slack.postMessageCalls.at(-1)?.text).toContain('Needs clearer BOM scope');

		// Move back to pending clears decision & reason
		const reopened = await service.reopenPitch({
			pitchId: pitch.id,
			actorSlackId: 'U_PITCH_REV'
		});
		expect(reopened.ok && reopened.pitch.status).toBe('pending');
		expect(reopened.ok && reopened.pitch.rejectionReason).toBeNull();
		expect(slack.reactionsAdded.at(-1)).toMatchObject({ name: 'thinking_face' });
	});

	it('nudges non-staff top-level messages to use the submit button and skips bots/replies/staff', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		await roles.upsertMember({ slackUserId: 'U_PITCH_REV', roles: ['pitch_reviewer'] });
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com'
		});
		const deps = {
			pitchesChannelId: 'C_PITCHES',
			pitchService: service,
			roles
		};

		// Bot, thread reply, broadcast mention, and staff messages are silently ignored
		expect(
			await handleSlackMessageEvent(
				{ type: 'message', channel: 'C_PITCHES', bot_id: 'B1', user: 'U_BOT', ts: '1.1', text: 'hi' },
				'E1',
				deps
			)
		).toBe(false);
		expect(
			await handleSlackMessageEvent(
				{
					type: 'message',
					channel: 'C_PITCHES',
					user: 'U_MAKER',
					ts: '1.2',
					thread_ts: '1.0',
					text: 'reply'
				},
				'E2',
				deps
			)
		).toBe(false);
		expect(
			await handleSlackMessageEvent(
				{
					type: 'message',
					channel: 'C_PITCHES',
					user: 'U_MAKER',
					ts: '1.3',
					text: 'hey <!channel> pitch'
				},
				'E3',
				deps
			)
		).toBe(false);
		expect(
			await handleSlackMessageEvent(
				{
					type: 'message',
					channel: 'C_PITCHES',
					user: 'U_PITCH_REV',
					ts: '1.4',
					text: 'Announcement for pitchers'
				},
				'E4',
				deps
			)
		).toBe(false);
		expect(slack.ephemeralCalls).toHaveLength(0);

		// Regular top-level message does not create a pitch — sends an ephemeral nudge instead
		expect(
			await handleSlackMessageEvent(
				{
					type: 'message',
					channel: 'C_PITCHES',
					user: 'U_MAKER',
					ts: '1.5',
					text: 'Building a custom logic analyzer'
				},
				'E5',
				deps
			)
		).toBe(false);
		expect(await store.findByThreadTs('1.5')).toBeNull();
		expect(slack.ephemeralCalls).toHaveLength(1);
		expect(slack.ephemeralCalls[0].text).toBe(PITCH_MESSAGES.useSubmitButton);
	});

	it('posts the submit launcher once, validates the submit modal, and posts structured pitch cards', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com'
		});

		// First boot posts the launcher with both Slack and website options
		expect(derivePitchPageUrl('https://unenshittify.duck.hackclub.app/docs')).toBe(
			'https://unenshittify.duck.hackclub.app/projects/pitch/new'
		);
		const dualLauncher = buildPitchLauncherBlocks(
			'https://unenshittify.duck.hackclub.app/projects/pitch/new'
		);
		const launcherActions = (
			dualLauncher.find((b) => b.type === 'actions') as {
				elements: Array<{ action_id: string; url?: string }>;
			}
		).elements;
		expect(launcherActions.map((e) => e.action_id)).toEqual([
			PITCH_ACTION_IDS.OPEN_SUBMIT_MODAL,
			'pitch_open_website'
		]);
		expect(launcherActions[1].url).toBe('https://unenshittify.duck.hackclub.app/projects/pitch/new');

		expect(await service.ensureLauncherMessage('C_PITCHES')).toBe('posted');

		// Second boot sees its already there and does not repost
		expect(await service.ensureLauncherMessage('C_PITCHES')).toBe('exists');
		expect(slack.postMessageCalls).toHaveLength(1);

		// Clicking the button opens the submit modal
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.OPEN_SUBMIT_MODAL,
				actorSlackId: 'U_MAKER',
				triggerId: 'TRG_SUBMIT',
				originChannelId: 'C_PITCHES'
			},
			{ pitches: store, service }
		);
		expect(slack.modalCalls).toHaveLength(1);
		expect(slack.modalCalls[0].trigger_id).toBe('TRG_SUBMIT');

		// Invalid modal submission returns per-field errors
		const invalid = parsePitchSubmitModalInput({
			privateMetadata: JSON.stringify({ channelId: 'C_PITCHES' }),
			values: {
				[PITCH_SUBMIT_FIELDS.PROJECT_NAME.blockId]: {
					[PITCH_SUBMIT_FIELDS.PROJECT_NAME.actionId]: { value: '  ' }
				},
				[PITCH_SUBMIT_FIELDS.KIND.blockId]: {
					[PITCH_SUBMIT_FIELDS.KIND.actionId]: { selected_option: null }
				},
				[PITCH_SUBMIT_FIELDS.REPLACES.blockId]: {
					[PITCH_SUBMIT_FIELDS.REPLACES.actionId]: { value: 'short' }
				},
				[PITCH_SUBMIT_FIELDS.SCOPE.blockId]: {
					[PITCH_SUBMIT_FIELDS.SCOPE.actionId]: { value: 'too short' }
				},
				[PITCH_SUBMIT_FIELDS.HOURS.blockId]: {
					[PITCH_SUBMIT_FIELDS.HOURS.actionId]: { value: '' }
				}
			}
		});
		expect(invalid.ok).toBe(false);
		if (!invalid.ok && 'blockErrors' in invalid) {
			expect(Object.keys(invalid.blockErrors).sort()).toEqual(
				[
					PITCH_SUBMIT_FIELDS.PROJECT_NAME.blockId,
					PITCH_SUBMIT_FIELDS.KIND.blockId,
					PITCH_SUBMIT_FIELDS.REPLACES.blockId,
					PITCH_SUBMIT_FIELDS.SCOPE.blockId,
					PITCH_SUBMIT_FIELDS.HOURS.blockId
				].sort()
			);
		}

		// Hardware modal Add button validates item/price, adds rows, rotates block_id seq, and renders a Slack table
		const badAdd = applyBomAddAction(
			{ channelId: 'C_PITCHES', kind: 'hardware', bom: [], bomSeq: 0 },
			{
				pitch_bom_item_block_0: { pitch_bom_item: { value: 'FPGA' } },
				pitch_bom_price_block_0: { pitch_bom_price: { value: '-5' } }
			}
		);
		expect(badAdd.bom).toEqual([]);
		expect(badAdd.bomError).toBeTruthy();

		const added1 = applyBomAddAction(
			{ channelId: 'C_PITCHES', kind: 'hardware', bom: [], bomSeq: 0 },
			{
				pitch_bom_item_block_0: { pitch_bom_item: { value: 'iCE40UP5K FPGA' } },
				pitch_bom_price_block_0: { pitch_bom_price: { value: '12' } }
			}
		);
		expect(added1.bom).toEqual([{ item: 'iCE40UP5K FPGA', price: 12 }]);
		expect(added1.bomSeq).toBe(1);
		const hwModal = buildSubmitPitchModal('C_PITCHES', added1);
		expect(hwModal.blocks.some((b) => (b as { type: string }).type === 'table')).toBe(true);

		// When 2+ BOM rows exist, a "Remove specific row…" dropdown appears listing each row
		const hwModalMulti = buildSubmitPitchModal('C_PITCHES', {
			...added1,
			bom: [
				{ item: 'iCE40UP5K FPGA', price: 12 },
				{ item: 'USB-C PHY', price: 8 }
			]
		});
		const actionsEl = (
			hwModalMulti.blocks.find((b) =>
				String((b as { block_id?: string }).block_id ?? '').startsWith('pitch_bom_actions_')
			) as {
				elements?: Array<{ action_id?: string; options?: Array<{ value: string }> }>;
			}
		)?.elements?.find((e) => e.action_id === PITCH_ACTION_IDS.BOM_REMOVE_AT);
		expect(actionsEl?.options?.map((o) => o.value)).toEqual(['0', '1']);

		// Valid hardware submission auto-includes an unsaved pending BOM row typed into the inputs
		const valid = parsePitchSubmitModalInput({
			privateMetadata: JSON.stringify(added1),
			values: {
				[PITCH_SUBMIT_FIELDS.PROJECT_NAME.blockId]: {
					[PITCH_SUBMIT_FIELDS.PROJECT_NAME.actionId]: { value: 'Pocket Logic Analyzer' }
				},
				[PITCH_SUBMIT_FIELDS.KIND.blockId]: {
					[PITCH_SUBMIT_FIELDS.KIND.actionId]: { selected_option: { value: 'hardware' } }
				},
				[PITCH_SUBMIT_FIELDS.REPLACES.blockId]: {
					[PITCH_SUBMIT_FIELDS.REPLACES.actionId]: {
						value: 'Replaces overpriced closed-source USB logic analyzers with locked Windows software.'
					}
				},
				[PITCH_SUBMIT_FIELDS.SCOPE.blockId]: {
					[PITCH_SUBMIT_FIELDS.SCOPE.actionId]: {
						value: '8-channel 100MS/s FPGA board with open KiCad PCB, CNC case, and cross-platform viewer.'
					}
				},
				[PITCH_SUBMIT_FIELDS.HOURS.blockId]: {
					[PITCH_SUBMIT_FIELDS.HOURS.actionId]: { value: '~70 hours' }
				},
				pitch_bom_item_block_1: { pitch_bom_item: { value: 'CNC enclosure' } },
				pitch_bom_price_block_1: { pitch_bom_price: { value: '25.50' } },
				[PITCH_SUBMIT_FIELDS.LINKS.blockId]: {
					[PITCH_SUBMIT_FIELDS.LINKS.actionId]: { value: 'https://github.com/example/analyzer' }
				}
			}
		});
		expect(valid.ok).toBe(true);
		if (valid.ok) {
			expect(valid.fields.estimateAndPlan).toContain('iCE40UP5K FPGA | $12');
			expect(valid.fields.estimateAndPlan).toContain('CNC enclosure | $25.50');
			const tableBlock = buildBomSlackTableBlock([
				{ item: 'iCE40UP5K FPGA', price: 12 },
				{ item: 'CNC enclosure', price: 25.5 }
			]) as unknown as { type: string; rows: Array<Array<{ text: string }>> };
			expect(tableBlock.type).toBe('table');
			expect(tableBlock.rows.at(-1)?.[1]?.text).toBe('$37.50');

			const pitch = await service.createStructuredPitch({
				slackUserId: 'U_MAKER',
				channelId: valid.channelId,
				fields: valid.fields
			});
			expect(pitch).not.toBeNull();
			expect(pitch?.projectName).toBe('Pocket Logic Analyzer');
			expect(pitch?.kind).toBe('hardware');
			expect(pitch?.publicResponseTs).toBeTruthy();
			expect(pitch?.publicResponseTs).not.toBe(pitch?.threadTs);

			// Top-level card has the native BOM table and NO review action buttons
			const cardPost = slack.postMessageCalls.find(
				(c) => !c.thread_ts && (c.blocks as Array<{ type: string }>)?.some((b) => b.type === 'table')
			);
			expect(cardPost).toBeDefined();
			expect(
				(cardPost?.blocks as Array<{ type: string }>).some((b) => b.type === 'actions')
			).toBe(false);
			expect(JSON.stringify(cardPost?.blocks)).not.toContain('Pending review');

			// Thread reply carries :wavey: and only maker Edit/Delete buttons (no inline reviewer buttons)
			const replyPost = slack.postMessageCalls.find((c) => c.thread_ts === pitch?.threadTs);
			expect(replyPost).toBeDefined();
			expect(JSON.stringify(replyPost?.blocks)).not.toContain('Pending review');
			const replyBlocks = replyPost?.blocks as Array<{
				type: string;
				text?: { text?: string };
				elements?: Array<{ action_id?: string }>;
			}>;
			expect(replyBlocks[0]?.text?.text).toContain(':wavey:');
			const actionLists = replyBlocks
				.filter((b) => b.type === 'actions')
				.flatMap((b) => b.elements?.map((e) => e.action_id) ?? []);
			expect(actionLists).toEqual([PITCH_ACTION_IDS.EDIT, PITCH_ACTION_IDS.DELETE]);

			expect(slack.reactionsAdded.at(-1)).toMatchObject({
				channel: 'C_PITCHES',
				timestamp: pitch?.threadTs,
				name: 'thinking_face'
			});
		}

		// Software submission requires the Demo plan field
		const swMissingDemo = parsePitchSubmitModalInput({
			privateMetadata: JSON.stringify({ channelId: 'C_PITCHES', kind: 'software' }),
			values: {
				[PITCH_SUBMIT_FIELDS.PROJECT_NAME.blockId]: {
					[PITCH_SUBMIT_FIELDS.PROJECT_NAME.actionId]: { value: 'LocalDocs' }
				},
				[PITCH_SUBMIT_FIELDS.KIND.blockId]: {
					[PITCH_SUBMIT_FIELDS.KIND.actionId]: { selected_option: { value: 'software' } }
				},
				[PITCH_SUBMIT_FIELDS.REPLACES.blockId]: {
					[PITCH_SUBMIT_FIELDS.REPLACES.actionId]: {
						value: 'Replaces cloud PDF editors with telemetry and paywalls.'
					}
				},
				[PITCH_SUBMIT_FIELDS.SCOPE.blockId]: {
					[PITCH_SUBMIT_FIELDS.SCOPE.actionId]: {
						value: 'Offline-first CRDT PDF and LaTeX editor compiled to WebAssembly.'
					}
				},
				[PITCH_SUBMIT_FIELDS.HOURS.blockId]: {
					[PITCH_SUBMIT_FIELDS.HOURS.actionId]: { value: '60' }
				},
				[PITCH_SUBMIT_FIELDS.DEMO.blockId]: {
					[PITCH_SUBMIT_FIELDS.DEMO.actionId]: { value: ' ' }
				}
			}
		});
		expect(swMissingDemo.ok).toBe(false);
		if (!swMissingDemo.ok && 'blockErrors' in swMissingDemo) {
			expect(swMissingDemo.blockErrors[PITCH_SUBMIT_FIELDS.DEMO.blockId]).toBeTruthy();
		}
	});

	it('posts reviewer replies to Slack threads, blocks internal ! notes, and fetches thread messages', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com'
		});

		const pitch = await service.createPitchFromMessage({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			messageTs: '1700000020.000100',
			text: 'Custom synthesizer pitch'
		});

		expect(
			await service.replyToPitch({
				pitchId: pitch.id,
				actorName: 'RevSam',
				actorSlackId: 'U_PITCH_REV',
				text: '! internal note'
			})
		).toEqual({ ok: false, reason: 'internal_note' });

		const before = slack.postMessageCalls.length;
		expect(
			await service.replyToPitch({
				pitchId: pitch.id,
				actorName: 'RevSam',
				actorSlackId: 'U_PITCH_REV',
				text: 'Can you share a rough BOM?'
			})
		).toEqual({ ok: true });
		expect(slack.postMessageCalls.slice(before)).toEqual([
			{
				channel: 'C_PITCHES',
				thread_ts: '1700000020.000100',
				text: 'Can you share a rough BOM?',
				username: 'RevSam',
				icon_url: 'https://example.com/U_PITCH_REV.png'
			}
		]);

		(slack.client.conversations.replies as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
			ok: true,
			messages: [
				{ ts: '1700000020.000100', user: 'U_MAKER', text: 'Custom synthesizer pitch' },
				{ ts: '1700000021.000100', user: 'U_PITCH_REV', text: 'Can you share a rough BOM?' }
			]
		});
		const thread = await service.fetchThreadMessages(pitch);
		expect(thread).toHaveLength(2);
		expect(thread[0].displayName).toBe('MakerMia');
		expect(thread[1].displayName).toBe('RevSam');
	});

	it('links private review channel in public reply (with only maker Edit/Delete buttons) and enforces owner edit/delete rules', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		await roles.upsertMember({ slackUserId: 'U_PITCH_REV', roles: ['pitch_reviewer'] });
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			reviewChannelId: 'C_PITCH_REVIEW',
			workspaceUrl: 'https://hackclub.slack.com'
		});

		const pitch = await service.createStructuredPitch({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			fields: {
				projectName: 'Pocket Synth',
				kind: 'hardware',
				replacesWhat: 'Closed hardware synths with proprietary editor apps.',
				scopeSummary: 'Open RP2040 wavetable synth with MIDI, OLED, and open PCB.',
				estimateAndPlan: 'Hours: 50h\nBOM:\nRP2040 | $4',
				extraLinks: null
			}
		});
		expect(pitch).not.toBeNull();
		const p = pitch!;

		// Public thread reply links to the private review card and shows ONLY Edit/Delete buttons
		const publicReply = slack.postMessageCalls.find(
			(c) => c.channel === 'C_PITCHES' && c.thread_ts === p.threadTs
		);
		const replyJson = JSON.stringify(publicReply?.blocks);
		expect(replyJson).toContain('<@U_MAKER>');
		expect(replyJson).toContain(`/archives/C_PITCH_REVIEW/p${p.reviewMessageTs?.replace('.', '')}`);
		expect(replyJson).toContain('Show pitch');
		expect(replyJson).toContain('ignore this link');
		const replyActionIds = (
			publicReply?.blocks as Array<{
				type: string;
				elements?: Array<{ action_id?: string }>;
			}>
		)
			.filter((b) => b.type === 'actions')
			.flatMap((b) => b.elements?.map((e) => e.action_id) ?? []);
		expect(replyActionIds).toEqual([PITCH_ACTION_IDS.EDIT, PITCH_ACTION_IDS.DELETE]);

		// Non-owner cannot edit or delete via Slack buttons
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.EDIT,
				value: String(p.id),
				actorSlackId: 'U_OTHER',
				triggerId: 'TRG_BAD',
				originChannelId: 'C_PITCHES'
			},
			{ pitches: store, service }
		);
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.DELETE,
				value: String(p.id),
				actorSlackId: 'U_OTHER',
				originChannelId: 'C_PITCHES'
			},
			{ pitches: store, service }
		);
		expect(slack.ephemeralCalls).toHaveLength(2);
		expect(slack.modalCalls).toHaveLength(0);
		expect(await store.findById(p.id)).not.toBeNull();

		// Owner opens prefilled Edit modal
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.EDIT,
				value: String(p.id),
				actorSlackId: 'U_MAKER',
				triggerId: 'TRG_EDIT',
				originChannelId: 'C_PITCHES'
			},
			{ pitches: store, service }
		);
		expect(slack.modalCalls).toHaveLength(1);
		expect(
			JSON.parse(String((slack.modalCalls[0].view as { private_metadata?: string }).private_metadata))
				.editPitchId
		).toBe(p.id);

		// Reject -> owner edits -> resubmits back to pending & bubbles private review card to latest
		const oldReviewTs = p.reviewMessageTs;
		await service.rejectPitch({ pitchId: p.id, actorSlackId: 'U_PITCH_REV', reason: 'Add BOM' });
		const edited = await service.editStructuredPitch({
			pitchId: p.id,
			actorSlackId: 'U_MAKER',
			fields: {
				projectName: 'Pocket Synth v2',
				kind: 'hardware',
				replacesWhat: 'Closed hardware synths with proprietary editor apps.',
				scopeSummary: 'Open RP2040 wavetable synth with MIDI, OLED, and full BOM.',
				estimateAndPlan: 'Hours: 55h\nBOM:\nRP2040 | $4\nDAC | $6',
				extraLinks: null
			}
		});
		expect(edited.ok && edited.resubmitted).toBe(true);
		expect(edited.ok && edited.pitch.status).toBe('pending');
		expect(edited.ok && edited.pitch.rejectionReason).toBeNull();
		expect(edited.ok && edited.pitch.reviewMessageTs).not.toBe(oldReviewTs);
		expect(slack.deleteCalls).toContainEqual({ channel: 'C_PITCH_REVIEW', ts: oldReviewTs });
		const updatedPublicReply = slack.updateCalls
			.filter((u) => u.ts === p.publicResponseTs)
			.at(-1);
		expect(JSON.stringify(updatedPublicReply?.blocks)).toContain(
			`/archives/C_PITCH_REVIEW/p${(edited.ok ? edited.pitch.reviewMessageTs : '')?.replace('.', '')}`
		);

		// Deleting a quiet pending pitch deletes card, reply, private card, and DB row
		(slack.client.conversations.replies as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
			ok: true,
			messages: [{ ts: p.threadTs }, { ts: p.publicResponseTs }]
		});
		const delQuiet = await service.deletePitch({ pitchId: p.id, actorSlackId: 'U_MAKER' });
		expect(delQuiet).toEqual({ ok: true, deletedMessages: true });
		expect(await store.findById(p.id)).toBeNull();
		expect(slack.deleteCalls.length).toBeGreaterThanOrEqual(3);

		// Deleting a pitch with reviewer replies marks card withdrawn instead of deleting it
		const p2 = (await service.createStructuredPitch({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			fields: {
				projectName: 'Talked Synth',
				kind: 'software',
				replacesWhat: 'Closed DAW plugins with DRM subscriptions.',
				scopeSummary: 'Open-source VST3 wavetable synthesizer with preset export.',
				estimateAndPlan: 'Hours: 40h\nDemo: GitHub release VST3',
				extraLinks: null
			}
		}))!;
		(slack.client.conversations.replies as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
			ok: true,
			messages: [{ ts: p2.threadTs }, { ts: p2.publicResponseTs }, { ts: '1700000099.000100' }]
		});
		// the submit buttons moving below the new card also deletes a message, so let that finish
		await service.ensureLauncherMessage('C_PITCHES', { move: true });
		const delBefore = slack.deleteCalls.length;
		const delTalked = await service.deletePitch({ pitchId: p2.id, actorSlackId: 'U_MAKER' });
		expect(delTalked).toEqual({ ok: true, deletedMessages: false });
		expect(await store.findById(p2.id)).toBeNull();
		// Only the private review card is deleted; public card is updated to Withdrawn
		expect(slack.deleteCalls.slice(delBefore)).toEqual([
			{ channel: 'C_PITCH_REVIEW', ts: p2.reviewMessageTs }
		]);
		expect(slack.updateCalls.some((u) => u.ts === p2.threadTs && String(u.text).includes('Withdrawn'))).toBe(
			true
		);
	});

	it('auto-creates a Tier 4 project on approval and handles no-user / already-exists cleanly', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		await roles.upsertMember({ slackUserId: 'U_PITCH_REV', roles: ['pitch_reviewer'] });
		const slack = createMockSlack();

		const onApproved = vi
			.fn()
			.mockResolvedValueOnce({ created: true, projectId: 4242, name: 'Pocket Synth' })
			.mockResolvedValueOnce({ created: false, reason: 'already_exists', projectId: 4242 })
			.mockResolvedValueOnce({ created: false, reason: 'no_user' });

		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com',
			pitchPageUrl: 'https://unenshittify.hackclub.com/projects/pitch/new',
			onApproved
		});

		const pitch = (await service.createStructuredPitch({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			fields: {
				projectName: 'Pocket Synth',
				kind: 'hardware',
				replacesWhat: 'Closed synths with proprietary editor apps.',
				scopeSummary: 'Open RP2040 wavetable synth with MIDI and OLED.',
				estimateAndPlan: 'Hours: 50h\nBOM:\nRP2040 | $4',
				extraLinks: 'https://github.com/maker/pocket-synth'
			}
		}))!;

		const firstApprove = await service.approvePitch({
			pitchId: pitch.id,
			actorSlackId: 'U_PITCH_REV'
		});
		expect(onApproved).toHaveBeenCalledTimes(1);
		expect(firstApprove.ok && firstApprove.pitch.projectId).toBe(4242);
		const createdReply = slack.postMessageCalls.at(-1)?.text ?? '';
		expect(createdReply).toContain('Pocket Synth');
		expect(createdReply).toContain('https://unenshittify.hackclub.com/projects/4242');

		// Flip to rejected -> re-approve -> links existing project without creating a duplicate
		await service.rejectPitch({ pitchId: pitch.id, actorSlackId: 'U_PITCH_REV', reason: 'Wait' });
		const reApprove = await service.approvePitch({
			pitchId: pitch.id,
			actorSlackId: 'U_PITCH_REV'
		});
		expect(reApprove.ok && reApprove.pitch.projectId).toBe(4242);
		expect(slack.postMessageCalls.at(-1)?.text ?? '').toContain(
			'https://unenshittify.hackclub.com/projects/4242'
		);

		// Maker without a website account yet gets a gentle sign-in hint instead of crashing
		const pitch2 = (await service.createStructuredPitch({
			slackUserId: 'U_NEW_USER',
			channelId: 'C_PITCHES',
			fields: {
				projectName: 'Offline Notes',
				kind: 'software',
				replacesWhat: 'Subscription note apps with lock-in.',
				scopeSummary: 'Local-first markdown notes app with sync.',
				estimateAndPlan: 'Hours: 40h\nDemo: Desktop build',
				extraLinks: null
			}
		}))!;
		const noUserApprove = await service.approvePitch({
			pitchId: pitch2.id,
			actorSlackId: 'U_PITCH_REV'
		});
		expect(noUserApprove.ok && noUserApprove.pitch.status).toBe('approved');
		expect(slack.postMessageCalls.at(-1)?.text ?? '').toContain('Sign in on the website');
	});

	it('prevents pitch reviewers and admins from reviewing their own pitch', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		await roles.upsertMember({ slackUserId: 'U_SELF_REV', roles: ['pitch_reviewer', 'admin'] });
		await roles.upsertMember({ slackUserId: 'U_OTHER_REV', roles: ['pitch_reviewer'] });
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			reviewChannelId: 'C_PITCH_REVIEW',
			workspaceUrl: 'https://hackclub.slack.com'
		});

		const pitch = (await service.createStructuredPitch({
			slackUserId: 'U_SELF_REV',
			channelId: 'C_PITCHES',
			fields: {
				projectName: 'Self Pitch',
				kind: 'software',
				replacesWhat: 'Closed tools with aggressive paywalls.',
				scopeSummary: 'Open local-first alternative with clean exports.',
				estimateAndPlan: 'Hours: 45h\nDemo: Public hosted demo',
				extraLinks: null
			}
		}))!;

		expect(await service.approvePitch({ pitchId: pitch.id, actorSlackId: 'U_SELF_REV' })).toEqual({
			ok: false,
			reason: 'self_review'
		});
		expect(
			await service.rejectPitch({ pitchId: pitch.id, actorSlackId: 'U_SELF_REV', reason: 'nope' })
		).toEqual({
			ok: false,
			reason: 'self_review'
		});

		// Slack buttons also refuse self-review with an ephemeral notice
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.APPROVE,
				value: String(pitch.id),
				actorSlackId: 'U_SELF_REV',
				originChannelId: 'C_PITCH_REVIEW'
			},
			{ pitches: store, service }
		);
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.REJECT,
				value: String(pitch.id),
				actorSlackId: 'U_SELF_REV',
				triggerId: 'TRG_SELF',
				originChannelId: 'C_PITCH_REVIEW'
			},
			{ pitches: store, service }
		);
		expect(slack.ephemeralCalls).toHaveLength(2);
		expect(slack.ephemeralCalls[0].text).toBe(PITCH_MESSAGES.cannotReviewOwnPitch);
		expect(slack.modalCalls).toHaveLength(0);
		expect((await store.findById(pitch.id))?.status).toBe('pending');

		// Another reviewer approves it normally, and author still cannot reopen it
		expect(
			(await service.approvePitch({ pitchId: pitch.id, actorSlackId: 'U_OTHER_REV' })).ok
		).toBe(true);
		expect(await service.reopenPitch({ pitchId: pitch.id, actorSlackId: 'U_SELF_REV' })).toEqual({
			ok: false,
			reason: 'self_review'
		});
	});

	it('upgrades an existing project to tier4 on upgrade-pitch approval without creating a new project', async () => {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		await roles.upsertMember({ slackUserId: 'U_PITCH_REV', roles: ['pitch_reviewer'] });
		const slack = createMockSlack();

		const onApproved = vi.fn().mockResolvedValueOnce({
			created: false,
			upgraded: true,
			projectId: 777,
			name: 'Existing Macropad'
		});
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com',
			pitchPageUrl: 'https://unenshittify.hackclub.com/projects/pitch/new',
			onApproved
		});

		const pitch = (await service.createStructuredPitch({
			slackUserId: 'U_MAKER',
			channelId: 'C_PITCHES',
			projectId: 777,
			fields: {
				projectName: 'Existing Macropad',
				kind: 'hardware',
				replacesWhat: 'Closed macropads requiring cloud accounts.',
				scopeSummary: 'Open QMK macropad upgraded with OLED screen and WebHID export.',
				estimateAndPlan: 'Hours: 55h\nBOM:\nRP2040 | $4',
				extraLinks: null
			}
		}))!;

		expect(pitch.projectId).toBe(777);
		const approved = await service.approvePitch({
			pitchId: pitch.id,
			actorSlackId: 'U_PITCH_REV'
		});
		expect(approved.ok && approved.pitch.projectId).toBe(777);
		const reply = slack.postMessageCalls.at(-1)?.text ?? '';
		expect(reply).toContain('upgrade pitch has been approved');
		expect(reply).toContain('https://unenshittify.hackclub.com/projects/777');
	});

	const fields = (over: Partial<StructuredPitchFields> = {}): StructuredPitchFields => ({
		projectName: 'Offline Notes',
		kind: 'software',
		replacesWhat: 'Subscription note apps with lock-in.',
		scopeSummary: 'Local-first markdown notes app with sync.',
		estimateAndPlan: 'Hours: 40h\nDemo: Desktop build',
		extraLinks: null,
		...over
	});

	async function setup(config: Record<string, unknown> = {}) {
		const store = new InMemoryPitchStore();
		const roles = new InMemoryRoleStore();
		await roles.upsertMember({ slackUserId: 'U_PITCH_REV', roles: ['pitch_reviewer'] });
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com',
			pitchPageUrl: 'https://unenshittify.hackclub.com/projects/pitch/new',
			...config
		});
		const submit = async (over: Partial<StructuredPitchFields> = {}, projectId?: number) =>
			(await service.createStructuredPitch({
				slackUserId: 'U_MAKER',
				channelId: 'C_PITCHES',
				projectId,
				fields: fields(over)
			}))!;
		return { store, slack, service, submit };
	}

	it('never lets form text ping people or hide a link in a slack card', async () => {
		const { slack, service, submit } = await setup({ reviewChannelId: 'C_REVIEW' });
		const nasty = '<!<!subteam^S1|channel>> <!here> <@U_VICTIM> <https://evil.example|the docs>';
		const pitch = await submit({
			projectName: nasty,
			replacesWhat: nasty,
			scopeSummary: nasty,
			estimateAndPlan: `Hours: ${nasty}\nDemo: ${nasty}`,
			extraLinks: nasty
		});
		await service.rejectPitch({ pitchId: pitch.id, actorSlackId: 'U_PITCH_REV', reason: nasty });
		const sent = JSON.stringify([...slack.postMessageCalls, ...slack.updateCalls]);
		expect(sent).toContain('&lt;!here&gt;');
		for (const bad of ['<!', '<@U_VICTIM', '<https://evil']) expect(sent).not.toContain(bad);
	});

	it('keeps every section of a card inside slacks 3000 characters after escaping', async () => {
		const { slack, submit } = await setup();
		await submit({ scopeSummary: '&'.repeat(1500) });
		const sections = slack.postMessageCalls[0].blocks as Array<{ text?: { text: string } }>;
		for (const block of sections) expect(block.text?.text.length ?? 0).toBeLessThanOrEqual(3000);
		// cut between characters, not in the middle of an &amp;
		const scope = sections.find((block) => block.text?.text.includes('&amp;&amp;'));
		expect(scope?.text?.text.split('\n')[1]).toMatch(/^(&amp;)+…$/);
	});

	it('refuses a decision made on something that changed since', async () => {
		const { store, slack, service, submit } = await setup();
		const pitch = await submit();
		const oldButton = pitchActionValue(pitch);
		const press = (actionId: string, value: string) =>
			handlePitchButtonAction(
				{ actionId, value, actorSlackId: 'U_PITCH_REV', triggerId: 'T', originChannelId: 'C_PITCHES' },
				{ pitches: store, service }
			);

		// the maker edits it while a reviewer has the old card open
		const edited = await service.editStructuredPitch({
			pitchId: pitch.id,
			actorSlackId: 'U_MAKER',
			fields: fields({ scopeSummary: 'Something completely different now.' })
		});
		expect(edited.ok).toBe(true);
		await press(PITCH_ACTION_IDS.APPROVE, oldButton);
		expect((await store.findById(pitch.id))?.status).toBe('pending');
		expect(slack.ephemeralCalls.at(-1)?.text).toBe(PITCH_MESSAGES.reviewProblem('changed'));

		// the new card works, and then a stale reject on the pending one doesnt undo it
		const fresh = pitchActionValue((await store.findById(pitch.id))!);
		await press(PITCH_ACTION_IDS.APPROVE, fresh);
		expect((await store.findById(pitch.id))?.status).toBe('approved');
		await press(PITCH_ACTION_IDS.REJECT, fresh);
		expect(slack.modalCalls).toHaveLength(0);
		expect(
			await service.rejectPitch({
				pitchId: pitch.id,
				actorSlackId: 'U_PITCH_REV',
				reason: 'no',
				seenVersion: fresh.split(':')[1]
			})
		).toEqual({ ok: false, reason: 'changed' });
		expect((await store.findById(pitch.id))?.status).toBe('approved');
	});

	it('lets only one of two decisions made at the same moment through', async () => {
		const { store, service, submit } = await setup();
		const pitch = await submit();
		const [a, b] = await Promise.all([
			service.approvePitch({ pitchId: pitch.id, actorSlackId: 'U_PITCH_REV' }),
			service.rejectPitch({ pitchId: pitch.id, actorSlackId: 'U_PITCH_REV', reason: 'no' })
		]);
		expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
		expect((await store.findById(pitch.id))?.status).toBe(a.ok ? 'approved' : 'rejected');
	});

	it('leaves the pitch waiting when its project cant be made', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const onApproved = vi
			.fn()
			.mockRejectedValueOnce(new Error('db down'))
			.mockResolvedValueOnce({ created: false, reason: 'project_deleted' })
			.mockResolvedValueOnce({ created: true, projectId: 7, name: 'Offline Notes' });
		const { store, slack, service, submit } = await setup({ onApproved });
		const pitch = await submit();
		const before = slack.postMessageCalls.length;
		const approve = () => service.approvePitch({ pitchId: pitch.id, actorSlackId: 'U_PITCH_REV' });

		expect(await approve()).toEqual({ ok: false, reason: 'project_failed' });
		expect(await approve()).toEqual({ ok: false, reason: 'project_deleted' });
		expect((await store.findById(pitch.id))?.status).toBe('pending');
		expect(slack.postMessageCalls).toHaveLength(before);
		expect((await approve()).ok).toBe(true);
		vi.restoreAllMocks();
	});

	it('keeps the name and kind of a pitch for a project that already exists', async () => {
		const { slack, service, submit } = await setup();
		const pitch = await submit({}, 777);
		const edited = await service.editStructuredPitch({
			pitchId: pitch.id,
			actorSlackId: 'U_MAKER',
			fields: fields({ projectName: 'Something Else', kind: 'hardware' })
		});
		expect(edited.ok && edited.pitch.projectName).toBe('Offline Notes');
		expect(edited.ok && edited.pitch.kind).toBe('software');

		await service.openEditModal({ pitchId: pitch.id, triggerId: 'T' });
		const view = slack.modalCalls[0].view as { private_metadata: string; blocks: unknown };
		expect(JSON.stringify(view.blocks)).not.toContain(PITCH_SUBMIT_FIELDS.PROJECT_NAME.blockId);
		// without those two inputs the form still sends
		const value = (field: { actionId: string }, text: string) => ({ [field.actionId]: { value: text } });
		const parsed = parsePitchSubmitModalInput({
			privateMetadata: view.private_metadata,
			values: {
				[PITCH_SUBMIT_FIELDS.REPLACES.blockId]: value(PITCH_SUBMIT_FIELDS.REPLACES, 'Closed note apps.'),
				[PITCH_SUBMIT_FIELDS.SCOPE.blockId]: value(PITCH_SUBMIT_FIELDS.SCOPE, 'A local-first notes app.'),
				[PITCH_SUBMIT_FIELDS.HOURS.blockId]: value(PITCH_SUBMIT_FIELDS.HOURS, '40h'),
				[PITCH_SUBMIT_FIELDS.DEMO.blockId]: value(PITCH_SUBMIT_FIELDS.DEMO, 'A build')
			}
		});
		expect(parsed.ok && parsed.fields.projectName).toBe('Offline Notes');
		expect(parsed.ok && parsed.fields.kind).toBe('software');
	});

	it('deletes a quiet pitch after an edit, with wipeys own notes', async () => {
		const { slack, service, submit } = await setup();
		const pitch = await submit();
		const replies = slack.client.conversations.replies as ReturnType<typeof vi.fn>;
		const note = { ts: '1700000050.000100', user: 'U_BOT', bot_id: 'B_WIPEY', text: 'updated' };
		replies.mockResolvedValueOnce({ ok: true, messages: [{ ts: pitch.threadTs }, note] });
		const gone: string[] = [];
		(slack.client.chat.delete as ReturnType<typeof vi.fn>).mockImplementation(async ({ ts }) => {
			// slack leaves a "this message was deleted" stub when a card goes before its replies
			if (ts !== pitch.threadTs) await new Promise((r) => setTimeout(r, 10));
			gone.push(ts);
			return { ok: true };
		});
		expect(await service.deletePitch({ pitchId: pitch.id, actorSlackId: 'U_MAKER' })).toEqual({
			ok: true,
			deletedMessages: true
		});
		expect(gone).toContain(note.ts);
		expect(gone).toHaveLength(3);
		expect(gone.at(-1)).toBe(pitch.threadTs);

		// a reviewer answering from the website is also posted by wipey, and does count
		const talked = await submit();
		replies.mockResolvedValueOnce({
			ok: true,
			messages: [
				{ ts: talked.threadTs },
				{ ts: '1700000060.000100', bot_id: 'B_WIPEY', username: 'RevSam', text: 'nice' }
			]
		});
		expect(await service.deletePitch({ pitchId: talked.id, actorSlackId: 'U_MAKER' })).toEqual({
			ok: true,
			deletedMessages: false
		});
	});

	it('lets everyone in the staff channel delete a pitch, but only the maker edit it', async () => {
		const store = new InMemoryPitchStore();
		const table = new InMemoryRoleStore();
		const roles = new StaffRoleStore(table, new StaffChannel('C_BTS', async () => ['U_BTS_ONLY']));
		const slack = createMockSlack();
		const service = new PitchService(store, roles, slack.client, {
			workspaceUrl: 'https://hackclub.slack.com'
		});
		const submit = async () =>
			(await service.createStructuredPitch({
				slackUserId: 'U_MAKER',
				channelId: 'C_PITCHES',
				fields: fields()
			}))!;
		const press = (pitch: Pitch, actionId: string, actorSlackId: string) =>
			handlePitchButtonAction(
				{
					actionId,
					value: String(pitch.id),
					actorSlackId,
					triggerId: 'T',
					originChannelId: 'C_PITCHES'
				},
				{ service, pitches: store }
			);
		const replies = slack.client.conversations.replies as ReturnType<typeof vi.fn>;

		const pitch = await submit();
		await press(pitch, PITCH_ACTION_IDS.DELETE, 'U_STRANGER');
		expect(await store.findById(pitch.id)).not.toBeNull();
		expect(slack.ephemeralCalls.at(-1)?.text).toBe(PITCH_MESSAGES.unauthorizedPitchDelete);
		await press(pitch, PITCH_ACTION_IDS.EDIT, 'U_BTS_ONLY');
		expect(slack.modalCalls).toHaveLength(0);
		expect(slack.ephemeralCalls.at(-1)?.text).toBe(PITCH_MESSAGES.unauthorizedPitchEdit);

		// someone talked in the thread, so the card stays and says who took it down
		replies.mockResolvedValueOnce({
			ok: true,
			messages: [{ ts: pitch.threadTs }, { ts: '1700000070.000100', user: 'U_BTS_ONLY' }]
		});
		await press(pitch, PITCH_ACTION_IDS.DELETE, 'U_BTS_ONLY');
		expect(await store.findById(pitch.id)).toBeNull();
		expect(store.teamDeletes).toEqual([{ id: pitch.id, by: 'U_BTS_ONLY' }]);
		const card = slack.updateCalls.filter((u) => u.ts === pitch.threadTs).at(-1);
		expect(JSON.stringify(card)).toContain('Deleted by <@U_BTS_ONLY>');
		expect(JSON.stringify(card)).not.toContain('Withdrawn');

		// the maker deleting their own is not a team action
		const own = await submit();
		await press(own, PITCH_ACTION_IDS.DELETE, 'U_MAKER');
		expect(await store.findById(own.id)).toBeNull();
		expect(store.teamDeletes).toHaveLength(1);

		// a decided pitch stays, for the team too
		const decided = await submit();
		await table.upsertMember({ slackUserId: 'U_PITCH_REV', roles: ['pitch_reviewer'] });
		await service.rejectPitch({ pitchId: decided.id, actorSlackId: 'U_PITCH_REV', reason: 'no' });
		await press(decided, PITCH_ACTION_IDS.DELETE, 'U_BTS_ONLY');
		expect(await store.findById(decided.id)).not.toBeNull();
	});

	it('refuses negative or made up hours in the slack form, also when editing', () => {
		const send = (hours: string, metadata: object) => {
			const value = (field: { actionId: string }, text: string) => ({
				[field.actionId]: { value: text }
			});
			return parsePitchSubmitModalInput({
				privateMetadata: JSON.stringify({ channelId: 'C_PITCHES', bom: [], ...metadata }),
				values: {
					[PITCH_SUBMIT_FIELDS.PROJECT_NAME.blockId]: value(PITCH_SUBMIT_FIELDS.PROJECT_NAME, 'Notes'),
					[PITCH_SUBMIT_FIELDS.KIND.blockId]: {
						[PITCH_SUBMIT_FIELDS.KIND.actionId]: { selected_option: { value: 'software' } }
					},
					[PITCH_SUBMIT_FIELDS.REPLACES.blockId]: value(PITCH_SUBMIT_FIELDS.REPLACES, 'Closed note apps.'),
					[PITCH_SUBMIT_FIELDS.SCOPE.blockId]: value(PITCH_SUBMIT_FIELDS.SCOPE, 'A local-first notes app.'),
					[PITCH_SUBMIT_FIELDS.HOURS.blockId]: value(PITCH_SUBMIT_FIELDS.HOURS, hours),
					[PITCH_SUBMIT_FIELDS.DEMO.blockId]: value(PITCH_SUBMIT_FIELDS.DEMO, 'A build')
				}
			});
		};
		for (const metadata of [{}, { editPitchId: 7 }]) {
			for (const hours of ['-1', 'lots', '0']) {
				const res = send(hours, metadata);
				expect(res).toMatchObject({ ok: false });
				expect('blockErrors' in res && Object.keys(res.blockErrors)).toEqual([
					PITCH_SUBMIT_FIELDS.HOURS.blockId
				]);
			}
			const fine = send('60', metadata);
			expect(fine.ok && fine.fields.estimateAndPlan).toBe('Hours: 60h\nDemo: A build');
		}
	});

	it('gives people their text back when a pitch from slack doesnt save', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { store, slack, service } = await setup();
		store.create = async () => {
			throw new Error('db down');
		};
		const save = () =>
			savePitchFromModal(
				{ channelId: 'C_PITCHES', actorSlackId: 'U_MAKER', fields: fields() },
				{ service }
			);
		expect(await save()).toBe(false);
		expect(slack.deleteCalls).toHaveLength(1); // no card without a pitch behind it
		expect(slack.ephemeralCalls[0]).toMatchObject({ channel: 'C_PITCHES', user: 'U_MAKER' });
		expect(String(slack.ephemeralCalls[0].text)).toContain('Local-first markdown notes app');

		// not in the channel: wipey messages them instead
		(slack.client.chat.postEphemeral as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
			new Error('user_not_in_channel')
		);
		expect(await save()).toBe(false);
		expect(slack.postMessageCalls.at(-1)?.channel).toBe('U_MAKER');
		vi.restoreAllMocks();
	});

	it('sends people to the website when a pitch is too long for the slack edit form', async () => {
		const { store, slack, submit, service } = await setup();
		const rows = Array.from({ length: MAX_BOM_ROWS }, (_, i) => `${'x'.repeat(78)}${i} | $1`);
		const pitch = await submit({
			kind: 'hardware',
			estimateAndPlan: `Hours: 40h\nBOM:\n${rows.join('\n')}`
		});
		await handlePitchButtonAction(
			{
				actionId: PITCH_ACTION_IDS.EDIT,
				value: String(pitch.id),
				actorSlackId: 'U_MAKER',
				triggerId: 'T',
				originChannelId: 'C_PITCHES'
			},
			{ pitches: store, service }
		);
		expect(slack.modalCalls).toHaveLength(0);
		expect(slack.ephemeralCalls[0].text).toContain(`/projects/pitch/new?edit=${pitch.id}`);
	});

	it('keeps one launcher at the bottom of the channel after every pitch', async () => {
		const { slack, service, submit } = await setup();
		const { channel } = slack;
		const launchers = () => channel.filter((m) => blocksContainPitchLauncher(m.blocks));

		// someone quoting it isnt wipeys own message, and a restart doesnt move or repeat it
		channel.unshift({ ts: '1.1', blocks: buildPitchLauncherBlocks() });
		expect(await service.ensureLauncherMessage('C_PITCHES')).toBe('posted');
		channel.unshift({ ts: '1.2' });
		expect(await service.ensureLauncherMessage('C_PITCHES')).toBe('exists');
		expect(launchers()).toHaveLength(2);
		expect(channel[0].ts).toBe('1.2');

		// two pitches at the same moment still leave one, below both cards
		await Promise.all([submit(), submit({ projectName: 'Another' })]);
		await service.ensureLauncherMessage('C_PITCHES', { move: true });
		expect(launchers()).toHaveLength(2);
		expect(blocksContainPitchLauncher(channel[0].blocks)).toBe(true);
		expect(launchers().at(-1)?.ts).toBe('1.1');

		// two moves at the same moment dont both post one
		channel.unshift({ ts: '1.3' });
		await Promise.all([
			service.ensureLauncherMessage('C_PITCHES', { move: true }),
			service.ensureLauncherMessage('C_PITCHES', { move: true })
		]);
		expect(launchers()).toHaveLength(2);

		// already last: nothing happens
		const before = slack.postMessageCalls.length;
		expect(await service.ensureLauncherMessage('C_PITCHES', { move: true })).toBe('exists');
		expect(slack.postMessageCalls).toHaveLength(before);
	});

	it('posts no launcher when it cant see whats in the channel, and the pitch still goes through', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { slack, service, submit } = await setup();
		slack.client.conversations.history = async () => {
			throw new Error('missing_scope');
		};
		expect(await submit()).not.toBeNull();
		expect(await service.ensureLauncherMessage('C_PITCHES')).toBe('skipped');
		expect(slack.channel.some((m) => blocksContainPitchLauncher(m.blocks))).toBe(false);
		vi.restoreAllMocks();
	});
});
