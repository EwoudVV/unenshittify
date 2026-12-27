import { describe, expect, it } from 'vitest';
import {
	formatEstimateAndPlan,
	MAX_BOM_ROWS,
	parsePitchHours,
	parsePitchPlan
} from '../src/lib/pitchPlan.ts';

describe('the plan of a pitch', () => {
	it('keeps a demo plan whole, whatever is in it', () => {
		const demo =
			'web | 2 browsers\n\nHours: open all day\nBOM: none, its software\nDemo: a second one\ncli | $5';
		const saved = formatEstimateAndPlan({ hours: '60h', kind: 'software', demo });
		expect(parsePitchPlan(saved)).toEqual({ hours: '60h', demo, bom: [], notes: '' });
	});

	it('only takes one real amount of hours', () => {
		for (const [typed, saved] of [
			['60', '60h'],
			['~60h', '60h'],
			['60 hours', '60h'],
			['12.50', '12.5h'],
			[' 1000 ', '1000h']
		]) {
			expect(parsePitchHours(typed)).toBe(saved);
		}
		for (const typed of [
			'',
			'-1',
			'0',
			'0h',
			'1001',
			'a lot',
			'60 bananas',
			'45h design + 25h',
			'1e3'
		]) {
			expect(parsePitchHours(typed)).toBeNull();
		}
	});

	it('keeps every row of a long bom', () => {
		const bom = Array.from({ length: MAX_BOM_ROWS }, (_, i) => ({
			item: `${'part '.repeat(14)}${i}`,
			price: i + 0.5
		}));
		const saved = formatEstimateAndPlan({ hours: '45h design + 25h build', kind: 'hardware', bom });
		const plan = parsePitchPlan(saved);
		expect(plan.bom).toEqual(bom);
		expect(plan.hours).toBe('45h design + 25h build');
	});

	it('reads odd part names and big prices back the same', () => {
		const bom = [
			{ item: '-5V regulator', price: 0 },
			{ item: 'Demo: board', price: 1234.5 },
			{ item: '10k resistor, 5%', price: 2 }
		];
		const saved = formatEstimateAndPlan({ hours: '1', kind: 'hardware', bom });
		expect(parsePitchPlan(saved).bom).toEqual(bom);
	});

	it('is empty for nothing', () => {
		expect(parsePitchPlan(null)).toEqual({ hours: '', demo: '', bom: [], notes: '' });
	});
});
