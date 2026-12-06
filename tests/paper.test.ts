import { describe, expect, it } from 'vitest';
import {
	buildCottonGrainPixels,
	buildCrumpledPaperPixels,
	getCottonGrainUrl,
	getCrumpledPaperTile,
	getCrumpledPaperUrl,
	getResponsiveCrumpledPaperTile,
	getResponsiveCrumpledPaperUrl,
	paintPaperCanvas
} from '#lib/paper.ts';
import {
	renderCottonGrainGpuCanvas,
	renderCrumpledPaperGpu,
	renderCrumpledPaperGpuCanvas
} from '#lib/paperGpu.ts';

describe('paper & paperGpu helpers', () => {
	it('fails gracefully outside the browser (SSR / Node)', () => {
		expect(getCrumpledPaperTile(303, 320, 400)).toBeNull();
		expect(getResponsiveCrumpledPaperTile(303)).toBeNull();
		expect(getCrumpledPaperUrl(303, 320, 400)).toBe('');
		expect(getResponsiveCrumpledPaperUrl(303)).toBe('');
		expect(getCottonGrainUrl(128, 'light')).toBe('');
		expect(
			renderCrumpledPaperGpuCanvas(64, 64, 303, {
				warpCoarseX: { g: new Float32Array(20) },
				warpCoarseY: { g: new Float32Array(20) },
				warpMidX: { g: new Float32Array(180) },
				warpMidY: { g: new Float32Array(180) },
				toothCoarse: { g: new Float32Array(2880) },
				toothFiber: { g: new Float32Array(5760) },
				folds: []
			})
		).toBeNull();
		expect(renderCottonGrainGpuCanvas(64, 404, 'dark', new Float32Array(256))).toBeNull();
		expect(
			renderCrumpledPaperGpu(64, 64, 303, {
				warpCoarseX: { g: new Float32Array(20) },
				warpCoarseY: { g: new Float32Array(20) },
				warpMidX: { g: new Float32Array(180) },
				warpMidY: { g: new Float32Array(180) },
				toothCoarse: { g: new Float32Array(2880) },
				toothFiber: { g: new Float32Array(5760) },
				folds: []
			})
		).toBe('');
		expect(paintPaperCanvas({} as HTMLCanvasElement, { seed: 303 })).toBe(false);
	});

	it('generates deterministic transparent crumpled paper & cotton grain fallback pixels', () => {
		const a = buildCrumpledPaperPixels(32, 40, 303);
		const b = buildCrumpledPaperPixels(32, 40, 303);
		expect(a.length).toBe(32 * 40 * 4);
		expect(a).toEqual(b);

		const light = buildCottonGrainPixels(32, 404, 'light');
		const dark = buildCottonGrainPixels(32, 404, 'dark');
		expect(light.length).toBe(32 * 32 * 4);
		expect(dark.length).toBe(32 * 32 * 4);
		expect(light).not.toEqual(dark);
	});
});
