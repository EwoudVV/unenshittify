export type ReceiptStampVariant = 'auto' | 'approved' | 'changes' | 'rejected' | 'neutral';

export type ResolvedReceiptStampVariant = Exclude<ReceiptStampVariant, 'auto'>;

export interface ReceiptLine {
	label: string;
	value: string;
	note?: string;
	tone?: 'default' | 'deflation' | 'bonus';
}

const STAMP_PATTERNS: ReadonlyArray<[ResolvedReceiptStampVariant, RegExp]> = [
	['rejected', /\b(reject|rejected|denied|deny|declined|fraud|ineligible)\b/],
	['changes', /\b(return|returned|changes|revision|send\s*back|resubmit|pending)\b/],
	['approved', /\b(approv|approved|paid|shipped|passed|verified)\b/]
];

export function resolveReceiptStampVariant(
	stamp: string,
	variant: ReceiptStampVariant = 'auto'
): ResolvedReceiptStampVariant {
	if (variant !== 'auto') return variant;
	const normalized = stamp.trim().toLowerCase();
	if (!normalized) return 'neutral';
	for (const [tone, pattern] of STAMP_PATTERNS) {
		if (pattern.test(normalized)) return tone;
	}
	return 'neutral';
}
