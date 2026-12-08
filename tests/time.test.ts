import { describe, expect, it } from 'vitest';
import { formatDuration } from '../src/lib/time.ts';

describe('formatDuration', () => {
	it('shows whole hours and minutes', () => {
		expect(formatDuration(0)).toBe('0m');
		expect(formatDuration(59)).toBe('0m');
		expect(formatDuration(60)).toBe('1m');
		expect(formatDuration(3599)).toBe('59m');
		expect(formatDuration(3600)).toBe('1h');
		expect(formatDuration(5400)).toBe('1h 30m');
		expect(formatDuration(7260)).toBe('2h 1m');
	});

	it('never goes below zero or shows NaN', () => {
		expect(formatDuration(-5)).toBe('0m');
		expect(formatDuration(Number.NaN)).toBe('0m');
		expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('0m');
	});
});
