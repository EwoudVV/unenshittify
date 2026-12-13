export interface ExtractedPalette {
	/** Solid background for the content half + DitherEdge deep color */
	bg: string;
	/** Mid-tone color for the 3-tone Floyd-Steinberg DitherEdge */
	mid: string;
	/** High-contrast primary text color on `bg` */
	ink: string;
	/** Secondary/muted text color on `bg` */
	muted: string;
	/** Border/chip tint */
	border: string;
	/** Badge/pill surface */
	chipBg: string;
}

function rgbToHex(r: number, g: number, b: number): string {
	const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
	return (
		'#' +
		[clamp(r), clamp(g), clamp(b)]
			.map((v) => v.toString(16).padStart(2, '0'))
			.join('')
	);
}

function mixRgb(
	a: [number, number, number],
	b: [number, number, number],
	t: number
): [number, number, number] {
	return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
	const toLin = (c: number) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	};
	return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

/**
 * Computes a cohesive, high-contrast palette from raw RGBA pixel bytes (shared by server & client).
 */
export function paletteFromRgba(
	data: Uint8Array | Uint8ClampedArray,
	w: number,
	h: number,
	edge: 'bottom' | 'right' = 'bottom'
): ExtractedPalette | null {
	if (w <= 0 || h <= 0 || data.length < w * h * 4) return null;

	let rSum = 0;
	let gSum = 0;
	let bSum = 0;
	let weightSum = 0;

	let vibrant: [number, number, number] | null = null;
	let bestSat = -1;

	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const idx = (y * w + x) * 4;
			const a = data[idx + 3];
			if (a < 128) continue;

			const r = data[idx];
			const g = data[idx + 1];
			const b = data[idx + 2];

			const seamFactor =
				edge === 'bottom'
					? 0.4 + 1.6 * (h > 1 ? y / (h - 1) : 1)
					: 0.4 + 1.6 * (w > 1 ? x / (w - 1) : 1);

			rSum += r * seamFactor;
			gSum += g * seamFactor;
			bSum += b * seamFactor;
			weightSum += seamFactor;

			const max = Math.max(r, g, b);
			const min = Math.min(r, g, b);
			const sat = max === 0 ? 0 : (max - min) / max;
			const lum = (r + g + b) / (3 * 255);
			const score = sat * (1 - Math.abs(lum - 0.5) * 1.1);
			if (score > bestSat) {
				bestSat = score;
				vibrant = [r, g, b];
			}
		}
	}

	if (weightSum === 0) return null;

	const avg: [number, number, number] = [rSum / weightSum, gSum / weightSum, bSum / weightSum];
	const vib = vibrant ?? avg;

	const base = mixRgb(avg, vib, 0.28);
	const lum = relativeLuminance(base);

	let bgRgb: [number, number, number];
	let inkRgb: [number, number, number];
	let mutedRgb: [number, number, number];

	if (lum < 0.45) {
		bgRgb = mixRgb(base, [22, 12, 36], 0.45);
		inkRgb = [255, 245, 237];
		mutedRgb = mixRgb(inkRgb, bgRgb, 0.28);
	} else {
		bgRgb = mixRgb(base, [255, 245, 237], 0.48);
		inkRgb = [43, 15, 84];
		mutedRgb = mixRgb(inkRgb, bgRgb, 0.34);
	}

	const midRgb = mixRgb(bgRgb, vib, 0.52);
	const borderRgb = mixRgb(bgRgb, inkRgb, 0.26);
	const chipBgRgb = mixRgb(bgRgb, inkRgb, 0.11);

	return {
		bg: rgbToHex(bgRgb[0], bgRgb[1], bgRgb[2]),
		mid: rgbToHex(midRgb[0], midRgb[1], midRgb[2]),
		ink: rgbToHex(inkRgb[0], inkRgb[1], inkRgb[2]),
		muted: rgbToHex(mutedRgb[0], mutedRgb[1], mutedRgb[2]),
		border: rgbToHex(borderRgb[0], borderRgb[1], borderRgb[2]),
		chipBg: rgbToHex(chipBgRgb[0], chipBgRgb[1], chipBgRgb[2])
	};
}

/**
 * Browser fallback: samples pixels from an already-loaded HTMLImageElement via an offscreen canvas.
 */
export function extractImagePalette(
	img: HTMLImageElement,
	edge: 'bottom' | 'right' = 'bottom'
): ExtractedPalette | null {
	if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) return null;

	const w = 32;
	const h = 32;
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) return null;

	try {
		ctx.drawImage(img, 0, 0, w, h);
		const data = ctx.getImageData(0, 0, w, h).data;
		return paletteFromRgba(data, w, h, edge);
	} catch {
		return null;
	}
}
