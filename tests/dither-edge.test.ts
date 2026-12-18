import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import DitherEdge from '../src/lib/components/ui/DitherEdge.svelte';

/** every cell the paths cover, as "x,y,fill" */
function cells(html: string, cell: number): Set<string> {
	const out = new Set<string>();
	for (const m of html.matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)) {
		for (const r of m[1].matchAll(/M(\d+) (\d+)h(\d+)v\d+h-\d+z/g)) {
			for (let x = Number(r[1]); x < Number(r[1]) + Number(r[3]); x += cell) {
				out.add(`${x},${r[2]},${m[2]}`);
			}
		}
	}
	return out;
}

describe('DitherEdge', () => {
	it('draws a handful of paths, not one element per cell', () => {
		// a shop item card's edge: this used to be ~1,600 <rect>s (17k on the shop items page)
		const html = render(DitherEdge, { props: { cellSize: 6, rows: 14, layers: 5, seed: 18 } }).body;
		const elements = (html.match(/<(rect|path) /g) ?? []).length;
		expect(elements).toBeLessThanOrEqual(12);
	});

	it('still covers the same cells as the old one-rect-per-cell version', () => {
		// counts taken from the old renderer for these exact props
		const card = render(DitherEdge, { props: { cellSize: 6, rows: 14, layers: 5, seed: 18 } }).body;
		expect(cells(card, 6).size).toBe(1597);
		const plain = render(DitherEdge, { props: {} }).body;
		expect(cells(plain, 5).size).toBe(2410);
	});

	it('never covers the same cell twice', () => {
		const html = render(DitherEdge, { props: { rows: 36, layers: 8, seed: 12345 } }).body;
		const seen = new Set<string>();
		for (const key of cells(html, 5)) {
			const xy = key.split(',').slice(0, 2).join(',');
			expect(seen.has(xy)).toBe(false);
			seen.add(xy);
		}
	});
});
