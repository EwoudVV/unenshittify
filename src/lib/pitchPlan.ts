// the plan part of a tier 4 pitch: hours, then a demo plan (software) or a rough bom (hardware).
// its saved as one text, so the slack cards, the edit forms and the review page all read it here

export interface BomItem {
	item: string;
	price: number;
}

export interface PitchPlan {
	hours: string;
	demo: string;
	bom: BomItem[];
	/** lines that arent hours, demo or a bom row */
	notes: string;
}

export const MAX_BOM_ROWS = 35;
/** the same limit projects have, since an approved pitch becomes one */
export const MAX_PITCH_NAME = 80;
export const MAX_PITCH_HOURS = 80;
export const MAX_PITCH_DEMO = 800;

export function formatUsd(amount: number): string {
	return `$${amount.toFixed(2).replace(/\.00$/, '')}`;
}

export function formatEstimateAndPlan(input: {
	hours: string;
	kind: 'software' | 'hardware';
	demo?: string | null;
	bom?: BomItem[];
}): string {
	const lines = [`Hours: ${oneLine(input.hours).slice(0, MAX_PITCH_HOURS)}`];
	const demo = input.demo?.trim().slice(0, MAX_PITCH_DEMO);
	if (input.kind === 'software' && demo) lines.push(`Demo: ${demo}`);
	if (input.kind === 'hardware' && input.bom && input.bom.length > 0) {
		lines.push('BOM:');
		for (const row of input.bom.slice(0, MAX_BOM_ROWS)) {
			lines.push(`${oneLine(row.item.replace(/\|/g, '/'))} | ${formatUsd(row.price)}`);
		}
	}
	return lines.join('\n');
}

/**
 * reads a saved plan back. whichever of Demo: or BOM: comes first owns everything after it, so a
 * demo plan can have more lines, a | or even the word BOM: in it without losing anything
 */
export function parsePitchPlan(raw: string | null | undefined): PitchPlan {
	const plan: PitchPlan = { hours: '', demo: '', bom: [], notes: '' };
	if (!raw?.trim()) return plan;
	const notes: string[] = [];
	const lines = raw.split(/\r?\n/);
	let inBom = false;
	for (const [index, rawLine] of lines.entries()) {
		const line = rawLine.trim();
		if (inBom) {
			const row = parseBomRow(line);
			if (row) plan.bom.push(row);
			else if (line) notes.push(line);
			continue;
		}
		if (!line) continue;
		const hours = line.match(/^(?:estimated\s+)?hours\s*:\s*(.+)$/i);
		if (hours && !plan.hours) {
			plan.hours = hours[1].trim();
			continue;
		}
		const demo = line.match(/^demo(?:\s+plan)?\s*:\s*(.*)$/i);
		if (demo) {
			plan.demo = [demo[1], ...lines.slice(index + 1)].join('\n').trim();
			break;
		}
		const bom = line.match(/^(?:rough\s+)?bom\s*:\s*(.*)$/i);
		if (bom) {
			inBom = true;
			const row = parseBomRow(bom[1]);
			if (row) plan.bom.push(row);
			continue;
		}
		notes.push(line);
	}
	plan.notes = notes.join('\n');
	return plan;
}

function parseBomRow(line: string): BomItem | null {
	const cut = line.lastIndexOf('|');
	if (cut < 0) return null;
	const item = line.slice(0, cut).trim();
	const cost = line
		.slice(cut + 1)
		.replace(/,/g, '')
		.match(/\d+(?:\.\d{1,2})?/);
	if (!item || !cost) return null;
	return { item, price: Number.parseFloat(cost[0]) };
}

function oneLine(text: string): string {
	return text.replace(/\s+/g, ' ').trim();
}
