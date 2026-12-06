import { describe, expect, it } from 'vitest';
import { resolveReceiptStampVariant } from '#ui/receiptStamp.ts';

describe('resolveReceiptStampVariant', () => {
	it('infers review stamp variants automatically from text', () => {
		expect(resolveReceiptStampVariant('APPROVED')).toBe('approved');
		expect(resolveReceiptStampVariant('RETURNED FOR CHANGES')).toBe('changes');
		expect(resolveReceiptStampVariant('Send Back for Revision')).toBe('changes');
		expect(resolveReceiptStampVariant('REJECTED')).toBe('rejected');
		expect(resolveReceiptStampVariant('Denied - fraud')).toBe('rejected');
		expect(resolveReceiptStampVariant('CUSTOM ARCHIVE')).toBe('neutral');
		expect(resolveReceiptStampVariant('')).toBe('neutral');
	});

	it('respects explicit stampVariant overrides', () => {
		expect(resolveReceiptStampVariant('APPROVED', 'rejected')).toBe('rejected');
		expect(resolveReceiptStampVariant('CUSTOM', 'changes')).toBe('changes');
		expect(resolveReceiptStampVariant('CUSTOM', 'approved')).toBe('approved');
	});
});
