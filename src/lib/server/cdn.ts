import { z } from 'zod';

/**
 * uploads screenshots to the hack club cdn (cdn.hackclub.com).
 * the api is described in https://cdn.hackclub.com/llms.txt
 */

const BASE_URL = 'https://cdn.hackclub.com';
const TIMEOUT_MS = 30_000;

/** the cdn takes 10 mb per file from unverified accounts, so 8 leaves room */
import { MAX_SCREENSHOT_BYTES } from '../ships.ts';

export { MAX_SCREENSHOT_BYTES };

export type ScreenshotUpload =
	| { ok: true; id: string; url: string }
	| { ok: false; reason: 'not_image' | 'too_big' | 'not_set_up' | 'quota' | 'failed' };

const uploadSchema = z.object({
	id: z.string().min(1),
	url: z.string().url().startsWith('https://')
});

/** errors come back like { "code": "invalid_auth", "error": "..." } */
const errorSchema = z.object({ code: z.string() });

/**
 * what a file really is, from its first bytes. png, jpeg and webp only:
 * no gif (hq refuses animated screenshots) and no svg (it can carry scripts)
 */
function sniffImage(bytes: Uint8Array): { ext: string; type: string } | null {
	const has = (at: number, ...sig: number[]) => sig.every((byte, i) => bytes[at + i] === byte);
	if (has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
		return { ext: 'png', type: 'image/png' };
	}
	if (has(0, 0xff, 0xd8, 0xff)) return { ext: 'jpg', type: 'image/jpeg' };
	// "RIFF", four bytes of size, then "WEBP"
	if (has(0, 0x52, 0x49, 0x46, 0x46) && has(8, 0x57, 0x45, 0x42, 0x50)) {
		return { ext: 'webp', type: 'image/webp' };
	}
	return null;
}

/**
 * animated pngs (apng) and animated webps pass the type check, but hq says screenshots
 * cant be animated. an apng has an acTL chunk before its first IDAT, an animated webp
 * sets the animation bit in its VP8X header
 */
export function isAnimated(bytes: Uint8Array, ext: string): boolean {
	const tag = (at: number) =>
		String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
	if (ext === 'png') {
		let at = 8;
		while (at + 8 <= bytes.length) {
			const length =
				((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
			const type = tag(at + 4);
			if (type === 'acTL') return true;
			if (type === 'IDAT') return false;
			at += 12 + length;
		}
		return false;
	}
	if (ext === 'webp') return tag(12) === 'VP8X' && (bytes[20] & 0x02) !== 0;
	return false;
}

/**
 * Converts a still PNG, JPEG, or WebP buffer to a resized WebP (max 1600px wide, q=86).
 * Returns the original bytes untouched if sharp is unavailable, decoding fails, or the
 * converted WebP is not smaller than the input. Never throws.
 */
const MAX_IMAGE_WIDTH = 1600;
const WEBP_QUALITY = 86;
/**
 * a small file can unpack into a huge picture and fill the server's memory. anything over this
 * (a 64 megapixel photo) is uploaded as it is, without converting
 */
const MAX_IMAGE_PIXELS = 64_000_000;

export async function convertImageToWebp(
	bytes: Uint8Array<ArrayBuffer>,
	kind: { ext: string; type: string }
): Promise<{ bytes: Uint8Array<ArrayBuffer>; ext: string; type: string }> {
	try {
		const { default: sharp } = await import('sharp');
		// slower, but easy on the memory of the small server
		sharp.concurrency(1);
		sharp.cache(false);
		const out = await sharp(bytes, { failOn: 'none', limitInputPixels: MAX_IMAGE_PIXELS })
			.rotate()
			.resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true })
			.webp({ quality: WEBP_QUALITY })
			.toBuffer();
		if (out.byteLength > 0 && out.byteLength < bytes.byteLength) {
			return {
				bytes: new Uint8Array(out),
				ext: 'webp',
				type: 'image/webp'
			};
		}
	} catch {
		// fall back to original validated bytes if conversion is unavailable or input is minimal
	}
	return { bytes, ext: kind.ext, type: kind.type };
}

/** checks a screenshot is a real, still png, jpeg or webp under 8 mb, converts to webp when smaller, then uploads it. never throws */
export async function uploadScreenshot(
	file: File,
	opts: { apiKey: string | undefined; fetchFn?: typeof fetch; baseUrl?: string }
): Promise<ScreenshotUpload> {
	const { apiKey, fetchFn = fetch, baseUrl = BASE_URL } = opts;
	if (!apiKey) return { ok: false, reason: 'not_set_up' };

	try {
		if (file.size > MAX_SCREENSHOT_BYTES) return { ok: false, reason: 'too_big' };
		// the name and type came from the person's browser, so only the bytes count
		const rawBytes = new Uint8Array(await file.arrayBuffer());
		const detected = sniffImage(rawBytes);
		if (!detected || isAnimated(rawBytes, detected.ext)) return { ok: false, reason: 'not_image' };

		const finalImg = await convertImageToWebp(rawBytes, detected);
		const form = new FormData();
		// a name we pick. the cdn puts the file name in the public url
		form.append(
			'file',
			new Blob([finalImg.bytes], { type: finalImg.type }),
			`screenshot.${finalImg.ext}`
		);
		const res = await fetchFn(`${baseUrl.replace(/\/+$/, '')}/api/v4/upload`, {
			method: 'POST',
			// no content-type: fetch adds it with the multipart boundary
			headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json' },
			body: form,
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		const body = await res.json().catch(() => null);

		if (!res.ok) {
			const code = errorSchema.safeParse(body).data?.code;
			console.warn('cdn upload failed:', res.status, code ?? 'no code');
			if (code === 'file_too_large') return { ok: false, reason: 'too_big' };
			// 402 is the cdn running out of storage. 401 is a bad key, which only the logs show
			return { ok: false, reason: res.status === 402 ? 'quota' : 'failed' };
		}
		const parsed = uploadSchema.safeParse(body);
		if (!parsed.success) {
			console.warn('cdn sent unexpected json');
			return { ok: false, reason: 'failed' };
		}
		return { ok: true, id: parsed.data.id, url: parsed.data.url };
	} catch (err) {
		console.warn('cdn upload failed:', err instanceof Error ? err.message : err);
		return { ok: false, reason: 'failed' };
	}
}
