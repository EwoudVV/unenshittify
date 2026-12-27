import type { Pitch, ProjectKind } from '@prisma/client';
import type { KnownBlock, ModalView } from '@slack/types';
import { buildSlackThreadUrl, sanitizeBroadcastMentions } from '../tickets/blocks.ts';
import { escapeMrkdwn, PITCH_MESSAGES } from './messages.ts';

export const PITCH_ACTION_IDS = {
	OPEN_SUBMIT_MODAL: 'pitch_open_submit_modal',
	BOM_ADD_ROW: 'pitch_bom_add_row',
	BOM_REMOVE_LAST: 'pitch_bom_remove_last',
	BOM_REMOVE_AT: 'pitch_bom_remove_at',
	EDIT: 'pitch_edit',
	DELETE: 'pitch_delete',
	APPROVE: 'pitch_approve',
	REJECT: 'pitch_reject',
	REOPEN: 'pitch_reopen'
} as const;

export const PITCH_SUBMIT_MODAL_CALLBACK_ID = 'pitch_submit_modal';
export const PITCH_SUBMIT_FIELDS = {
	PROJECT_NAME: { blockId: 'pitch_project_name_block', actionId: 'pitch_project_name' },
	KIND: { blockId: 'pitch_kind_block', actionId: 'pitch_kind' },
	REPLACES: { blockId: 'pitch_replaces_block', actionId: 'pitch_replaces' },
	SCOPE: { blockId: 'pitch_scope_block', actionId: 'pitch_scope' },
	HOURS: { blockId: 'pitch_hours_block', actionId: 'pitch_hours' },
	DEMO: { blockId: 'pitch_demo_block', actionId: 'pitch_demo' },
	BOM_ITEM: { blockIdPrefix: 'pitch_bom_item_block_', actionId: 'pitch_bom_item' },
	BOM_PRICE: { blockIdPrefix: 'pitch_bom_price_block_', actionId: 'pitch_bom_price' },
	LINKS: { blockId: 'pitch_links_block', actionId: 'pitch_links' }
} as const;

export const PITCH_REJECT_MODAL_CALLBACK_ID = 'pitch_reject_modal';
export const PITCH_REJECT_REASON_BLOCK_ID = 'rejection_reason_block';
export const PITCH_REJECT_REASON_ACTION_ID = 'rejection_reason';

export const MAX_BOM_ROWS = 35;

export interface BomItem {
	item: string;
	price: number;
}

export interface PitchSubmitModalMetadata {
	channelId: string;
	editPitchId?: number;
	kind?: ProjectKind;
	bom?: BomItem[];
	bomSeq?: number;
	bomError?: string;
}

export interface PitchModalInitialValues {
	projectName?: string;
	replacesWhat?: string;
	scopeSummary?: string;
	hours?: string;
	demo?: string;
	extraLinks?: string;
}

export function parseEstimateParts(raw: string | null | undefined): {
	hours: string;
	demo: string;
	bom: BomItem[];
} {
	if (!raw?.trim()) return { hours: '', demo: '', bom: [] };
	let hours = '';
	let demo = '';
	for (const rawLine of raw.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;
		const hMatch = line.match(/^(?:estimated\s+)?hours\s*:\s*(.+)$/i);
		if (hMatch) {
			hours = hMatch[1].trim();
			continue;
		}
		const dMatch = line.match(/^demo(?:\s+plan)?\s*:\s*(.+)$/i);
		if (dMatch) {
			demo = dMatch[1].trim();
		}
	}
	return { hours, demo, bom: parseBomFromEstimate(raw) };
}

export interface StructuredPitchFields {
	projectName: string;
	kind: ProjectKind;
	replacesWhat: string;
	scopeSummary: string;
	estimateAndPlan: string;
	extraLinks: string | null;
}

export function formatUsd(amount: number): string {
	return `$${amount.toFixed(2).replace(/\.00$/, '')}`;
}

export function formatEstimateAndPlan(input: {
	hours: string;
	kind: ProjectKind;
	demo?: string | null;
	bom?: BomItem[];
}): string {
	const lines = [`Hours: ${input.hours.trim()}`];
	if (input.kind === 'software' && input.demo?.trim()) {
		lines.push(`Demo: ${input.demo.trim()}`);
	}
	if (input.kind === 'hardware' && input.bom && input.bom.length > 0) {
		lines.push('BOM:');
		for (const row of input.bom) {
			lines.push(`${row.item.replace(/\|/g, '/').trim()} | ${formatUsd(row.price)}`);
		}
	}
	return lines.join('\n').slice(0, 2000);
}

export function parseBomFromEstimate(raw: string | null | undefined): BomItem[] {
	if (!raw?.trim()) return [];
	const lines = raw.split(/\r?\n/);
	const rows: BomItem[] = [];
	let inBom = false;
	for (const rawLine of lines) {
		const line = rawLine.trim();
		if (!line) continue;
		const bomHeader = line.match(/^(?:rough\s+)?bom\s*:\s*(.*)$/i);
		if (bomHeader) {
			inBom = true;
			const rest = bomHeader[1].trim();
			if (rest && rest.includes('|')) {
				const parsed = parseSingleBomRow(rest);
				if (parsed) rows.push(parsed);
			}
			continue;
		}
		if (inBom || (line.includes('|') && line.split('|').length >= 2)) {
			const parsed = parseSingleBomRow(line);
			if (parsed) {
				inBom = true;
				rows.push(parsed);
			}
		}
	}
	return rows;
}

function parseSingleBomRow(line: string): BomItem | null {
	const cols = line
		.replace(/^[-*•|]\s*/, '')
		.replace(/\|\s*$/, '')
		.split('|')
		.map((c) => c.trim());
	if (cols.length < 2) return null;
	const item = cols[0];
	const costCol = cols.length >= 3 ? cols[2] : cols[1];
	const numMatch = costCol.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
	if (!item || !numMatch) return null;
	const price = Number.parseFloat(numMatch[1]);
	if (!Number.isFinite(price) || price < 0) return null;
	return { item, price };
}

export function buildBomSlackTableBlock(bom: BomItem[]): KnownBlock {
	const total = bom.reduce((sum, row) => sum + row.price, 0);
	const rows = [
		[
			{ type: 'raw_text', text: 'Item' },
			{ type: 'raw_text', text: 'Est. Cost' }
		],
		...bom.slice(0, MAX_BOM_ROWS).map((row) => [
			{ type: 'raw_text', text: row.item.slice(0, 80) },
			{ type: 'raw_text', text: formatUsd(row.price) }
		]),
		[
			{ type: 'raw_text', text: 'Total (est.)' },
			{ type: 'raw_text', text: formatUsd(total) }
		]
	];
	return {
		type: 'table',
		block_id: 'pitch_bom_table',
		column_settings: [{ align: 'left' }, { align: 'right' }],
		rows
	} as unknown as KnownBlock;
}

export function formatStructuredPitchText(fields: StructuredPitchFields): string {
	const parts = [
		`${fields.projectName} (${fields.kind})`,
		`What it replaces & how it got worse:\n${fields.replacesWhat}`,
		`What they're building & why it's Tier 4:\n${fields.scopeSummary}`,
		`Plan:\n${fields.estimateAndPlan}`
	];
	if (fields.extraLinks) {
		parts.push(`Extra links / notes:\n${fields.extraLinks}`);
	}
	return sanitizeBroadcastMentions(parts.join('\n\n')).slice(0, 4000);
}

export function hasStructuredPitchFields(
	pitch: Pick<Pitch, 'projectName' | 'replacesWhat' | 'scopeSummary' | 'estimateAndPlan'>
): boolean {
	return Boolean(
		pitch.projectName || pitch.replacesWhat || pitch.scopeSummary || pitch.estimateAndPlan
	);
}

function buildPitchActionElements(pitch: Pitch) {
	const value = String(pitch.id);
	if (pitch.status === 'approved') {
		return [
			{
				type: 'button' as const,
				text: { type: 'plain_text' as const, text: 'Reject', emoji: true },
				style: 'danger' as const,
				action_id: PITCH_ACTION_IDS.REJECT,
				value
			},
			{
				type: 'button' as const,
				text: { type: 'plain_text' as const, text: 'Move to Pending', emoji: true },
				action_id: PITCH_ACTION_IDS.REOPEN,
				value
			}
		];
	}
	if (pitch.status === 'rejected') {
		return [
			{
				type: 'button' as const,
				text: { type: 'plain_text' as const, text: 'Approve', emoji: true },
				style: 'primary' as const,
				action_id: PITCH_ACTION_IDS.APPROVE,
				value
			},
			{
				type: 'button' as const,
				text: { type: 'plain_text' as const, text: 'Move to Pending', emoji: true },
				action_id: PITCH_ACTION_IDS.REOPEN,
				value
			}
		];
	}
	return [
		{
			type: 'button' as const,
			text: { type: 'plain_text' as const, text: 'Approve', emoji: true },
			style: 'primary' as const,
			action_id: PITCH_ACTION_IDS.APPROVE,
			value
		},
		{
			type: 'button' as const,
			text: { type: 'plain_text' as const, text: 'Reject', emoji: true },
			style: 'danger' as const,
			action_id: PITCH_ACTION_IDS.REJECT,
			value
		}
	];
}

function statusSummary(pitch: Pitch): string {
	const who = pitch.decidedByName ? ` by ${escapeMrkdwn(pitch.decidedByName)}` : '';
	if (pitch.status === 'approved') {
		return `:white_check_mark: *Approved*${who}`;
	}
	if (pitch.status === 'rejected') {
		return `:x: *Rejected*${who}`;
	}
	return ':thinking_face: *Pending review*';
}

function buildMakerHeaderBlock(pitch: Pitch): KnownBlock {
	const headerElements: Array<
		{ type: 'image'; image_url: string; alt_text: string } | { type: 'mrkdwn'; text: string }
	> = [];

	if (pitch.slackAvatarUrl) {
		headerElements.push({
			type: 'image',
			image_url: pitch.slackAvatarUrl,
			alt_text: pitch.slackDisplayName
		});
	}

	const kindSuffix = pitch.kind ? ` · \`${pitch.kind}\`` : '';
	headerElements.push({
		type: 'mrkdwn',
		text: `*${escapeMrkdwn(pitch.slackDisplayName)}* (<@${pitch.slackUserId}>)${kindSuffix}`
	});

	return {
		type: 'context',
		elements: headerElements
	};
}

function buildPitchBodyBlocks(pitch: Pitch): KnownBlock[] {
	if (!hasStructuredPitchFields(pitch)) {
		return [
			{
				type: 'section',
				text: {
					type: 'mrkdwn',
					text: sanitizeBroadcastMentions(pitch.originalText).slice(0, 2900)
				}
			}
		];
	}

	const blocks: KnownBlock[] = [];
	if (pitch.projectName) {
		blocks.push({
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: `*${escapeMrkdwn(sanitizeBroadcastMentions(pitch.projectName)).slice(0, 200)}*`
			}
		});
	}
	if (pitch.replacesWhat) {
		blocks.push({
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: `*What it replaces & how it got worse*\n${sanitizeBroadcastMentions(pitch.replacesWhat).slice(0, 1200)}`
			}
		});
	}
	if (pitch.scopeSummary) {
		blocks.push({
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: `*What they're building & why it's Tier 4*\n${sanitizeBroadcastMentions(pitch.scopeSummary).slice(0, 1600)}`
			}
		});
	}
	if (pitch.estimateAndPlan) {
		const bom = parseBomFromEstimate(pitch.estimateAndPlan);
		const planText = pitch.estimateAndPlan
			.split(/\r?\n/)
			.filter((line) => {
				const trimmed = line.trim();
				if (!trimmed) return false;
				if (/^(?:rough\s+)?bom\s*:/i.test(trimmed)) return false;
				if (bom.length > 0 && trimmed.includes('|')) return false;
				return true;
			})
			.join('\n')
			.trim();
		if (planText) {
			blocks.push({
				type: 'section',
				text: {
					type: 'mrkdwn',
					text: `*Hours & plan*\n${sanitizeBroadcastMentions(planText).slice(0, 1200)}`
				}
			});
		}
		if (bom.length > 0) {
			blocks.push({
				type: 'context',
				elements: [{ type: 'mrkdwn', text: '*Rough BOM*' }]
			});
			blocks.push(buildBomSlackTableBlock(bom));
		}
	}
	if (pitch.extraLinks) {
		blocks.push({
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: `*Extra links / notes*\n${sanitizeBroadcastMentions(pitch.extraLinks).slice(0, 600)}`
			}
		});
	}
	return blocks;
}

export function derivePitchPageUrl(docsUrl?: string | null): string | null {
	const raw = docsUrl?.trim();
	if (!raw) return null;
	try {
		return new URL('/projects/pitch/new', raw).toString();
	} catch {
		return null;
	}
}

/** Pinned launcher message posted at the top of `#unenshittify-pitches`. */
export function buildPitchLauncherBlocks(pitchPageUrl?: string | null): KnownBlock[] {
	const elements: Array<{
		type: 'button';
		text: { type: 'plain_text'; text: string; emoji: true };
		style?: 'primary';
		action_id: string;
		value?: string;
		url?: string;
	}> = [
		{
			type: 'button',
			text: {
				type: 'plain_text',
				text: 'Submit in Slack',
				emoji: true
			},
			style: 'primary',
			action_id: PITCH_ACTION_IDS.OPEN_SUBMIT_MODAL,
			value: 'open'
		}
	];

	if (pitchPageUrl) {
		elements.push({
			type: 'button',
			text: {
				type: 'plain_text',
				text: 'Submit on Website',
				emoji: true
			},
			action_id: 'pitch_open_website',
			url: pitchPageUrl
		});
	}

	return [
		{
			type: 'header',
			text: {
				type: 'plain_text',
				text: PITCH_MESSAGES.launcherHeader,
				emoji: true
			}
		},
		{
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: PITCH_MESSAGES.launcherBody
			}
		},
		{
			type: 'actions',
			elements
		}
	];
}

export function blocksContainPitchLauncher(blocks: unknown): boolean {
	if (!Array.isArray(blocks)) return false;
	return blocks.some((block) => {
		if (!block || typeof block !== 'object') return false;
		const elements = (block as { elements?: unknown }).elements;
		if (!Array.isArray(elements)) return false;
		return elements.some(
			(el) =>
				Boolean(el) &&
				typeof el === 'object' &&
				(el as { action_id?: unknown }).action_id === PITCH_ACTION_IDS.OPEN_SUBMIT_MODAL
		);
	});
}

export function buildSubmitPitchModal(
	channelId: string,
	state: Partial<PitchSubmitModalMetadata> = {},
	initialValues: PitchModalInitialValues = {}
): ModalView {
	const kind: ProjectKind | undefined =
		state.kind === 'hardware' || state.kind === 'software' ? state.kind : undefined;
	const bom: BomItem[] = Array.isArray(state.bom) ? state.bom : [];
	const bomSeq = Number.isInteger(state.bomSeq) ? (state.bomSeq as number) : 0;
	const isEdit = Boolean(state.editPitchId);
	const metadata: PitchSubmitModalMetadata = {
		channelId,
		...(state.editPitchId ? { editPitchId: state.editPitchId } : {}),
		...(kind ? { kind } : {}),
		bom,
		bomSeq
	};

	const blocks: KnownBlock[] = [
		{
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: isEdit
						? 'Update your pitch details below. Saving updates your card in `#unenshittify-pitches`.'
						: 'Wait until your pitch is *approved* before starting work. Reviewers may follow up in the thread.'
				}
			]
		},
		{
			type: 'input',
			block_id: PITCH_SUBMIT_FIELDS.PROJECT_NAME.blockId,
			optional: false,
			label: {
				type: 'plain_text',
				text: 'Project name',
				emoji: true
			},
			element: {
				type: 'plain_text_input',
				action_id: PITCH_SUBMIT_FIELDS.PROJECT_NAME.actionId,
				max_length: 120,
				...(initialValues.projectName ? { initial_value: initialValues.projectName } : {}),
				placeholder: {
					type: 'plain_text',
					text: 'e.g. Pocket Logic Analyzer'
				}
			}
		},
		{
			type: 'input',
			block_id: PITCH_SUBMIT_FIELDS.KIND.blockId,
			dispatch_action: true,
			optional: false,
			label: {
				type: 'plain_text',
				text: 'Project type',
				emoji: true
			},
			element: {
				type: 'static_select',
				action_id: PITCH_SUBMIT_FIELDS.KIND.actionId,
				placeholder: {
					type: 'plain_text',
					text: 'Choose software or hardware'
				},
				...(kind
					? {
							initial_option: {
								text: {
									type: 'plain_text' as const,
									text: kind === 'hardware' ? 'Hardware' : 'Software',
									emoji: true
								},
								value: kind
							}
						}
					: {}),
				options: [
					{
						text: { type: 'plain_text', text: 'Software', emoji: true },
						value: 'software'
					},
					{
						text: { type: 'plain_text', text: 'Hardware', emoji: true },
						value: 'hardware'
					}
				]
			}
		},
		{
			type: 'input',
			block_id: PITCH_SUBMIT_FIELDS.REPLACES.blockId,
			optional: false,
			label: {
				type: 'plain_text',
				text: 'What does it replace & how did it get worse?',
				emoji: true
			},
			element: {
				type: 'plain_text_input',
				action_id: PITCH_SUBMIT_FIELDS.REPLACES.actionId,
				multiline: true,
				min_length: 10,
				max_length: 1000,
				...(initialValues.replacesWhat ? { initial_value: initialValues.replacesWhat } : {}),
				placeholder: {
					type: 'plain_text',
					text: 'Name the app/product and explain its ads, tracking, paywalls, or lock-in.'
				}
			}
		},
		{
			type: 'input',
			block_id: PITCH_SUBMIT_FIELDS.SCOPE.blockId,
			optional: false,
			label: {
				type: 'plain_text',
				text: "What you're building & why it's Tier 4",
				emoji: true
			},
			element: {
				type: 'plain_text_input',
				action_id: PITCH_SUBMIT_FIELDS.SCOPE.actionId,
				multiline: true,
				min_length: 20,
				max_length: 1500,
				...(initialValues.scopeSummary ? { initial_value: initialValues.scopeSummary } : {}),
				placeholder: {
					type: 'plain_text',
					text: 'Core features, architecture, and how it stays unenshittified (e.g. data export).'
				}
			}
		},
		{
			type: 'input',
			block_id: PITCH_SUBMIT_FIELDS.HOURS.blockId,
			optional: false,
			label: {
				type: 'plain_text',
				text: 'Estimated hours',
				emoji: true
			},
			element: {
				type: 'plain_text_input',
				action_id: PITCH_SUBMIT_FIELDS.HOURS.actionId,
				max_length: 80,
				...(initialValues.hours ? { initial_value: initialValues.hours } : {}),
				placeholder: {
					type: 'plain_text',
					text: 'e.g. ~60h total (or 45h design + 25h build)'
				}
			}
		}
	];

	if (kind === 'software') {
		blocks.push({
			type: 'input',
			block_id: PITCH_SUBMIT_FIELDS.DEMO.blockId,
			optional: false,
			label: {
				type: 'plain_text',
				text: 'How will you demo it?',
				emoji: true
			},
			element: {
				type: 'plain_text_input',
				action_id: PITCH_SUBMIT_FIELDS.DEMO.actionId,
				multiline: true,
				max_length: 800,
				...(initialValues.demo ? { initial_value: initialValues.demo } : {}),
				placeholder: {
					type: 'plain_text',
					text: 'e.g. hosted demo on Nest, desktop release, CLI package, Chrome store...'
				}
			}
		});
	} else if (kind === 'hardware') {
		blocks.push({ type: 'divider' });
		blocks.push({
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: '*Rough BOM* _(add each part and estimated price in USD)_'
			}
		});
		if (bom.length > 0) {
			blocks.push(buildBomSlackTableBlock(bom));
		}
		if (state.bomError) {
			blocks.push({
				type: 'context',
				elements: [{ type: 'mrkdwn', text: `:warning: ${escapeMrkdwn(state.bomError)}` }]
			});
		}
		blocks.push({
			type: 'input',
			block_id: `${PITCH_SUBMIT_FIELDS.BOM_ITEM.blockIdPrefix}${bomSeq}`,
			optional: true,
			label: {
				type: 'plain_text',
				text: 'BOM item',
				emoji: true
			},
			element: {
				type: 'plain_text_input',
				action_id: PITCH_SUBMIT_FIELDS.BOM_ITEM.actionId,
				max_length: 100,
				placeholder: {
					type: 'plain_text',
					text: 'e.g. iCE40UP5K FPGA'
				}
			}
		});
		blocks.push({
			type: 'input',
			block_id: `${PITCH_SUBMIT_FIELDS.BOM_PRICE.blockIdPrefix}${bomSeq}`,
			optional: true,
			label: {
				type: 'plain_text',
				text: 'Price ($)',
				emoji: true
			},
			element: {
				type: 'number_input',
				action_id: PITCH_SUBMIT_FIELDS.BOM_PRICE.actionId,
				is_decimal_allowed: true,
				min_value: '0',
				placeholder: {
					type: 'plain_text',
					text: 'e.g. 12.50'
				}
			} as unknown as Record<string, unknown> as never
		});
		blocks.push({
			type: 'actions',
			block_id: `pitch_bom_actions_${bomSeq}`,
			elements: [
				{
					type: 'button',
					text: { type: 'plain_text', text: 'Add item', emoji: true },
					action_id: PITCH_ACTION_IDS.BOM_ADD_ROW,
					value: 'add'
				},
				...(bom.length > 0
					? [
							{
								type: 'button' as const,
								text: { type: 'plain_text' as const, text: 'Remove last', emoji: true },
								action_id: PITCH_ACTION_IDS.BOM_REMOVE_LAST,
								value: 'remove'
							}
						]
					: []),
				...(bom.length > 1
					? [
							{
								type: 'static_select' as const,
								action_id: PITCH_ACTION_IDS.BOM_REMOVE_AT,
								placeholder: {
									type: 'plain_text' as const,
									text: 'Remove specific row…',
									emoji: true
								},
								options: bom.map((row, idx) => {
									const label = `#${idx + 1} ${row.item} (${formatUsd(row.price)})`;
									return {
										text: {
											type: 'plain_text' as const,
											text: label.length > 75 ? `${label.slice(0, 72)}…` : label
										},
										value: String(idx)
									};
								})
							}
						]
					: [])
			]
		});
		blocks.push({ type: 'divider' });
	}

	blocks.push({
		type: 'input',
		block_id: PITCH_SUBMIT_FIELDS.LINKS.blockId,
		optional: true,
		label: {
			type: 'plain_text',
			text: 'Extra links / notes (optional)',
			emoji: true
		},
		element: {
			type: 'plain_text_input',
			action_id: PITCH_SUBMIT_FIELDS.LINKS.actionId,
			multiline: true,
			max_length: 500,
			...(initialValues.extraLinks ? { initial_value: initialValues.extraLinks } : {}),
			placeholder: {
				type: 'plain_text',
				text: 'Repo, mockups, article showing what got worse, or anything else.'
			}
		}
	});

	return {
		type: 'modal',
		callback_id: PITCH_SUBMIT_MODAL_CALLBACK_ID,
		private_metadata: JSON.stringify(metadata),
		title: {
			type: 'plain_text',
			text: isEdit ? 'Edit Tier 4 Pitch' : 'Submit Tier 4 Pitch',
			emoji: true
		},
		submit: {
			type: 'plain_text',
			text: isEdit ? 'Save Changes' : 'Submit Pitch',
			emoji: true
		},
		close: {
			type: 'plain_text',
			text: 'Cancel',
			emoji: true
		},
		blocks
	};
}

/** Top-level pitch card posted in `#unenshittify-pitches`. Review buttons live in the thread reply. */
export function buildPitchPublicBlocks(
	pitch: Pitch,
	options: { showActions?: boolean } = {}
): KnownBlock[] {
	const structured = hasStructuredPitchFields(pitch);
	const blocks: KnownBlock[] = structured
		? [buildMakerHeaderBlock(pitch), ...buildPitchBodyBlocks(pitch)]
		: [
				{
					type: 'section',
					text: {
						type: 'mrkdwn',
						text: PITCH_MESSAGES.pitchReceived(pitch.slackUserId)
					}
				}
			];

	if (pitch.status !== 'pending') {
		blocks.push({
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: statusSummary(pitch)
				}
			]
		});
	}

	if (pitch.status === 'rejected' && pitch.rejectionReason) {
		blocks.push({
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: `*Reason:* ${escapeMrkdwn(pitch.rejectionReason)}`
			}
		});
	}

	if (options.showActions) {
		blocks.push({
			type: 'actions',
			elements: buildPitchActionElements(pitch)
		});
	}

	return blocks;
}

function buildPitchOwnerActionElements(pitch: Pitch) {
	const value = String(pitch.id);
	const elements: Array<Record<string, unknown>> = [];
	if (pitch.status === 'pending' || pitch.status === 'rejected') {
		elements.push({
			type: 'button',
			text: { type: 'plain_text', text: 'Edit pitch', emoji: true },
			action_id: PITCH_ACTION_IDS.EDIT,
			value
		});
	}
	if (pitch.status === 'pending') {
		elements.push({
			type: 'button',
			text: { type: 'plain_text', text: 'Delete pitch', emoji: true },
			style: 'danger',
			action_id: PITCH_ACTION_IDS.DELETE,
			value,
			confirm: {
				title: { type: 'plain_text', text: 'Delete this pitch?' },
				text: {
					type: 'mrkdwn',
					text: 'If nobody has replied yet, the pitch card will be deleted. If reviewers already commented, it will be marked withdrawn.'
				},
				confirm: { type: 'plain_text', text: 'Delete' },
				deny: { type: 'plain_text', text: 'Cancel' }
			}
		});
	}
	return elements;
}

/** Displayed on the top-level pitch card when a maker deletes a pitch whose thread has replies. */
export function buildWithdrawnPitchBlocks(pitch: Pitch): KnownBlock[] {
	return [
		buildMakerHeaderBlock(pitch),
		...(pitch.projectName
			? [
					{
						type: 'section' as const,
						text: {
							type: 'mrkdwn' as const,
							text: `*${escapeMrkdwn(sanitizeBroadcastMentions(pitch.projectName)).slice(0, 200)}*`
						}
					}
				]
			: []),
		{
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: PITCH_MESSAGES.pitchWithdrawn(pitch.slackUserId)
				}
			]
		}
	];
}

/** Thread reply under a pitch card containing `:wavey:`, optional private review link, and maker edit/delete buttons. */
export function buildPitchThreadReplyBlocks(
	pitch: Pitch,
	options: {
		showOwnerActions?: boolean;
		reviewUrl?: string | null;
	} = {}
): KnownBlock[] {
	const showOwnerActions = options.showOwnerActions ?? true;
	const reviewUrl = options.reviewUrl ?? null;

	const blocks: KnownBlock[] = [
		{
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: PITCH_MESSAGES.pitchReceived(pitch.slackUserId)
			}
		}
	];

	if (reviewUrl) {
		blocks.push({
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: PITCH_MESSAGES.pitchPrivateReviewLink(reviewUrl)
				}
			]
		});
	}

	if (pitch.status !== 'pending') {
		blocks.push({
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: statusSummary(pitch)
				}
			]
		});
	}

	if (pitch.status === 'rejected' && pitch.rejectionReason) {
		blocks.push({
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: `*Reason:* ${escapeMrkdwn(pitch.rejectionReason)}`
			}
		});
	}

	if (showOwnerActions) {
		const ownerElements = buildPitchOwnerActionElements(pitch);
		if (ownerElements.length > 0) {
			blocks.push({
				type: 'actions',
				elements: ownerElements as unknown as never[]
			});
		}
	}

	return blocks;
}

export function buildPitchReviewCardBlocks(pitch: Pitch, workspaceUrl: string): KnownBlock[] {
	const threadUrl = buildSlackThreadUrl(workspaceUrl, pitch.channelId, pitch.threadTs);

	const footerText =
		pitch.status === 'pending'
			? threadUrl
				? `<${threadUrl}|View thread>`
				: null
			: threadUrl
				? `${statusSummary(pitch)} | <${threadUrl}|View thread>`
				: statusSummary(pitch);

	const blocks: KnownBlock[] = [buildMakerHeaderBlock(pitch), ...buildPitchBodyBlocks(pitch)];

	if (footerText) {
		blocks.push({
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: footerText
				}
			]
		});
	}

	if (pitch.status === 'rejected' && pitch.rejectionReason) {
		blocks.push({
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: `*Reason:* ${escapeMrkdwn(pitch.rejectionReason)}`
			}
		});
	}

	blocks.push({
		type: 'actions',
		elements: buildPitchActionElements(pitch)
	});

	return blocks;
}

export function buildRejectPitchModal(pitch: Pitch, originChannelId: string): ModalView {
	return {
		type: 'modal',
		callback_id: PITCH_REJECT_MODAL_CALLBACK_ID,
		private_metadata: JSON.stringify({
			pitchId: pitch.id,
			originChannelId
		}),
		title: {
			type: 'plain_text',
			text: 'Reject Pitch',
			emoji: true
		},
		submit: {
			type: 'plain_text',
			text: 'Reject Pitch',
			emoji: true
		},
		close: {
			type: 'plain_text',
			text: 'Cancel',
			emoji: true
		},
		blocks: [
			{
				type: 'context',
				elements: [
					{
						type: 'mrkdwn',
						text: pitch.projectName
							? `Pitch: *${escapeMrkdwn(pitch.projectName)}* by *${escapeMrkdwn(pitch.slackDisplayName)}* (<@${pitch.slackUserId}>)`
							: `Pitch by *${escapeMrkdwn(pitch.slackDisplayName)}* (<@${pitch.slackUserId}>)`
					}
				]
			},
			{
				type: 'input',
				block_id: PITCH_REJECT_REASON_BLOCK_ID,
				optional: false,
				label: {
					type: 'plain_text',
					text: 'Reason for rejection',
					emoji: true
				},
				element: {
					type: 'plain_text_input',
					action_id: PITCH_REJECT_REASON_ACTION_ID,
					multiline: true,
					min_length: 1,
					max_length: 2000,
					placeholder: {
						type: 'plain_text',
						text: 'Explain why this pitch is being rejected (shared with the maker).'
					}
				}
			}
		]
	};
}
