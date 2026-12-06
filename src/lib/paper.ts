// Procedural browser-generated paper textures (cached per key on the client).
// Outputs transparent RGBA overlays (white highlights + black crease/grain shadows
// on alpha=0 ground) so underlying brand colors remain intact without whitewash,
// wraps toroidally with integer-winding folds, and provides exact field evaluation
// so embedded stickers warp and inherit the exact creases and grain beneath them.

import { renderCrumpledPaperGpu } from './paperGpu.ts';

function mulberry32(seed: number) {
	let s = seed | 0;
	return () => {
		s = (s + 0x6d2b79f5) | 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

interface PeriodicNoise {
	(nx: number, ny: number): number;
	g: Float32Array;
	gx: number;
	gy: number;
}

function makePeriodicNoise(seed: number, gx: number, gy: number): PeriodicNoise {
	const rng = mulberry32(seed);
	const g = new Float32Array(gx * gy);
	for (let i = 0; i < g.length; i++) g[i] = rng() * 2 - 1;

	const fn = ((nx: number, ny: number): number => {
		const fx = (((nx % 1) + 1) % 1) * gx;
		const fy = (((ny % 1) + 1) % 1) * gy;
		const ix0 = Math.floor(fx) % gx;
		const iy0 = Math.floor(fy) % gy;
		const ix1 = (ix0 + 1) % gx;
		const iy1 = (iy0 + 1) % gy;
		const tx = fx - Math.floor(fx);
		const ty = fy - Math.floor(fy);
		const ux = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
		const uy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);

		const v00 = g[iy0 * gx + ix0];
		const v10 = g[iy0 * gx + ix1];
		const v01 = g[iy1 * gx + ix0];
		const v11 = g[iy1 * gx + ix1];
		const a = v00 + (v10 - v00) * ux;
		const b = v01 + (v11 - v01) * ux;
		return a + (b - a) * uy;
	}) as PeriodicNoise;
	fn.g = g;
	fn.gx = gx;
	fn.gy = gy;
	return fn;
}

interface AxisLookup {
	i0: Uint16Array;
	i1: Uint16Array;
	u: Float32Array;
}

function buildAxisLookup(len: number, gridSize: number): AxisLookup {
	const i0 = new Uint16Array(len);
	const i1 = new Uint16Array(len);
	const u = new Float32Array(len);
	for (let k = 0; k < len; k++) {
		const f = (k / len) * gridSize;
		const base = Math.floor(f);
		const t = f - base;
		i0[k] = base % gridSize;
		i1[k] = (base + 1) % gridSize;
		u[k] = t * t * t * (t * (t * 6 - 15) + 10);
	}
	return { i0, i1, u };
}

interface TorusFold {
	kx: number;
	ky: number;
	offset: number;
	normX: number;
	normY: number;
	scale: number;
	sharpness: number;
	bevel: number;
	amp: number;
	flip: number;
	env: PeriodicNoise;
}

const WINDINGS: readonly [number, number][] = [
	[1, 1],
	[1, -1],
	[2, 1],
	[1, -2],
	[2, -1],
	[-1, 2],
	[1, 2],
	[-2, 1],
	[3, 1],
	[1, -3],
	[2, 3],
	[3, -2]
];

function makeFolds(seed: number, aspect: number): TorusFold[] {
	const rng = mulberry32(seed);
	return WINDINGS.map(([kx, ky], i) => {
		const px = kx / aspect;
		const py = ky;
		const len = Math.sqrt(px * px + py * py);
		const primary = i < 6;
		return {
			kx,
			ky,
			offset: rng(),
			normX: px / len,
			normY: py / len,
			scale: 1 / len,
			sharpness: primary ? 110 + rng() * 35 : 135 + rng() * 45,
			bevel: primary ? 18 + rng() * 8 : 26 + rng() * 10,
			amp: primary ? 0.16 + rng() * 0.08 : 0.09 + rng() * 0.06,
			flip: rng() < 0.5 ? 1 : -1,
			env: makePeriodicNoise(seed + 400 + i * 19, 3, 4)
		};
	});
}

function smoothstep01(t: number): number {
	const c = Math.max(0, Math.min(1, t));
	return c * c * (3 - 2 * c);
}

interface PaperSample {
	foldVal: number;
	grainBase: number;
	dx: number;
	dy: number;
}

interface PaperEvaluator {
	warpCoarseX: PeriodicNoise;
	warpCoarseY: PeriodicNoise;
	warpMidX: PeriodicNoise;
	warpMidY: PeriodicNoise;
	toothCoarse: PeriodicNoise;
	toothFiber: PeriodicNoise;
	folds: TorusFold[];
	evalInto: (nx: number, ny: number, needDisplacement: boolean, out: PaperSample) => void;
}

const evaluators = new Map<string, PaperEvaluator>();

function getEvaluator(seed: number, aspect: number): PaperEvaluator {
	const key = `${seed}:${aspect.toFixed(3)}`;
	let ev = evaluators.get(key);
	if (ev) return ev;

	const warpCoarseX = makePeriodicNoise(seed + 11, 4, 5);
	const warpCoarseY = makePeriodicNoise(seed + 17, 4, 5);
	const warpMidX = makePeriodicNoise(seed + 23, 12, 15);
	const warpMidY = makePeriodicNoise(seed + 29, 12, 15);
	const toothCoarse = makePeriodicNoise(seed + 53, 48, 60);
	const toothFiber = makePeriodicNoise(seed + 67, 96, 60);
	const folds = makeFolds(seed + 101, aspect);

	const lx = -0.68;
	const ly = -0.73;

	ev = {
		warpCoarseX,
		warpCoarseY,
		warpMidX,
		warpMidY,
		toothCoarse,
		toothFiber,
		folds,
		evalInto(nx: number, ny: number, needDisplacement: boolean, out: PaperSample) {
			const wx = warpCoarseX(nx, ny);
			const wy = warpCoarseY(nx, ny);
			const u = nx + wx * 0.052 + warpMidX(nx, ny) * 0.01;
			const v = ny + wy * 0.044 + warpMidY(nx, ny) * 0.008;

			let foldVal = 0;
			let dx = needDisplacement ? wx * 0.35 : 0;
			let dy = needDisplacement ? wy * 0.35 : 0;

			for (let k = 0; k < folds.length; k++) {
				const f = folds[k];
				let phase = f.kx * u + f.ky * v + f.offset;
				phase -= Math.floor(phase);
				const sd = (phase >= 0.5 ? phase - 1 : phase) * f.scale;
				const absD = Math.abs(sd);
				if (absD > 0.24) continue;

				const strength = smoothstep01((f.env(nx, ny) + 0.35) * 1.15);
				if (strength <= 0.01) continue;

				const eSharp = Math.exp(-absD * f.sharpness);
				const eBevel = Math.exp(-absD * f.bevel);
				const ridge = eSharp * 0.58 * f.flip;
				const signD = sd >= 0 ? 1 : -1;
				const lit = (f.normX * lx + f.normY * ly) * signD * f.flip;
				const slope = (eBevel - eSharp) * lit * 0.9;
				foldVal += (ridge + slope) * f.amp * strength;

				if (needDisplacement) {
					// Continuous 3D fold ridge height + slope foreshortening (strictly continuous at sd=0,
					// so stickers arch smoothly over creases without ever shearing or slicing).
					const hRidge = eBevel * f.flip * f.amp * strength;
					const pinch = sd * eBevel * f.flip * f.amp * strength * 14;
					dx += -0.45 * hRidge * 3.2 - f.normX * pinch;
					dy += -0.82 * hRidge * 3.2 - f.normY * pinch;
				}
			}

			out.foldVal = foldVal;
			out.grainBase = toothCoarse(nx, ny) * 0.032 + toothFiber(nx, ny) * 0.034;
			out.dx = dx;
			out.dy = dy;
		}
	};
	evaluators.set(key, ev);
	return ev;
}

function sampleRowGrid(
	g: Float32Array,
	gx: number,
	iy0: number,
	iy1: number,
	uy: number,
	ax: AxisLookup,
	x: number
): number {
	const r0 = iy0 * gx;
	const r1 = iy1 * gx;
	const ix0 = ax.i0[x];
	const ix1 = ax.i1[x];
	const ux = ax.u[x];
	const v00 = g[r0 + ix0];
	const v01 = g[r1 + ix0];
	const a = v00 + (g[r0 + ix1] - v00) * ux;
	const b = v01 + (g[r1 + ix1] - v01) * ux;
	return a + (b - a) * uy;
}

/**
 * Generates raw RGBA pixel data for smooth, finely grained paper with subtle
 * gentle folds (toroidally seamless across edges, zero background whitewash).
 */
export function buildCrumpledPaperPixels(w: number, h: number, seed = 707): Uint8ClampedArray {
	const ev = getEvaluator(seed, w / h);
	const { warpCoarseX, warpCoarseY, warpMidX, warpMidY, toothCoarse, toothFiber, folds } = ev;

	// Precompute periodic grid lookups once per axis instead of repeating modulo/floor per pixel.
	const axEnv = buildAxisLookup(w, 3);
	const ayEnv = buildAxisLookup(h, 4);
	const axCoarse = buildAxisLookup(w, 4);
	const ayCoarse = buildAxisLookup(h, 5);
	const axMid = buildAxisLookup(w, 12);
	const ayMid = buildAxisLookup(h, 15);
	const axToothC = buildAxisLookup(w, 48);
	const axToothF = buildAxisLookup(w, 96);
	const ayTooth = buildAxisLookup(h, 60);

	const invW = 1 / w;
	const invH = 1 / h;
	const lx = -0.68;
	const ly = -0.73;
	const nFolds = folds.length;

	let rngState = seed | 0;
	const rgba = new Uint8ClampedArray(w * h * 4);

	for (let y = 0; y < h; y++) {
		const ny = y * invH;
		const row = y * w;
		const cy0 = ayCoarse.i0[y];
		const cy1 = ayCoarse.i1[y];
		const cuy = ayCoarse.u[y];
		const my0 = ayMid.i0[y];
		const my1 = ayMid.i1[y];
		const muy = ayMid.u[y];
		const ty0 = ayTooth.i0[y];
		const ty1 = ayTooth.i1[y];
		const tuy = ayTooth.u[y];
		const ey0 = ayEnv.i0[y];
		const ey1 = ayEnv.i1[y];
		const euy = ayEnv.u[y];

		for (let x = 0; x < w; x++) {
			const nx = x * invW;
			const wx = sampleRowGrid(warpCoarseX.g, 4, cy0, cy1, cuy, axCoarse, x);
			const wy = sampleRowGrid(warpCoarseY.g, 4, cy0, cy1, cuy, axCoarse, x);
			const mx = sampleRowGrid(warpMidX.g, 12, my0, my1, muy, axMid, x);
			const my = sampleRowGrid(warpMidY.g, 12, my0, my1, muy, axMid, x);
			const u = nx + wx * 0.052 + mx * 0.01;
			const v = ny + wy * 0.044 + my * 0.008;

			let foldVal = 0;
			for (let k = 0; k < nFolds; k++) {
				const f = folds[k];
				let phase = f.kx * u + f.ky * v + f.offset;
				phase -= Math.floor(phase);
				const sd = (phase >= 0.5 ? phase - 1 : phase) * f.scale;
				const absD = sd < 0 ? -sd : sd;
				if (absD > 0.24) continue;

				const envRaw = sampleRowGrid(f.env.g, 3, ey0, ey1, euy, axEnv, x);
				let t = (envRaw + 0.35) * 1.15;
				if (t <= 0) continue;
				if (t > 1) t = 1;
				const strength = t * t * (3 - 2 * t);
				if (strength <= 0.01) continue;

				const eSharp = Math.exp(-absD * f.sharpness);
				const eBevel = Math.exp(-absD * f.bevel);
				const ridge = eSharp * 0.58 * f.flip;
				const signD = sd >= 0 ? 1 : -1;
				const lit = (f.normX * lx + f.normY * ly) * signD * f.flip;
				const slope = (eBevel - eSharp) * lit * 0.9;
				foldVal += (ridge + slope) * f.amp * strength;
			}

			const grainBase =
				sampleRowGrid(toothCoarse.g, 48, ty0, ty1, tuy, axToothC, x) * 0.032 +
				sampleRowGrid(toothFiber.g, 96, ty0, ty1, tuy, axToothF, x) * 0.034;

			rngState = (rngState + 0x6d2b79f5) | 0;
			let rt = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
			rt = (rt + Math.imul(rt ^ (rt >>> 7), 61 | rt)) ^ rt;
			const rand = ((rt ^ (rt >>> 14)) >>> 0) / 4294967296;

			const signed = foldVal + grainBase + (rand - 0.5) * 0.145;
			const p = (row + x) * 4;
			if (signed >= 0) {
				const a = Math.min(44, Math.round(signed * 140));
				rgba[p] = 255;
				rgba[p + 1] = 255;
				rgba[p + 2] = 255;
				rgba[p + 3] = a;
			} else {
				const a = Math.min(40, Math.round(-signed * 130));
				rgba[p] = 0;
				rgba[p + 1] = 0;
				rgba[p + 2] = 0;
				rgba[p + 3] = a;
			}
		}
	}
	return rgba;
}

/**
 * Generates raw RGBA pixel data for a seamless tileable cotton fiber grain overlay.
 * Light mode uses low-alpha white/black tooth; dark mode suppresses bright white
 * speckles into an ultra-fine matte charcoal weave so dark grounds never look dusty.
 */
export function buildCottonGrainPixels(
	size: number,
	seed = 404,
	mode: 'light' | 'dark' = 'light'
): Uint8ClampedArray {
	const rng = mulberry32(seed);
	const soft = makePeriodicNoise(seed + 7, 16, 16);
	const rgba = new Uint8ClampedArray(size * size * 4);
	const dark = mode === 'dark';

	for (let y = 0; y < size; y++) {
		const ny = y / size;
		const row = y * size;
		for (let x = 0; x < size; x++) {
			const nx = x / size;
			const v = soft(nx, ny) * 0.35 + (rng() - 0.5) * 0.85;
			const p = (row + x) * 4;
			if (v >= 0) {
				rgba[p] = 255;
				rgba[p + 1] = 255;
				rgba[p + 2] = 255;
				rgba[p + 3] = dark ? Math.min(4, Math.round(v * 5)) : Math.min(22, Math.round(v * 20));
			} else {
				rgba[p] = 0;
				rgba[p + 1] = 0;
				rgba[p + 2] = 0;
				rgba[p + 3] = dark ? Math.min(24, Math.round(-v * 24)) : Math.min(18, Math.round(-v * 16));
			}
		}
	}
	return rgba;
}

const cache = new Map<string, string>();

function renderToDataUrl(w: number, h: number, pixels: Uint8ClampedArray): string {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (!ctx) return '';
	const img = ctx.createImageData(w, h);
	img.data.set(pixels);
	ctx.putImageData(img, 0, 0);
	// Lossless PNG preserves delicate low-alpha paper hairlines without WebP blockiness.
	return canvas.toDataURL('image/png');
}

export interface StickerBakeOpts {
	u0: number;
	v0: number;
	uSpan: number;
	vSpan: number;
	wPx: number;
	hPx: number;
	rotDeg: number;
	seed?: number;
	pad?: number;
}

/**
 * Renders a loaded sticker bitmap warped along the paper fold gradients at (u0, v0)
 * with cotton grain and fold shading baked directly into the sticker ink & border.
 * Expands buffer cleanly for rotation so steep angles never clip.
 */
export function bakePaperSticker(img: HTMLImageElement, opts: StickerBakeOpts): string {
	if (typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) return '';
	const { u0, v0, uSpan, vSpan, wPx, hPx, rotDeg, seed = 707, pad = 10 } = opts;

	const rad = (rotDeg * Math.PI) / 180;
	const absC = Math.abs(Math.cos(rad));
	const absS = Math.abs(Math.sin(rad));
	const rotW = wPx * absC + hPx * absS;
	const rotH = wPx * absS + hPx * absC;
	const boxW = Math.ceil(rotW) + pad * 2;
	const boxH = Math.ceil(rotH) + pad * 2;

	const dpr = Math.min(1.5, window.devicePixelRatio || 1);
	const bw = Math.max(24, Math.round(boxW * dpr));
	const bh = Math.max(24, Math.round(boxH * dpr));
	const drawW = wPx * dpr;
	const drawH = hPx * dpr;

	const srcCanvas = document.createElement('canvas');
	srcCanvas.width = bw;
	srcCanvas.height = bh;
	const sctx = srcCanvas.getContext('2d');
	if (!sctx) return '';

	sctx.translate(bw / 2, bh / 2);
	sctx.rotate(rad);
	sctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

	const src = sctx.getImageData(0, 0, bw, bh).data;
	const dst = new Uint8ClampedArray(bw * bh * 4);
	const ev = getEvaluator(seed, 0.8);
	const sample: PaperSample = { foldVal: 0, grainBase: 0, dx: 0, dy: 0 };
	const rng = mulberry32(seed + Math.round(u0 * 997 + v0 * 499));
	const fiberA = makePeriodicNoise(seed + 811, 140, 90);
	const fiberB = makePeriodicNoise(seed + 823, 90, 140);
	const warpScale = 4.2 * dpr;

	for (let y = 0; y < bh; y++) {
		const ny = v0 + (y / bh) * vSpan;
		const row = y * bw;
		for (let x = 0; x < bw; x++) {
			const nx = u0 + (x / bw) * uSpan;
			ev.evalInto(nx, ny, true, sample);
			const { foldVal, grainBase, dx, dy } = sample;

			// Displace sampling coordinates along local fold normal so sticker bends over creases.
			const sx = x - dx * warpScale;
			const sy = y - dy * warpScale;
			const ix0 = Math.floor(sx);
			const iy0 = Math.floor(sy);
			if (ix0 < 0 || ix0 >= bw - 1 || iy0 < 0 || iy0 >= bh - 1) continue;

			const fx = sx - ix0;
			const fy = sy - iy0;
			const idx00 = (iy0 * bw + ix0) * 4;
			const idx10 = idx00 + 4;
			const idx01 = idx00 + bw * 4;
			const idx11 = idx01 + 4;

			const w00 = (1 - fx) * (1 - fy);
			const w10 = fx * (1 - fy);
			const w01 = (1 - fx) * fy;
			const w11 = fx * fy;

			const a =
				src[idx00 + 3] * w00 + src[idx10 + 3] * w10 + src[idx01 + 3] * w01 + src[idx11 + 3] * w11;
			if (a < 2) continue;

			const r0 = (src[idx00] * w00 + src[idx10] * w10 + src[idx01] * w01 + src[idx11] * w11) / 255;
			const g0 =
				(src[idx00 + 1] * w00 +
					src[idx10 + 1] * w10 +
					src[idx01 + 1] * w01 +
					src[idx11 + 1] * w11) /
				255;
			const b0 =
				(src[idx00 + 2] * w00 +
					src[idx10 + 2] * w10 +
					src[idx01 + 2] * w01 +
					src[idx11 + 2] * w11) /
				255;

			// Lift blacks off #000 and bring highlights off clipped #fff so cotton grain
			// and paper creases emboss visibly across dark ink, midtones, and white borders.
			const luma = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
			const cr = r0 * 0.9 + luma * 0.03 + 0.025;
			const cg = g0 * 0.9 + luma * 0.03 + 0.025;
			const cb = b0 * 0.9 + luma * 0.03 + 0.025;

			const weave = (fiberA(nx, ny) + fiberB(nx, ny)) * 0.12;
			const fineTooth = (rng() - 0.5) * 0.34;
			const bump = Math.max(
				-0.55,
				Math.min(0.55, foldVal * 3.8 + grainBase * 2.4 + weave + fineTooth)
			);

			const p = (row + x) * 4;
			dst[p] = Math.min(
				255,
				Math.max(0, Math.round((cr + bump * (0.26 + 1.15 * cr * (1 - cr))) * 255))
			);
			dst[p + 1] = Math.min(
				255,
				Math.max(0, Math.round((cg + bump * (0.26 + 1.15 * cg * (1 - cg))) * 255))
			);
			dst[p + 2] = Math.min(
				255,
				Math.max(0, Math.round((cb + bump * (0.26 + 1.15 * cb * (1 - cb))) * 255))
			);
			dst[p + 3] = Math.min(255, Math.round(a * 0.94));
		}
	}

	return renderToDataUrl(bw, bh, dst);
}

/** Browser-only cached data URL for the seamless toroidal crumpled paper overlay. */
export function getCrumpledPaperUrl(seed = 707, w = 640, h = 800): string {
	if (typeof document === 'undefined') return '';
	const key = `crumple:${seed}:${w}x${h}`;
	let url = cache.get(key);
	if (!url) {
		const ev = getEvaluator(seed, w / h);
		url =
			renderCrumpledPaperGpu(w, h, seed, ev) ||
			renderToDataUrl(w, h, buildCrumpledPaperPixels(w, h, seed));
		if (url) cache.set(key, url);
	}
	return url;
}

/** Picks a compact tile matching the 4:5 CSS display aspect so initial paint stays fast on phones and desktop. */
export function getResponsiveCrumpledPaperUrl(seed = 707): string {
	if (typeof window === 'undefined') return '';
	const mobile = window.matchMedia('(max-width: 860px)').matches;
	return mobile ? getCrumpledPaperUrl(seed, 192, 240) : getCrumpledPaperUrl(seed, 320, 400);
}

/** Browser-only cached data URL for seamless fine cotton grain. */
export function getCottonGrainUrl(size = 256, mode: 'light' | 'dark' = 'light'): string {
	if (typeof document === 'undefined') return '';
	const key = `grain:${size}:${mode}`;
	let url = cache.get(key);
	if (!url) {
		url = renderToDataUrl(size, size, buildCottonGrainPixels(size, 404, mode));
		if (url) cache.set(key, url);
	}
	return url;
}
