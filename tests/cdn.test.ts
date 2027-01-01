import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_SCREENSHOT_BYTES, uploadScreenshot } from '../src/lib/server/cdn.ts';

// just the first bytes of each format, which is all the check looks at
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01];
const WEBP = [
	0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20
];
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00];
const WAV = [0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20];
const SVG = [
	...new TextEncoder().encode(
		'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
	)
];

function fileOf(bytes: number[] | Uint8Array, name = 'my screenshot.png', type = 'image/png') {
	return new File([new Uint8Array(bytes)], name, { type });
}

const uploaded = {
	id: '01927c1a-8f4e-7b3a-9c2d-5e6f7a8b9c01',
	filename: 'screenshot.png',
	size: 16,
	content_type: 'image/png',
	url: 'https://cdn.hackclub.com/01927c1a-8f4e-7b3a-9c2d-5e6f7a8b9c01/screenshot.png',
	created_at: '2026-12-06T12:00:00Z'
};

/** a pretend cdn that gives the same answer every time and remembers what it was sent */
function fakeCdn(status = 201, body: unknown = uploaded) {
	const calls: { url: string; init: RequestInit }[] = [];
	const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
		calls.push({ url: String(input), init: init ?? {} });
		const text = typeof body === 'string' ? body : JSON.stringify(body);
		return new Response(text, { status });
	}) as typeof fetch;
	return { fetchFn, calls };
}

/** the file the cdn got, out of the multipart body */
function sentFile(init: RequestInit): File {
	const file = (init.body as FormData).get('file');
	if (!(file instanceof File)) throw new Error('no file in the upload');
	return file;
}

const apiKey = 'sk_cdn_test123';

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('uploadScreenshot', () => {
	it('uploads with the key, under a name we pick, and gives back the url as is', async () => {
		const { fetchFn, calls } = fakeCdn();
		const result = await uploadScreenshot(fileOf(PNG, 'my secret plans.svg', 'image/svg+xml'), {
			apiKey,
			fetchFn
		});

		expect(result).toEqual({ ok: true, id: uploaded.id, url: uploaded.url });
		expect(calls).toHaveLength(1);
		const { url, init } = calls[0];
		expect(url).toBe('https://cdn.hackclub.com/api/v4/upload');
		expect(init.method).toBe('POST');
		const headers = new Headers(init.headers);
		expect(headers.get('authorization')).toBe('Bearer sk_cdn_test123');
		// fetch has to set this itself, with the multipart boundary
		expect(headers.get('content-type')).toBeNull();
		expect(init.signal).toBeInstanceOf(AbortSignal);

		const file = sentFile(init);
		expect(file.name).toBe('screenshot.png');
		expect(file.type).toBe('image/png');
		expect([...new Uint8Array(await file.arrayBuffer())]).toEqual(PNG);
	});

	it('names jpeg and webp by what they really are', async () => {
		for (const [bytes, name, type] of [
			[JPEG, 'screenshot.jpg', 'image/jpeg'],
			[WEBP, 'screenshot.webp', 'image/webp']
		] as const) {
			const { fetchFn, calls } = fakeCdn();
			const result = await uploadScreenshot(fileOf([...bytes], 'photo.png', 'image/png'), {
				apiKey,
				fetchFn
			});
			expect(result.ok).toBe(true);
			expect(sentFile(calls[0].init).name).toBe(name);
			expect(sentFile(calls[0].init).type).toBe(type);
		}
	});

	it('refuses gif, svg and anything else before uploading', async () => {
		const { fetchFn, calls } = fakeCdn();
		for (const file of [
			fileOf(GIF, 'cat.png', 'image/png'),
			fileOf(GIF, 'cat.gif', 'image/gif'),
			fileOf(SVG, 'logo.svg', 'image/svg+xml'),
			fileOf(SVG, 'logo.png', 'image/png'),
			fileOf(WAV, 'sound.webp', 'image/webp'),
			fileOf(PNG.slice(0, 4), 'cut.png', 'image/png'),
			fileOf([], 'empty.png', 'image/png')
		]) {
			expect(await uploadScreenshot(file, { apiKey, fetchFn })).toEqual({
				ok: false,
				reason: 'not_image'
			});
		}
		expect(calls).toHaveLength(0);
	});

	it('takes up to 8 mb and no more', async () => {
		expect(MAX_SCREENSHOT_BYTES).toBe(8 * 1024 * 1024);
		const big = new Uint8Array(MAX_SCREENSHOT_BYTES + 1);
		big.set(PNG);
		const tooBig = fakeCdn();
		expect(await uploadScreenshot(fileOf(big), { apiKey, fetchFn: tooBig.fetchFn })).toEqual({
			ok: false,
			reason: 'too_big'
		});
		expect(tooBig.calls).toHaveLength(0);

		const justRight = fakeCdn();
		const result = await uploadScreenshot(fileOf(big.subarray(0, MAX_SCREENSHOT_BYTES)), {
			apiKey,
			fetchFn: justRight.fetchFn
		});
		expect(result.ok).toBe(true);
		expect(sentFile(justRight.calls[0].init).size).toBe(MAX_SCREENSHOT_BYTES);
	});

	it('needs a key before anything else', async () => {
		const { fetchFn, calls } = fakeCdn();
		for (const key of [undefined, '']) {
			expect(await uploadScreenshot(fileOf(GIF), { apiKey: key, fetchFn })).toEqual({
				ok: false,
				reason: 'not_set_up'
			});
		}
		expect(calls).toHaveLength(0);
	});

	it('uses the base url option', async () => {
		const { fetchFn, calls } = fakeCdn();
		await uploadScreenshot(fileOf(PNG), { apiKey, fetchFn, baseUrl: 'http://localhost:4000/' });
		expect(calls[0].url).toBe('http://localhost:4000/api/v4/upload');
	});

	it('says quota when the cdn is out of storage', async () => {
		const { fetchFn } = fakeCdn(402, { code: 'quota_exceeded', error: 'Storage quota exceeded' });
		expect(await uploadScreenshot(fileOf(PNG), { apiKey, fetchFn })).toEqual({
			ok: false,
			reason: 'quota'
		});
		// the cdn uses 402 for its own size limit too
		const tooBig = fakeCdn(402, { code: 'file_too_large', error: 'File too large' });
		expect(await uploadScreenshot(fileOf(PNG), { apiKey, fetchFn: tooBig.fetchFn })).toEqual({
			ok: false,
			reason: 'too_big'
		});
	});

	it('says failed for a bad key, bad requests, outages and junk', async () => {
		const answers = [
			fakeCdn(401, { code: 'invalid_auth', error: 'Invalid API key' }),
			fakeCdn(400, { code: 'missing_parameter', error: 'file is missing' }),
			fakeCdn(422, { code: 'validation_failed', error: 'nope' }),
			fakeCdn(500, '<html>oops</html>'),
			fakeCdn(201, 'not json'),
			fakeCdn(201, { id: 'x' }),
			fakeCdn(201, { id: 'x', url: 'javascript:alert(1)' })
		];
		for (const { fetchFn } of answers) {
			expect(await uploadScreenshot(fileOf(PNG), { apiKey, fetchFn })).toEqual({
				ok: false,
				reason: 'failed'
			});
		}
		// a bad key only shows up in the logs
		expect(console.warn).toHaveBeenCalledWith('cdn upload failed:', 401, 'invalid_auth');
	});

	it('says failed when the request itself fails', async () => {
		for (const error of [
			new TypeError('fetch failed'),
			new DOMException('The operation timed out.', 'TimeoutError')
		]) {
			const fetchFn = (async () => {
				throw error;
			}) as typeof fetch;
			expect(await uploadScreenshot(fileOf(PNG), { apiKey, fetchFn })).toEqual({
				ok: false,
				reason: 'failed'
			});
		}
	});

	it('gives up after 30 seconds', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');
		await uploadScreenshot(fileOf(PNG), { apiKey, fetchFn: fakeCdn().fetchFn });
		expect(timeout).toHaveBeenCalledWith(30_000);
	});

	it('converts a real oversized PNG into a smaller resized WebP', async () => {
		const { default: sharp } = await import('sharp');
		const width = 2000;
		const height = 1000;
		const raw = Buffer.alloc(width * height * 3);
		let s = 123456789;
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				s = (s * 1664525 + 1013904223) >>> 0;
				const idx = (y * width + x) * 3;
				raw[idx] = ((x * 255) / width + (s & 15)) & 255;
				raw[idx + 1] = ((y * 255) / height + ((s >>> 8) & 15)) & 255;
				raw[idx + 2] = (128 + ((s >>> 16) & 31)) & 255;
			}
		}
		const largePng = await sharp(raw, { raw: { width, height, channels: 3 } })
			.png()
			.toBuffer();

		const { fetchFn, calls } = fakeCdn();
		const result = await uploadScreenshot(fileOf(largePng, 'cover.png', 'image/png'), {
			apiKey,
			fetchFn
		});
		expect(result.ok).toBe(true);
		const file = sentFile(calls[0].init);
		expect(file.name).toBe('screenshot.webp');
		expect(file.type).toBe('image/webp');
		expect(file.size).toBeLessThan(largePng.byteLength);
		const meta = await sharp(Buffer.from(await file.arrayBuffer())).metadata();
		expect(meta.format).toBe('webp');
		expect(meta.width).toBe(1600);
	});
});

describe('animated screenshots', () => {
	const chunk = (type: string, data: number[] = []) => [
		0,
		0,
		0,
		data.length,
		...new TextEncoder().encode(type),
		...data,
		0,
		0,
		0,
		0
	];
	const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
	const ihdr = chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
	const webpWith = (flags: number) => [
		...new TextEncoder().encode('RIFF'),
		0x30,
		0,
		0,
		0,
		...new TextEncoder().encode('WEBPVP8X'),
		10,
		0,
		0,
		0,
		flags,
		0,
		0,
		0
	];

	it('refuses animated pngs and webps, hq says screenshots cant move', async () => {
		const apng = [...pngSig, ...ihdr, ...chunk('acTL', [0, 0, 0, 2, 0, 0, 0, 0]), ...chunk('IDAT')];
		for (const bytes of [apng, webpWith(0x02)]) {
			const { fetchFn, calls } = fakeCdn();
			expect(await uploadScreenshot(fileOf(bytes), { apiKey, fetchFn })).toEqual({
				ok: false,
				reason: 'not_image'
			});
			expect(calls).toHaveLength(0);
		}
	});

	it('still takes still pngs and webps with the same headers', async () => {
		const png = [...pngSig, ...ihdr, ...chunk('IDAT'), ...chunk('acTL')];
		for (const bytes of [png, webpWith(0x10)]) {
			const { fetchFn } = fakeCdn();
			expect((await uploadScreenshot(fileOf(bytes), { apiKey, fetchFn })).ok).toBe(true);
		}
	});
});

describe('images that unpack into something huge', () => {
	it('uploads them as they are instead of unpacking them', async () => {
		const { default: sharp } = await import('sharp');
		const { convertImageToWebp } = await import('../src/lib/server/cdn.ts');
		const size = { width: 9000, height: 9000, channels: 3 as const, background: '#fff' };
		const huge = new Uint8Array(
			await sharp({ create: size, limitInputPixels: false }).png().toBuffer()
		);
		const out = await convertImageToWebp(huge, { ext: 'png', type: 'image/png' });
		expect(out).toEqual({ bytes: huge, ext: 'png', type: 'image/png' });
	});
});
