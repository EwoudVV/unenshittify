/** Parses a numeric cell from a BOM.csv (allowing currency symbols, commas, and +/-). */
export function parseBomNumber(raw: string): number | null {
	const trimmed = raw.trim();
	if (!trimmed || trimmed === '-' || /^n\/a$/i.test(trimmed)) return null;
	const match = trimmed.match(/^([$€£])?\s*(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)$/);
	if (!match) return null;
	const num = Number(match[2].replaceAll(',', ''));
	return Number.isFinite(num) ? num : null;
}

/** Returns a boolean mask indicating which columns in a BOM table contain numeric values. */
export function getNumericBomColumns(rows: string[][]): boolean[] {
	if (rows.length < 2) return [];
	const headers = rows[0];
	const body = rows.slice(1);
	return headers.map((_, ci) => {
		let count = 0;
		for (const r of body) {
			const cell = (r[ci] ?? '').trim();
			if (!cell || cell === '-' || /^n\/a$/i.test(cell)) continue;
			if (parseBomNumber(cell) === null) return false;
			count++;
		}
		return count > 0;
	});
}

export interface BomColumnTotal {
	colName: string;
	sum: number;
	rounded: number;
	formatted: string;
	count: number;
}

const BOM_SUMMARY_CELL_RE = /^(?:sub\s*total|grand\s*total|total|sum)\b/i;

/** Returns true if a BOM row appears to be a summary/total row rather than a component. */
export function isBomSummaryRow(row: string[]): boolean {
	return row.some((cell) => BOM_SUMMARY_CELL_RE.test(cell.trim()));
}

/** Sums a numeric column in a parsed BOM.csv table (excluding summary rows) and formats the result. */
export function computeBomColumnTotal(
	rows: string[][],
	colIndex: number,
	numericCols: boolean[]
): BomColumnTotal | null {
	if (!numericCols[colIndex] || rows.length < 2) return null;
	const colName = rows[0][colIndex] || `column ${colIndex + 1}`;
	let sum = 0;
	let count = 0;
	let hasCurrency = false;
	let hasDecimal = false;
	for (const r of rows.slice(1)) {
		if (isBomSummaryRow(r)) continue;
		const raw = (r[colIndex] ?? '').trim();
		const val = parseBomNumber(raw);
		if (val === null) continue;
		if (/^[$€£]/.test(raw)) hasCurrency = true;
		if (raw.includes('.')) hasDecimal = true;
		sum += val;
		count++;
	}
	const rounded = Math.round(sum * 100) / 100;
	const isMoneyHeader = /price|cost|total|amount|usd|\$/i.test(colName);
	const formatted =
		hasCurrency || isMoneyHeader
			? `$${sum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
			: hasDecimal
				? sum.toLocaleString('en-US', { maximumFractionDigits: 4 })
				: sum.toLocaleString('en-US');
	return { colName, sum, rounded, formatted, count };
}
