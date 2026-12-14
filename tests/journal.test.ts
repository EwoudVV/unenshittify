import { describe, expect, it } from 'vitest';
import {
	countJournalChars,
	countJournalImages,
	isOneDecimalHours,
	requiredJournalImages
} from '../src/lib/journal.ts';

describe('requiredJournalImages', () => {
	it('computes max(2, ceil(2 * sqrt(h)))', () => {
		expect(requiredJournalImages(0.1)).toBe(2);
		expect(requiredJournalImages(1)).toBe(2);
		expect(requiredJournalImages(1.1)).toBe(3);
		expect(requiredJournalImages(2.2)).toBe(3);
		expect(requiredJournalImages(2.3)).toBe(4);
		expect(requiredJournalImages(4)).toBe(4);
		expect(requiredJournalImages(9)).toBe(6);
		expect(requiredJournalImages(16)).toBe(8);
		expect(requiredJournalImages(24)).toBe(10);
	});
});

describe('countJournalChars', () => {
	it('strips formatting, URLs, and images, and counts custom emojis as 1 character', () => {
		const raw =
			'## Built **the** _PCB_ ![board](https://cdn.example.com/a.png) and checked [docs](https://example.com/docs) https://raw.example.com :cat-hmm:';
		// Meaningful text: "Built the PCB and checked docs ☺" -> 32 chars
		expect(countJournalChars(raw)).toBe(32);
	});

	it('counts multiple custom emojis as 1 char each regardless of name length', () => {
		expect(countJournalChars(':a: :very_long_custom_emoji_name_123:')).toBe(3); // "☺ ☺"
	});
});

describe('countJournalImages', () => {
	it('counts markdown and html images', () => {
		const md =
			'![one](https://example.com/1.png) text <img src="https://example.com/2.jpg" alt="two" />';
		expect(countJournalImages(md)).toBe(2);
	});
});

describe('isOneDecimalHours', () => {
	it('accepts integers and 1-decimal numbers, rejects 2+ decimals', () => {
		expect(isOneDecimalHours('0.1')).toBe(true);
		expect(isOneDecimalHours('1')).toBe(true);
		expect(isOneDecimalHours('24.0')).toBe(true);
		expect(isOneDecimalHours('1.25')).toBe(false);
		expect(isOneDecimalHours('0.12')).toBe(false);
		expect(isOneDecimalHours('-1')).toBe(false);
	});
});
