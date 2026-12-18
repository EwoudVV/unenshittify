import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { paletteFromRgba, type ExtractedPalette } from '#lib/imagePalette.ts';

const execFileAsync = promisify(execFile);

export interface DualEdgePalette {
	bottom: ExtractedPalette;
	right: ExtractedPalette;
}

const SAMPLE_SIZE = 32;
const STATIC_DIR = path.resolve('static');
const paletteCache = new Map<string, DualEdgePalette | null>();
const inFlightPalettes = new Set<string>();

async function computeAndCachePalette(coverImage: string, input: string): Promise<DualEdgePalette | null> {
	const rgba = await decodeRgbaWithFfmpeg(input);
	if (!rgba) {
		paletteCache.set(coverImage, null);
		return null;
	}
	const bottom = paletteFromRgba(rgba, SAMPLE_SIZE, SAMPLE_SIZE, 'bottom');
	const right = paletteFromRgba(rgba, SAMPLE_SIZE, SAMPLE_SIZE, 'right');
	const result = bottom && right ? { bottom, right } : null;
	paletteCache.set(coverImage, result);
	return result;
}

/**
 * Returns a cached dual-edge palette immediately without blocking page load on remote ffmpeg.
 * On cold cache for remote URLs, warms the palette in the background for subsequent renders.
 */
export async function getPrecomputedPalette(
	coverImage: string | null
): Promise<DualEdgePalette | null> {
	if (!coverImage) return null;
	if (paletteCache.has(coverImage)) {
		return paletteCache.get(coverImage) ?? null;
	}

	if (coverImage.startsWith('/')) {
		const resolved = path.resolve(STATIC_DIR, coverImage.slice(1));
		if (!resolved.startsWith(STATIC_DIR + path.sep)) {
			paletteCache.set(coverImage, null);
			return null;
		}
		try {
			await fs.access(resolved);
			return await computeAndCachePalette(coverImage, resolved);
		} catch {
			paletteCache.set(coverImage, null);
			return null;
		}
	}

	if (!inFlightPalettes.has(coverImage)) {
		inFlightPalettes.add(coverImage);
		void computeAndCachePalette(coverImage, coverImage).finally(() => {
			inFlightPalettes.delete(coverImage);
		});
	}
	return null;
}

async function decodeRgbaWithFfmpeg(inputPathOrUrl: string): Promise<Buffer | null> {
	try {
		const { stdout } = await execFileAsync(
			'ffmpeg',
			[
				'-v',
				'error',
				'-i',
				inputPathOrUrl,
				'-vf',
				`scale=${SAMPLE_SIZE}:${SAMPLE_SIZE}:flags=bilinear`,
				'-frames:v',
				'1',
				'-f',
				'rawvideo',
				'-pix_fmt',
				'rgba',
				'pipe:1'
			],
			{ encoding: 'buffer', maxBuffer: 1024 * 1024, timeout: 2500 }
		);
		return stdout.length >= SAMPLE_SIZE * SAMPLE_SIZE * 4 ? stdout : null;
	} catch {
		return null;
	}
}
