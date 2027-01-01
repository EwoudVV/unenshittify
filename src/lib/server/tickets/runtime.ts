import crypto from 'node:crypto';
import type { App } from '@slack/bolt';
import { WebClient } from '@slack/web-api';
import {
	DOCS_URL,
	SLACK_APP_TOKEN,
	SLACK_BOT_TOKEN,
	SLACK_HELP_CHANNEL_ID,
	SLACK_PITCH_REVIEW_CHANNEL_ID,
	SLACK_PITCHES_CHANNEL_ID,
	SLACK_SIGNING_SECRET,
	SLACK_STAFF_CHANNEL_ID,
	SLACK_TICKETS_CHANNEL_ID,
	SLACK_WORKSPACE_URL
} from '$app/env/private';
import type { ProjectKind } from '@prisma/client';
import {
	MAX_BOM_ROWS,
	PITCH_ACTION_IDS,
	PITCH_REJECT_MODAL_CALLBACK_ID,
	PITCH_REJECT_REASON_ACTION_ID,
	PITCH_REJECT_REASON_BLOCK_ID,
	PITCH_SUBMIT_FIELDS,
	PITCH_SUBMIT_MODAL_CALLBACK_ID,
	derivePitchPageUrl,
	formatEstimateAndPlan,
	formatStructuredPitchText,
	MAX_MODAL_METADATA,
	MAX_PITCH_DEMO,
	MAX_PITCH_NAME,
	parsePitchActionValue,
	type BomItem,
	type PitchSubmitModalMetadata,
	type StructuredPitchFields
} from '../pitches/blocks.ts';
import { PITCH_MESSAGES, type PitchReviewProblem } from '../pitches/messages.ts';
import { PitchService, type PitchSlackClient } from '../pitches/service.ts';
import { parsePitchHours, PITCH_HOURS_PROBLEM } from '../../pitchPlan.ts';
import {
	createProjectFromApprovedPitch,
	PrismaPitchStore,
	type PitchStore
} from '../pitches/store.ts';
import { pitchVersion } from '../pitches/version.ts';
import { PrismaRoleStore, type RoleStore } from '../roles.ts';
import {
	formatLeaderboardBlocks,
	formatLeaderboardMessage,
	formatPublicStatsMessage,
	getApprovedHoursLeaderboard,
	getPublicReviewTimeStats,
	type SlackBlock
} from '../publicApi.ts';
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
	pitchService?: PitchService;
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

export function getPitchService(): PitchService {
	if (!globalForSlack.pitchService) {
		globalForSlack.pitchService = new PitchService(
			new PrismaPitchStore(),
			getStaffRoles(),
			getSlackWebClient() as unknown as PitchSlackClient,
			{
				reviewChannelId: SLACK_PITCH_REVIEW_CHANNEL_ID,
				workspaceUrl: SLACK_WORKSPACE_URL,
				pitchPageUrl: derivePitchPageUrl(DOCS_URL),
				onApproved: createProjectFromApprovedPitch
			}
		);
	}
	return globalForSlack.pitchService;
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
		pitchesChannelId?: string;
		service?: TicketService;
		pitchService?: PitchService;
		roles?: RoleStore;
	} = {}
): Promise<boolean> {
	if (isDuplicateEvent(eventId)) return false;

	const ticketsChannelId = deps.ticketsChannelId ?? SLACK_TICKETS_CHANNEL_ID;
	if (ticketsChannelId && msg.channel === ticketsChannelId) {
		return relayTicketThreadReply(msg, ticketsChannelId, deps.service);
	}

	const pitchesChannelId = deps.pitchesChannelId ?? SLACK_PITCHES_CHANNEL_ID;
	if (pitchesChannelId && msg.channel === pitchesChannelId) {
		return handlePitchChannelMessage(msg, deps.pitchService, deps.roles);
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

/**
 * In `#unenshittify-pitches`, pitches come from the modal button. If posting isn't locked
 * in Slack yet, stray top-level messages from non-staff get a gentle ephemeral nudge.
 */
async function handlePitchChannelMessage(
	msg: SlackMessageEventPayload,
	pitchService?: PitchService,
	roles?: RoleStore
): Promise<boolean> {
	if (msg.type && msg.type !== 'message') return false;
	if (!msg.channel) return false;
	if (msg.bot_id) return false;
	if (msg.thread_ts) return false;
	if (!msg.user || !msg.ts) return false;
	if (msg.subtype && msg.subtype !== 'file_share') return false;
	if (containsBroadcastMention(msg.text)) return false;

	const store = roles ?? getStaffRoles();
	if ((await store.hasPitchReviewAccess(msg.user)) || (await store.hasSupportAccess(msg.user))) {
		return false;
	}
	if (startsWithStaffSkipPrefix(msg.text)) {
		return false;
	}

	const service = pitchService ?? getPitchService();
	await service.sendEphemeralNotice({
		channelId: msg.channel,
		userId: msg.user,
		text: PITCH_MESSAGES.useSubmitButton
	});
	return false;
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

export async function handlePitchButtonAction(
	input: {
		actionId: string;
		value?: string;
		actorSlackId: string;
		triggerId?: string;
		originChannelId?: string;
	},
	deps: {
		pitches?: PitchStore;
		service?: PitchService;
	} = {}
): Promise<void> {
	const service = deps.service ?? getPitchService();

	if (input.actionId === PITCH_ACTION_IDS.OPEN_SUBMIT_MODAL) {
		if (!input.triggerId) return;
		const channelId = input.originChannelId || SLACK_PITCHES_CHANNEL_ID || '';
		await service.openSubmitModal({ triggerId: input.triggerId, channelId });
		return;
	}

	const target = parsePitchActionValue(input.value);
	if (!target) return;
	const { pitchId, seenVersion } = target;

	const pitches = deps.pitches ?? new PrismaPitchStore();

	const pitch = await pitches.findById(pitchId);
	if (!pitch) return;

	const originChannelId = input.originChannelId || pitch.channelId;
	const inPublicThread = originChannelId === pitch.channelId;

	if (input.actionId === PITCH_ACTION_IDS.EDIT) {
		if (pitch.slackUserId !== input.actorSlackId) {
			await service.sendEphemeralNotice({
				channelId: originChannelId,
				userId: input.actorSlackId,
				threadTs: inPublicThread ? pitch.threadTs : undefined,
				text: PITCH_MESSAGES.unauthorizedPitchEdit
			});
			return;
		}
		if (pitch.status === 'approved') {
			await service.sendEphemeralNotice({
				channelId: originChannelId,
				userId: input.actorSlackId,
				threadTs: inPublicThread ? pitch.threadTs : undefined,
				text: PITCH_MESSAGES.cannotEditApprovedPitch
			});
			return;
		}
		if (!input.triggerId) return;
		if (!(await service.openEditModal({ pitchId, triggerId: input.triggerId }))) {
			await service.sendEphemeralNotice({
				channelId: originChannelId,
				userId: input.actorSlackId,
				threadTs: inPublicThread ? pitch.threadTs : undefined,
				text: PITCH_MESSAGES.cannotOpenEditForm(service.editUrl(pitchId))
			});
		}
		return;
	}

	if (input.actionId === PITCH_ACTION_IDS.DELETE) {
		if (!(await service.canDeletePitch(pitch, input.actorSlackId))) {
			await service.sendEphemeralNotice({
				channelId: originChannelId,
				userId: input.actorSlackId,
				threadTs: inPublicThread ? pitch.threadTs : undefined,
				text: PITCH_MESSAGES.unauthorizedPitchDelete
			});
			return;
		}
		if (pitch.status !== 'pending') {
			await service.sendEphemeralNotice({
				channelId: originChannelId,
				userId: input.actorSlackId,
				threadTs: inPublicThread ? pitch.threadTs : undefined,
				text: PITCH_MESSAGES.cannotDeleteDecidedPitch
			});
			return;
		}
		const res = await service.deletePitch({ pitchId, actorSlackId: input.actorSlackId });
		if (!res.ok) {
			await service.sendEphemeralNotice({
				channelId: originChannelId,
				userId: input.actorSlackId,
				threadTs: inPublicThread ? pitch.threadTs : undefined,
				text: PITCH_MESSAGES.ownerActionProblem(res.reason)
			});
		}
		return;
	}

	if (!(await service.canReviewPitch(input.actorSlackId))) {
		await service.sendEphemeralNotice({
			channelId: originChannelId,
			userId: input.actorSlackId,
			threadTs: inPublicThread ? pitch.threadTs : undefined,
			text: PITCH_MESSAGES.unauthorizedPitchAction
		});
		return;
	}

	if (pitch.slackUserId === input.actorSlackId) {
		await service.sendEphemeralNotice({
			channelId: originChannelId,
			userId: input.actorSlackId,
			threadTs: inPublicThread ? pitch.threadTs : undefined,
			text: PITCH_MESSAGES.cannotReviewOwnPitch
		});
		return;
	}

	const refused = async (reason: PitchReviewProblem) => {
		// the card they pressed was out of date, so draw it again
		if (reason === 'changed') await service.refreshCards(pitchId);
		await service.sendEphemeralNotice({
			channelId: originChannelId,
			userId: input.actorSlackId,
			threadTs: inPublicThread ? pitch.threadTs : undefined,
			text: PITCH_MESSAGES.reviewProblem(reason)
		});
	};

	if (input.actionId === PITCH_ACTION_IDS.APPROVE) {
		const res = await service.approvePitch({
			pitchId,
			actorSlackId: input.actorSlackId,
			seenVersion
		});
		if (!res.ok) await refused(res.reason);
		return;
	}

	if (input.actionId === PITCH_ACTION_IDS.REOPEN) {
		const res = await service.reopenPitch({
			pitchId,
			actorSlackId: input.actorSlackId,
			seenVersion
		});
		if (!res.ok) await refused(res.reason);
		return;
	}

	if (input.actionId === PITCH_ACTION_IDS.REJECT) {
		if (!input.triggerId) return;
		if (seenVersion && seenVersion !== pitchVersion(pitch)) {
			await refused('changed');
			return;
		}
		await service.openRejectModal({
			pitchId,
			triggerId: input.triggerId,
			originChannelId,
			seenVersion
		});
	}
}

/**
 * saves what someone sent from the slack form. the form is already closed by then, so when it
 * doesnt work wipey says so and gives them their text back
 */
export async function savePitchFromModal(
	input: {
		channelId: string;
		editPitchId?: number;
		fields: StructuredPitchFields;
		actorSlackId: string;
	},
	deps: { service?: PitchService } = {}
): Promise<boolean> {
	const service = deps.service ?? getPitchService();
	let problem: string = PITCH_MESSAGES.pitchNotPosted;
	try {
		if (input.editPitchId) {
			const res = await service.editStructuredPitch({
				pitchId: input.editPitchId,
				actorSlackId: input.actorSlackId,
				fields: input.fields
			});
			if (res.ok) return true;
			problem = PITCH_MESSAGES.ownerActionProblem(res.reason);
		} else {
			const pitch = await service.createStructuredPitch({
				slackUserId: input.actorSlackId,
				channelId: input.channelId,
				fields: input.fields
			});
			if (pitch) return true;
		}
	} catch (error) {
		console.error('Failed to save a pitch from the slack form:', error);
	}
	await service.notifyPerson({
		channelId: input.channelId,
		userId: input.actorSlackId,
		text: PITCH_MESSAGES.pitchNotSaved(problem, formatStructuredPitchText(input.fields))
	});
	return false;
}

export interface PitchSubmitModalInput {
	privateMetadata?: string;
	values?: Record<
		string,
		| Record<
				string,
				{ value?: string | null; selected_option?: { value?: string | null } | null } | undefined
		  >
		| undefined
	>;
}

function readBomInputsFromValues(values?: PitchSubmitModalInput['values']): {
	item: string;
	priceRaw: string;
} {
	let item = '';
	let priceRaw = '';
	if (!values) return { item, priceRaw };
	for (const [blockId, blockVal] of Object.entries(values)) {
		if (!blockVal) continue;
		if (blockId.startsWith(PITCH_SUBMIT_FIELDS.BOM_ITEM.blockIdPrefix)) {
			item = (blockVal[PITCH_SUBMIT_FIELDS.BOM_ITEM.actionId]?.value ?? '').trim();
		} else if (blockId.startsWith(PITCH_SUBMIT_FIELDS.BOM_PRICE.blockIdPrefix)) {
			priceRaw = (blockVal[PITCH_SUBMIT_FIELDS.BOM_PRICE.actionId]?.value ?? '').trim();
		}
	}
	return { item, priceRaw };
}

function parseBomMetadata(
	raw?: string,
	fallbackChannelId?: string
): PitchSubmitModalMetadata | null {
	let parsed: Partial<PitchSubmitModalMetadata> = {};
	try {
		parsed = JSON.parse(raw ?? '{}');
	} catch {
		return null;
	}
	const channelId = parsed.channelId || fallbackChannelId || '';
	if (!channelId) return null;
	const kind = parsed.kind === 'hardware' || parsed.kind === 'software' ? parsed.kind : undefined;
	const bom: BomItem[] = Array.isArray(parsed.bom)
		? parsed.bom.filter(
				(r): r is BomItem =>
					Boolean(r) &&
					typeof r.item === 'string' &&
					typeof r.price === 'number' &&
					Number.isFinite(r.price) &&
					r.price >= 0
			)
		: [];
	const bomSeq = Number.isInteger(parsed.bomSeq) ? (parsed.bomSeq as number) : 0;
	const editPitchId =
		typeof parsed.editPitchId === 'number' && Number.isInteger(parsed.editPitchId)
			? parsed.editPitchId
			: undefined;
	const lockedName = typeof parsed.lockedName === 'string' ? parsed.lockedName : undefined;
	return {
		channelId,
		...(editPitchId ? { editPitchId } : {}),
		...(lockedName ? { lockedName } : {}),
		kind,
		bom,
		bomSeq
	};
}

export function applyBomAddAction(
	metadata: PitchSubmitModalMetadata,
	values?: PitchSubmitModalInput['values']
): PitchSubmitModalMetadata {
	const bom = [...(metadata.bom ?? [])];
	const bomSeq = metadata.bomSeq ?? 0;
	const { item, priceRaw } = readBomInputsFromValues(values);
	if (!item) {
		return { ...metadata, bom, bomSeq, bomError: 'Enter a BOM item name before clicking Add.' };
	}
	const price = Number.parseFloat(priceRaw);
	if (!priceRaw || !Number.isFinite(price) || price < 0) {
		return { ...metadata, bom, bomSeq, bomError: 'Enter a valid price in USD (e.g. 12.50).' };
	}
	if (bom.length >= MAX_BOM_ROWS) {
		return { ...metadata, bom, bomSeq, bomError: `Maximum of ${MAX_BOM_ROWS} BOM rows reached.` };
	}
	const nextBom = [...bom, { item: item.slice(0, 80), price: Math.round(price * 100) / 100 }];
	if (
		JSON.stringify({ ...metadata, bom: nextBom, bomSeq: bomSeq + 1 }).length >
		MAX_MODAL_METADATA - 100
	) {
		return { ...metadata, bom, bomSeq, bomError: 'BOM list is full for this Slack modal.' };
	}
	return { ...metadata, kind: 'hardware', bom: nextBom, bomSeq: bomSeq + 1 };
}

export function parsePitchSubmitModalInput(
	input: PitchSubmitModalInput,
	fallbackChannelId?: string
):
	| { ok: true; channelId: string; editPitchId?: number; fields: StructuredPitchFields }
	| { ok: false; blockErrors: Record<string, string> }
	| { ok: false; ignored: true } {
	const metadata = parseBomMetadata(input.privateMetadata, fallbackChannelId);
	if (!metadata) return { ok: false, ignored: true };

	const getText = (field: { blockId: string; actionId: string }) =>
		(input.values?.[field.blockId]?.[field.actionId]?.value ?? '').trim();

	const projectName = metadata.lockedName ?? getText(PITCH_SUBMIT_FIELDS.PROJECT_NAME);
	const rawKind =
		input.values?.[PITCH_SUBMIT_FIELDS.KIND.blockId]?.[PITCH_SUBMIT_FIELDS.KIND.actionId]
			?.selected_option?.value ??
		metadata.kind ??
		'';
	const replacesWhat = getText(PITCH_SUBMIT_FIELDS.REPLACES);
	const scopeSummary = getText(PITCH_SUBMIT_FIELDS.SCOPE);
	const hours = parsePitchHours(getText(PITCH_SUBMIT_FIELDS.HOURS));
	const demo = getText(PITCH_SUBMIT_FIELDS.DEMO);
	const extraLinks = getText(PITCH_SUBMIT_FIELDS.LINKS) || null;

	const blockErrors: Record<string, string> = {};
	if (!projectName) {
		blockErrors[PITCH_SUBMIT_FIELDS.PROJECT_NAME.blockId] = 'Please enter a project name.';
	}
	if (rawKind !== 'software' && rawKind !== 'hardware') {
		blockErrors[PITCH_SUBMIT_FIELDS.KIND.blockId] = 'Please choose software or hardware.';
	}
	if (replacesWhat.length < 10) {
		blockErrors[PITCH_SUBMIT_FIELDS.REPLACES.blockId] =
			'Please explain what it replaces and how it got worse (at least 10 characters).';
	}
	if (scopeSummary.length < 20) {
		blockErrors[PITCH_SUBMIT_FIELDS.SCOPE.blockId] =
			"Please describe what you're building and why it's Tier 4 (at least 20 characters).";
	}
	if (!hours) {
		blockErrors[PITCH_SUBMIT_FIELDS.HOURS.blockId] = `Please ${PITCH_HOURS_PROBLEM}`;
	}

	const bom: BomItem[] = [...(metadata.bom ?? [])];
	if (rawKind === 'hardware') {
		const pending = readBomInputsFromValues(input.values);
		if (pending.item || pending.priceRaw) {
			const price = Number.parseFloat(pending.priceRaw);
			if (pending.item && Number.isFinite(price) && price >= 0 && bom.length < MAX_BOM_ROWS) {
				bom.push({ item: pending.item.slice(0, 80), price: Math.round(price * 100) / 100 });
			}
		}
	}

	if (rawKind === 'software' && !demo) {
		blockErrors[PITCH_SUBMIT_FIELDS.DEMO.blockId] = 'Please explain how you will demo it.';
	}

	if (!hours || Object.keys(blockErrors).length > 0) {
		return { ok: false, blockErrors };
	}

	const kind = rawKind as ProjectKind;
	return {
		ok: true,
		channelId: metadata.channelId,
		...(metadata.editPitchId ? { editPitchId: metadata.editPitchId } : {}),
		fields: {
			projectName: projectName.slice(0, MAX_PITCH_NAME),
			kind,
			replacesWhat: replacesWhat.slice(0, 1000),
			scopeSummary: scopeSummary.slice(0, 1500),
			estimateAndPlan: formatEstimateAndPlan({
				hours,
				kind,
				demo: demo.slice(0, MAX_PITCH_DEMO),
				bom
			}),
			extraLinks: extraLinks ? extraLinks.slice(0, 500) : null
		}
	};
}

export interface PitchRejectModalInput {
	privateMetadata?: string;
	actorSlackId: string;
	values?: Record<string, Record<string, { value?: string | null } | undefined> | undefined>;
}

export async function parsePitchRejectModalInput(
	input: PitchRejectModalInput,
	deps: { service?: PitchService } = {}
): Promise<
	| { ok: true; pitchId: number; reason: string; seenVersion?: string }
	| { ok: false; blockError: Record<string, string> }
	| { ok: false; ignored: true }
> {
	let metadata: { pitchId?: number; originChannelId?: string; seenVersion?: string } = {};
	try {
		metadata = JSON.parse(input.privateMetadata ?? '{}');
	} catch {
		return { ok: false, ignored: true };
	}
	const pitchId = Number(metadata.pitchId);
	if (!Number.isFinite(pitchId)) return { ok: false, ignored: true };

	const service = deps.service ?? getPitchService();
	if (!(await service.canReviewPitch(input.actorSlackId))) {
		return {
			ok: false,
			blockError: {
				[PITCH_REJECT_REASON_BLOCK_ID]: PITCH_MESSAGES.unauthorizedPitchAction
			}
		};
	}

	const rawReason =
		input.values?.[PITCH_REJECT_REASON_BLOCK_ID]?.[PITCH_REJECT_REASON_ACTION_ID]?.value ?? '';
	const reason = rawReason.trim();
	if (!reason) {
		return {
			ok: false,
			blockError: {
				[PITCH_REJECT_REASON_BLOCK_ID]: PITCH_MESSAGES.missingRejectionReason
			}
		};
	}

	return {
		ok: true,
		pitchId,
		reason,
		...(metadata.seenVersion ? { seenVersion: metadata.seenVersion } : {})
	};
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
	if (!SLACK_HELP_CHANNEL_ID && !SLACK_PITCHES_CHANNEL_ID) {
		console.warn(
			'SLACK_APP_TOKEN is set, but neither SLACK_HELP_CHANNEL_ID nor SLACK_PITCHES_CHANNEL_ID is set; skipping Socket Mode.'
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

		for (const actionId of [
			PITCH_ACTION_IDS.OPEN_SUBMIT_MODAL,
			PITCH_ACTION_IDS.EDIT,
			PITCH_ACTION_IDS.DELETE,
			PITCH_ACTION_IDS.APPROVE,
			PITCH_ACTION_IDS.REJECT,
			PITCH_ACTION_IDS.REOPEN
		]) {
			app.action(actionId, async ({ ack, action, body }) => {
				await ack();
				const button = action as { value?: string };
				const actionBody = body as {
					trigger_id?: string;
					channel?: { id?: string };
					user: { id: string };
				};
				await handlePitchButtonAction({
					actionId,
					value: button.value,
					actorSlackId: actionBody.user.id,
					triggerId: actionBody.trigger_id,
					originChannelId: actionBody.channel?.id
				});
			});
		}

		// Live-switch Software (demo plan) <-> Hardware (interactive BOM table) inside the submit modal
		app.action(PITCH_SUBMIT_FIELDS.KIND.actionId, async ({ ack, action, body }) => {
			await ack();
			const viewBody = body as { view?: { id?: string; private_metadata?: string } };
			const viewId = viewBody.view?.id;
			const meta = parseBomMetadata(viewBody.view?.private_metadata, SLACK_PITCHES_CHANNEL_ID);
			const selected = (action as { selected_option?: { value?: string } }).selected_option?.value;
			if (!viewId || !meta || (selected !== 'software' && selected !== 'hardware')) return;
			await getPitchService().updateSubmitModal({
				viewId,
				metadata: { ...meta, kind: selected, bomError: undefined }
			});
		});

		app.action(PITCH_ACTION_IDS.BOM_ADD_ROW, async ({ ack, body }) => {
			await ack();
			const viewBody = body as {
				view?: {
					id?: string;
					private_metadata?: string;
					state?: { values?: PitchSubmitModalInput['values'] };
				};
			};
			const viewId = viewBody.view?.id;
			const meta = parseBomMetadata(viewBody.view?.private_metadata, SLACK_PITCHES_CHANNEL_ID);
			if (!viewId || !meta) return;
			await getPitchService().updateSubmitModal({
				viewId,
				metadata: applyBomAddAction(meta, viewBody.view?.state?.values)
			});
		});

		app.action(PITCH_ACTION_IDS.BOM_REMOVE_LAST, async ({ ack, body }) => {
			await ack();
			const viewBody = body as { view?: { id?: string; private_metadata?: string } };
			const viewId = viewBody.view?.id;
			const meta = parseBomMetadata(viewBody.view?.private_metadata, SLACK_PITCHES_CHANNEL_ID);
			if (!viewId || !meta) return;
			const bom = (meta.bom ?? []).slice(0, -1);
			await getPitchService().updateSubmitModal({
				viewId,
				metadata: { ...meta, kind: 'hardware', bom, bomError: undefined }
			});
		});

		app.action('pitch_open_website', async ({ ack }) => {
			await ack();
		});

		app.action(PITCH_ACTION_IDS.BOM_REMOVE_AT, async ({ ack, action, body }) => {
			await ack();
			const viewBody = body as { view?: { id?: string; private_metadata?: string } };
			const viewId = viewBody.view?.id;
			const meta = parseBomMetadata(viewBody.view?.private_metadata, SLACK_PITCHES_CHANNEL_ID);
			const rawIdx = (action as { selected_option?: { value?: string } }).selected_option?.value;
			const idx = Number.parseInt(rawIdx ?? '', 10);
			if (!viewId || !meta || !Number.isInteger(idx)) return;
			const bom = (meta.bom ?? []).filter((_, i) => i !== idx);
			await getPitchService().updateSubmitModal({
				viewId,
				metadata: {
					...meta,
					kind: 'hardware',
					bom,
					bomSeq: (meta.bomSeq ?? 0) + 1,
					bomError: undefined
				}
			});
		});

		app.view(PITCH_SUBMIT_MODAL_CALLBACK_ID, async ({ ack, body, view }) => {
			const parsed = parsePitchSubmitModalInput(
				{
					privateMetadata: view.private_metadata,
					values: view.state.values
				},
				SLACK_PITCHES_CHANNEL_ID
			);
			if (!parsed.ok) {
				if ('blockErrors' in parsed) {
					await ack({ response_action: 'errors', errors: parsed.blockErrors });
					return;
				}
				await ack();
				return;
			}
			await ack();
			await savePitchFromModal({ ...parsed, actorSlackId: body.user.id });
		});

		app.view(PITCH_REJECT_MODAL_CALLBACK_ID, async ({ ack, body, view }) => {
			const parsed = await parsePitchRejectModalInput({
				privateMetadata: view.private_metadata,
				actorSlackId: body.user.id,
				values: view.state.values
			});
			if (!parsed.ok) {
				if ('blockError' in parsed) {
					await ack({ response_action: 'errors', errors: parsed.blockError });
					return;
				}
				await ack();
				return;
			}
			await ack();
			const res = await getPitchService().rejectPitch({
				pitchId: parsed.pitchId,
				actorSlackId: body.user.id,
				reason: parsed.reason,
				seenVersion: parsed.seenVersion
			});
			if (!res.ok) {
				if (res.reason === 'changed') await getPitchService().refreshCards(parsed.pitchId);
				let originChannelId = SLACK_PITCH_REVIEW_CHANNEL_ID || SLACK_PITCHES_CHANNEL_ID || '';
				try {
					const meta = JSON.parse(view.private_metadata || '{}') as { originChannelId?: string };
					if (meta.originChannelId) originChannelId = meta.originChannelId;
				} catch {
					// use fallback channel
				}
				if (originChannelId) {
					await getPitchService().sendEphemeralNotice({
						channelId: originChannelId,
						userId: body.user.id,
						text: PITCH_MESSAGES.reviewProblem(res.reason)
					});
				}
			}
		});

		app.command('/wipey', async ({ ack, command, respond }) => {
			await ack();
			const reply = await handleWipeyCommand(command.text ?? '');
			await respond(reply);
		});

		await app.init();
		await app.start();
		globalForSlack.slackBoltApp = app;
		console.log('Wipey Slack bot connected via Socket Mode');
		// look the staff channel up once now, so a missing scope or invite shows in the log right away
		void getStaffChannel().warm();
		if (SLACK_PITCHES_CHANNEL_ID) {
			void getPitchService().ensureLauncherMessage(SLACK_PITCHES_CHANNEL_ID);
		}
	} catch (error) {
		globalForSlack.slackSocketStarted = false;
		console.error('Failed to start Slack Socket Mode:', error);
	}
}

/** handles `/wipey <subcommand>` slash commands via Bolt Socket Mode */
export async function handleWipeyCommand(
	rawText: string,
	deps: {
		getStats?: typeof getPublicReviewTimeStats;
		getLeaderboard?: typeof getApprovedHoursLeaderboard;
	} = {}
): Promise<{
	response_type: 'ephemeral';
	text: string;
	blocks?: SlackBlock[];
}> {
	const sub = rawText.trim().toLowerCase();
	if (sub === 'stats') {
		try {
			const stats = await (deps.getStats ?? getPublicReviewTimeStats)();
			const text = formatPublicStatsMessage(stats);
			return {
				response_type: 'ephemeral',
				text,
				blocks: [{ type: 'section', text: { type: 'mrkdwn', text } }]
			};
		} catch (err) {
			console.error('Failed to load /wipey stats:', err);
			return {
				response_type: 'ephemeral',
				text: "couldn't load stats right now, try again in a sec."
			};
		}
	}
	if (sub === 'leaderboard') {
		try {
			const board = await (deps.getLeaderboard ?? getApprovedHoursLeaderboard)(10);
			return {
				response_type: 'ephemeral',
				text: formatLeaderboardMessage(board),
				blocks: formatLeaderboardBlocks(board)
			};
		} catch (err) {
			console.error('Failed to load /wipey leaderboard:', err);
			return {
				response_type: 'ephemeral',
				text: "couldn't load the leaderboard right now, try again in a sec."
			};
		}
	}
	return {
		response_type: 'ephemeral',
		text: 'usage: `/wipey stats` or `/wipey leaderboard`'
	};
}

/** closes the socket mode connection, so the process can exit when the site shuts down */
export async function stopSlackSocketMode(): Promise<void> {
	const app = globalForSlack.slackBoltApp;
	globalForSlack.slackBoltApp = undefined;
	globalForSlack.slackSocketStarted = false;
	await app?.stop();
}
