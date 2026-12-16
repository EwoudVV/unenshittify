import DOMPurify from 'isomorphic-dompurify';
import katex from 'katex';
import { Marked, Renderer, type RendererObject, type Tokens } from 'marked';
import {
	ensureHighlightLang,
	getCodeLangLogoSvg,
	highlightCodeVsCode,
	isHighlightLangLoaded
} from './codeHighlight.ts';
import { ICON_COPY } from './components/ui/builtin-icons.ts';

export interface RenderMarkdownOptions {
	/** Resolved map of Slack custom emoji name -> CDN image URL. */
	emojis?: Readonly<Record<string, string>>;
	/** Allow raw HTML tags in Markdown input. Defaults to false (escaped). */
	allowHtml?: boolean;
	/** Preserve single newlines as <br> (GFM breaks). Defaults to false. */
	breaks?: boolean;
}

interface MathSegment {
	tex: string;
	displayMode: boolean;
}

interface ScanResult {
	protectedSource: string;
	math: MathSegment[];
	emojiNames: string[];
	codeLangs: string[];
}

interface RenderContext {
	emojis: Readonly<Record<string, string>>;
	allowHtml: boolean;
	codeBlocks: string[];
}

const MAX_RENDER_CACHE = 128;
const MAX_MATH_CACHE = 256;
const MAX_SCAN_CACHE = 32;
const KATEX_MAX_SIZE_EM = 10;
const KATEX_MAX_EXPAND = 1000;

const renderCache = new Map<string, string>();
const mathCache = new Map<string, string>();
const scanCache = new Map<string, ScanResult>();

const SENTINEL_START = '\uE000M';
const CODE_SENTINEL_START = '\uE000C';
const SENTINEL_END = '\uE001';

let activeCtx: RenderContext = { emojis: {}, allowHtml: false, codeBlocks: [] };

function setBoundedCache<V>(cache: Map<string, V>, key: string, value: V, max: number) {
	if (cache.has(key)) cache.delete(key);
	cache.set(key, value);
	if (cache.size > max) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
}

function escapeHtml(raw: string): string {
	return raw
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

const NAMED_URL_ENTITIES: Record<string, string> = {
	colon: ':',
	tab: '\t',
	newline: '\n',
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' '
};

function decodeHtmlEntities(raw: string): string {
	let current = raw;
	for (let pass = 0; pass < 2; pass++) {
		const next = current
			.replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
				const cp = Number.parseInt(hex, 16);
				return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
			})
			.replace(/&#([0-9]+);?/g, (_m, dec: string) => {
				const cp = Number.parseInt(dec, 10);
				return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
			})
			.replace(/&([a-z]+);?/gi, (m, name: string) => {
				const key = name.toLowerCase();
				return Object.hasOwn(NAMED_URL_ENTITIES, key) ? NAMED_URL_ENTITIES[key] : m;
			});
		if (next === current) break;
		current = next;
	}
	return current;
}

function isSafeUrl(href: string | null | undefined): boolean {
	if (!href || typeof href !== 'string') return false;
	// Decode HTML character references and strip ASCII control chars/whitespace before
	// checking the scheme, since browsers decode `javascript&#58;` / control chars on click.
	const decoded = decodeHtmlEntities(href)
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u0020\u007f]+/g, '')
		.trim();
	if (!decoded) return false;
	if (decoded.startsWith('#')) return true;
	if (decoded.startsWith('/') && !decoded.startsWith('//') && !decoded.startsWith('/\\')) {
		return true;
	}
	const colon = decoded.indexOf(':');
	if (colon === -1) return true;
	const proto = decoded.slice(0, colon + 1).toLowerCase();
	return proto === 'http:' || proto === 'https:' || proto === 'mailto:';
}

function sanitizeMarkdownHtml(html: string, allowHtml: boolean): string {
	if (DOMPurify.isSupported) {
		return DOMPurify.sanitize(html, {
			USE_PROFILES: { html: true },
			FORBID_TAGS: [
				'style',
				'iframe',
				'object',
				'embed',
				'script',
				'form',
				'button',
				'base',
				'meta',
				'link',
				'svg',
				'animate',
				'math',
				'template'
			]
		});
	}
	// Fail-closed if an environment lacks DOM support: never pass raw unsanitized user HTML.
	return allowHtml ? escapeHtml(html) : html;
}

function isBoundaryWordOrSlash(ch: string | undefined): boolean {
	if (!ch) return false;
	const code = ch.charCodeAt(0);
	return (
		(code >= 48 && code <= 57) || // 0-9
		(code >= 65 && code <= 90) || // A-Z
		(code >= 97 && code <= 122) || // a-z
		code === 47 // /
	);
}

function isEmojiNameChar(code: number): boolean {
	return (
		(code >= 48 && code <= 57) || // 0-9
		(code >= 65 && code <= 90) || // A-Z
		(code >= 97 && code <= 122) || // a-z
		code === 95 || // _
		code === 45 || // -
		code === 43 // +
	);
}

function injectSlackEmojis(escapedText: string, emojis: Readonly<Record<string, string>>): string {
	let firstColon = escapedText.indexOf(':');
	if (firstColon === -1) return escapedText;

	let out = '';
	let cursor = 0;
	const len = escapedText.length;

	while (firstColon !== -1 && firstColon < len - 2) {
		const prevCh = firstColon > 0 ? escapedText[firstColon - 1] : undefined;
		if (isBoundaryWordOrSlash(prevCh)) {
			firstColon = escapedText.indexOf(':', firstColon + 1);
			continue;
		}

		let end = firstColon + 1;
		while (
			end < len &&
			end - firstColon - 1 <= 64 &&
			isEmojiNameChar(escapedText.charCodeAt(end))
		) {
			end++;
		}

		const nameLen = end - firstColon - 1;
		if (
			nameLen > 0 &&
			end < len &&
			escapedText[end] === ':' &&
			!isBoundaryWordOrSlash(escapedText[end + 1])
		) {
			const rawName = escapedText.slice(firstColon + 1, end);
			const key = rawName.toLowerCase();
			const url = Object.hasOwn(emojis, key) ? emojis[key] : undefined;
			if (typeof url === 'string' && isSafeUrl(url)) {
				const safeUrl = escapeHtml(url);
				const safeName = escapeHtml(rawName);
				out +=
					escapedText.slice(cursor, firstColon) +
					`<img class="md-emoji" src="${safeUrl}" alt=":${safeName}:" title=":${safeName}:" loading="lazy" decoding="async" />`;
				cursor = end + 1;
				firstColon = escapedText.indexOf(':', cursor);
				continue;
			}
		}

		firstColon = escapedText.indexOf(':', firstColon + 1);
	}

	if (cursor === 0) return escapedText;
	return out + escapedText.slice(cursor);
}

function clampEmValue(_whole: string, prefix: string, numStr: string): string {
	const n = Number.parseFloat(numStr);
	if (!Number.isFinite(n)) return `${prefix}0em`;
	if (n > KATEX_MAX_SIZE_EM) return `${prefix}${KATEX_MAX_SIZE_EM}em`;
	if (n < -KATEX_MAX_SIZE_EM) return `${prefix}-${KATEX_MAX_SIZE_EM}em`;
	return `${prefix}${numStr}em`;
}

function clampKatexSizes(katexHtml: string): string {
	const clampInFragment = (frag: string) =>
		frag.replace(/(["':\s(])(-?\d+(?:\.\d+)?)em\b/g, clampEmValue);
	const annStart = katexHtml.indexOf('<annotation');
	const annEnd = annStart === -1 ? -1 : katexHtml.indexOf('</annotation>', annStart);
	if (annStart === -1 || annEnd === -1) return clampInFragment(katexHtml);
	const splitEnd = annEnd + '</annotation>'.length;
	return (
		clampInFragment(katexHtml.slice(0, annStart)) +
		katexHtml.slice(annStart, splitEnd) +
		clampInFragment(katexHtml.slice(splitEnd))
	);
}

function renderKatexCached(tex: string, displayMode: boolean): string {
	const key = `${displayMode ? 'D' : 'I'}:${tex}`;
	const hit = mathCache.get(key);
	if (hit !== undefined) return hit;

	let rendered: string;
	try {
		const html = clampKatexSizes(
			katex.renderToString(tex, {
				displayMode,
				throwOnError: false,
				strict: 'ignore',
				output: 'htmlAndMathml',
				maxSize: KATEX_MAX_SIZE_EM,
				maxExpand: KATEX_MAX_EXPAND,
				trust: false
			})
		);
		rendered = displayMode
			? `<div class="md-math-display">${html}</div>`
			: `<span class="md-math-inline">${html}</span>`;
	} catch {
		rendered = escapeHtml(displayMode ? `$$${tex}$$` : `$${tex}$`);
	}

	setBoundedCache(mathCache, key, rendered, MAX_MATH_CACHE);
	return rendered;
}

const COPY_PATH = typeof ICON_COPY === 'string' ? ICON_COPY : '';

const rendererOverrides: RendererObject = {
	code({ text, lang }: Tokens.Code): string {
		const clean = text.replace(/\n$/, '');
		const displayLang = (lang || '').trim().split(/\s+/)[0] || 'text';
		const { html } = highlightCodeVsCode(clean, displayLang);
		const safeLang = escapeHtml(displayLang);
		const logoSvg = getCodeLangLogoSvg(displayLang);
		const card =
			`<div class="md-code" data-lang="${safeLang}">` +
			html +
			`<div class="md-code-foot">` +
			`<span class="md-code-lang">${logoSvg}<span>${safeLang}</span></span>` +
			`<button type="button" class="md-code-copy" title="Copy code" aria-label="Copy ${safeLang} code">` +
			`<svg class="md-code-ico" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${COPY_PATH}"/></svg>` +
			`</button>` +
			`</div>` +
			`</div>\n`;
		const id = activeCtx.codeBlocks.length;
		activeCtx.codeBlocks.push(card);
		return `${CODE_SENTINEL_START}${id}${SENTINEL_END}\n`;
	},

	html({ text }: Tokens.HTML | Tokens.Tag): string {
		return activeCtx.allowHtml ? text : escapeHtml(text);
	},

	link(token: Tokens.Link): string | false {
		if (!isSafeUrl(token.href)) {
			return this.parser.parseInline(token.tokens);
		}
		return false;
	},

	image(token: Tokens.Image): string | false {
		if (!isSafeUrl(token.href)) {
			return escapeHtml(token.text || '');
		}
		return false;
	},

	text(token: Tokens.Text | Tokens.Escape): string {
		if ('tokens' in token && token.tokens) {
			return this.parser.parseInline(token.tokens);
		}
		const base = Renderer.prototype.text.call(this, token);
		return injectSlackEmojis(base, activeCtx.emojis);
	}
};

const sharedMarked = new Marked({ gfm: true, breaks: false, renderer: rendererOverrides });
const sharedMarkedBreaks = new Marked({ gfm: true, breaks: true, renderer: rendererOverrides });

function countRun(str: string, idx: number, ch: string): number {
	let n = 0;
	while (idx + n < str.length && str[idx + n] === ch) n++;
	return n;
}

/**
 * Scan Markdown once: leave fenced code / inline code untouched and swap
 * LaTeX blocks (`$$...$$`, `\[...\]`, `\( ... \)`, `$...$`, ```math) for placeholders.
 */
function scanAndProtectMath(
	source: string,
	extractEmojiInto?: Set<string>,
	extractLangsInto?: Set<string>
): { protectedSource: string; math: MathSegment[] } {
	const math: MathSegment[] = [];
	const parts: string[] = [];
	const len = source.length;
	let i = 0;
	let chunkStart = 0;

	const pushMath = (replaceFrom: number, replaceTo: number, tex: string, displayMode: boolean) => {
		if (replaceFrom > chunkStart) {
			const rawSlice = source.slice(chunkStart, replaceFrom);
			if (extractEmojiInto) scanEmojisFromPlainSlice(rawSlice, extractEmojiInto);
			parts.push(rawSlice);
		}
		const id = math.length;
		math.push({ tex: tex.trim(), displayMode });
		parts.push(`${SENTINEL_START}${id}${SENTINEL_END}`);
		chunkStart = replaceTo;
		i = replaceTo;
	};

	while (i < len) {
		const ch = source[i];
		const atLineStart = i === 0 || source[i - 1] === '\n';

		// Fenced code blocks (``` or ~~~), including 0-3 leading spaces at line start.
		if (atLineStart) {
			let lead = i;
			while (lead < len && lead - i < 3 && source[lead] === ' ') lead++;
			const fenceChar = source[lead];
			if (fenceChar === '`' || fenceChar === '~') {
				const fenceLen = countRun(source, lead, fenceChar);
				if (fenceLen >= 3) {
					const infoEnd = source.indexOf('\n', lead + fenceLen);
					const info = (
						infoEnd === -1 ? source.slice(lead + fenceLen) : source.slice(lead + fenceLen, infoEnd)
					)
						.trim()
						.toLowerCase();

					let searchPos = infoEnd === -1 ? len : infoEnd + 1;
					let closeLineStart = -1;
					let closeEnd = len;

					while (searchPos < len) {
						let cl = searchPos;
						while (cl < len && cl - searchPos < 3 && source[cl] === ' ') cl++;
						if (countRun(source, cl, fenceChar) >= fenceLen) {
							let tail = cl + countRun(source, cl, fenceChar);
							while (tail < len && (source[tail] === ' ' || source[tail] === '\t')) tail++;
							if (tail === len || source[tail] === '\n' || source[tail] === '\r') {
								closeLineStart = searchPos;
								closeEnd =
									tail < len && source[tail] === '\r' && source[tail + 1] === '\n'
										? tail + 2
										: tail < len && source[tail] === '\n'
											? tail + 1
											: tail;
								break;
							}
						}
						const nextNl = source.indexOf('\n', searchPos);
						if (nextNl === -1) break;
						searchPos = nextNl + 1;
					}

					const isMathFence = info === 'math' || info === 'latex' || info === 'katex';
					if (isMathFence && infoEnd !== -1 && closeLineStart !== -1) {
						const body = source.slice(infoEnd + 1, closeLineStart);
						pushMath(i, closeEnd, body, true);
						continue;
					}

					if (extractLangsInto && info) {
						const langToken = info.split(/\s+/)[0];
						if (langToken) extractLangsInto.add(langToken);
					}

					// Non-math fenced code block: keep completely untouched.
					const targetEnd = closeLineStart === -1 ? len : closeEnd;
					if (extractEmojiInto && i > chunkStart) {
						scanEmojisFromPlainSlice(source.slice(chunkStart, i), extractEmojiInto);
					}
					parts.push(source.slice(chunkStart, targetEnd));
					chunkStart = targetEnd;
					i = targetEnd;
					continue;
				}
			}
		}

		// Inline code spans (`...`).
		if (ch === '`') {
			const ticks = countRun(source, i, '`');
			let j = i + ticks;
			let foundClose = -1;
			while (j < len) {
				if (source[j] === '`') {
					const run = countRun(source, j, '`');
					if (run === ticks) {
						foundClose = j + run;
						break;
					}
					j += run;
				} else {
					j++;
				}
			}
			if (foundClose !== -1) {
				if (extractEmojiInto && i > chunkStart) {
					scanEmojisFromPlainSlice(source.slice(chunkStart, i), extractEmojiInto);
				}
				parts.push(source.slice(chunkStart, foundClose));
				chunkStart = foundClose;
				i = foundClose;
				continue;
			}
			i += ticks;
			continue;
		}

		// Escapes (\$ or \\ or \:).
		if (ch === '\\' && i + 1 < len) {
			const next = source[i + 1];
			if (next === '[' || next === '(') {
				const closeSeq = next === '[' ? '\\]' : '\\)';
				const closeIdx = source.indexOf(closeSeq, i + 2);
				if (closeIdx !== -1) {
					const body = source.slice(i + 2, closeIdx);
					if (next === '[' || !body.includes('\n')) {
						pushMath(i, closeIdx + 2, body, next === '[');
						continue;
					}
				}
			} else if (next === ':' && extractEmojiInto) {
				if (i > chunkStart) {
					scanEmojisFromPlainSlice(source.slice(chunkStart, i), extractEmojiInto);
				}
				parts.push(source.slice(chunkStart, i + 2));
				chunkStart = i + 2;
				i += 2;
				continue;
			}
			i += 2;
			continue;
		}

		// Display $$...$$ or inline $...$ math.
		if (ch === '$') {
			const dollars = countRun(source, i, '$');
			if (dollars === 2) {
				let j = i + 2;
				while (j < len) {
					if (source[j] === '\\') {
						j += 2;
						continue;
					}
					if (source[j] === '$' && source[j + 1] === '$') {
						const body = source.slice(i + 2, j);
						if (body.trim().length > 0) {
							pushMath(i, j + 2, body, true);
							break;
						}
					}
					j++;
				}
				if (chunkStart === i || i < chunkStart) continue;
				i += 2;
				continue;
			}

			if (dollars === 1) {
				const afterOpen = source[i + 1];
				if (afterOpen && afterOpen !== ' ' && afterOpen !== '\t' && afterOpen !== '\n') {
					let j = i + 1;
					let matchedClose = -1;
					while (j < len) {
						const c = source[j];
						if (c === '\n') break;
						if (c === '\\') {
							j += 2;
							continue;
						}
						if (c === '$') {
							const beforeClose = source[j - 1];
							const afterClose = source[j + 1];
							const validClose =
								beforeClose !== ' ' &&
								beforeClose !== '\t' &&
								(!afterClose || afterClose.charCodeAt(0) < 48 || afterClose.charCodeAt(0) > 57);
							if (validClose) {
								matchedClose = j;
							}
							break;
						}
						j++;
					}
					if (matchedClose !== -1) {
						pushMath(i, matchedClose + 1, source.slice(i + 1, matchedClose), false);
						continue;
					}
				}
			}
			i += dollars;
			continue;
		}

		i++;
	}

	if (chunkStart < len) {
		const tail = source.slice(chunkStart);
		if (extractEmojiInto) scanEmojisFromPlainSlice(tail, extractEmojiInto);
		parts.push(tail);
	}

	return {
		protectedSource: math.length === 0 ? source : parts.join(''),
		math
	};
}

function scanEmojisFromPlainSlice(slice: string, target: Set<string>): void {
	let idx = slice.indexOf(':');
	const len = slice.length;
	while (idx !== -1 && idx < len - 2) {
		const prevCh = idx > 0 ? slice[idx - 1] : undefined;
		if (isBoundaryWordOrSlash(prevCh)) {
			idx = slice.indexOf(':', idx + 1);
			continue;
		}
		let end = idx + 1;
		while (end < len && end - idx - 1 <= 64 && isEmojiNameChar(slice.charCodeAt(end))) {
			end++;
		}
		if (
			end > idx + 1 &&
			end < len &&
			slice[end] === ':' &&
			!isBoundaryWordOrSlash(slice[end + 1])
		) {
			target.add(slice.slice(idx + 1, end).toLowerCase());
			idx = slice.indexOf(':', end + 1);
			continue;
		}
		idx = slice.indexOf(':', idx + 1);
	}
}

function getScan(source: string): ScanResult {
	const cached = scanCache.get(source);
	if (cached) return cached;

	const emojiSet = source.includes(':') ? new Set<string>() : undefined;
	const langSet = source.includes('```') || source.includes('~~~') ? new Set<string>() : undefined;
	const { protectedSource, math } = scanAndProtectMath(source, emojiSet, langSet);

	const result: ScanResult = {
		protectedSource,
		math,
		emojiNames: emojiSet ? Array.from(emojiSet) : [],
		codeLangs: langSet ? Array.from(langSet) : []
	};
	setBoundedCache(scanCache, source, result, MAX_SCAN_CACHE);
	return result;
}

/**
 * Extract unique custom Slack `:emoji_name:` tokens from Markdown prose,
 * ignoring code blocks, inline code spans, URLs, and LaTeX blocks.
 */
export function extractSlackEmojiNames(source: string): string[] {
	if (!source || !source.includes(':')) return [];
	return getScan(source).emojiNames;
}

/**
 * Ensure any fenced code block languages present in `source` have their
 * precompiled VS Code TextMate grammar loaded in Shiki. Returns true if new grammars loaded.
 */
export async function ensureMarkdownCodeLangs(source: string): Promise<boolean> {
	if (!source || (!source.includes('```') && !source.includes('~~~'))) return false;
	const { codeLangs } = getScan(source);
	if (codeLangs.length === 0) return false;
	const unloaded = codeLangs.filter((lang) => !isHighlightLangLoaded(lang));
	if (unloaded.length === 0) return false;
	const results = await Promise.all(unloaded.map((lang) => ensureHighlightLang(lang)));
	if (results.some(Boolean)) {
		renderCache.clear();
		return true;
	}
	return false;
}

/**
 * Render Markdown with KaTeX LaTeX math and Hack Club Slack custom `:emoji:` tokens.
 * Optimized with a single-pass shared scan cache, shared Marked instance, and bounded LRU caches.
 */
export function renderMarkdown(source: string, opts: RenderMarkdownOptions = {}): string {
	if (!source) return '';
	const emojis = opts.emojis ?? {};
	const allowHtml = Boolean(opts.allowHtml);
	const breaks = Boolean(opts.breaks);

	const scan = getScan(source);
	const usedNames = scan.emojiNames;
	const emojiSig =
		usedNames.length === 0
			? ''
			: usedNames.map((n) => `${n}=${Object.hasOwn(emojis, n) ? (emojis[n] ?? '') : ''}`).join('&');
	const cacheKey = `${allowHtml ? 1 : 0}:${breaks ? 1 : 0}:${emojiSig}\0${source}`;

	const cached = renderCache.get(cacheKey);
	if (cached !== undefined) return cached;

	const { protectedSource, math } = scan;
	const prevCtx = activeCtx;
	const codeBlocks: string[] = [];
	activeCtx = { emojis, allowHtml, codeBlocks };

	let html: string;
	try {
		const parser = breaks ? sharedMarkedBreaks : sharedMarked;
		html = parser.parse(protectedSource, { async: false });
	} finally {
		activeCtx = prevCtx;
	}

	html = sanitizeMarkdownHtml(html, allowHtml);

	if (codeBlocks.length > 0) {
		html = html.replace(/\uE000C(\d+)\uE001/g, (_whole, idxStr: string) => {
			return codeBlocks[Number(idxStr)] ?? '';
		});
	}

	if (math.length > 0) {
		// Unwrap standalone <p> around block math so <div class="md-math-display"> stays valid HTML.
		html = html.replace(/<p>\s*\uE000M(\d+)\uE001\s*<\/p>/g, (whole, idxStr: string) => {
			const seg = math[Number(idxStr)];
			if (!seg) return whole;
			return seg.displayMode
				? renderKatexCached(seg.tex, true)
				: `<p>${renderKatexCached(seg.tex, false)}</p>`;
		});
		html = html.replace(/\uE000M(\d+)\uE001/g, (_whole, idxStr: string) => {
			const seg = math[Number(idxStr)];
			return seg ? renderKatexCached(seg.tex, seg.displayMode) : '';
		});
	}

	setBoundedCache(renderCache, cacheKey, html, MAX_RENDER_CACHE);
	return html;
}

/**
 * Async variant that ensures any fenced code languages in `source` are loaded in Shiki
 * before rendering (ideal for SSR routes or tests wanting full syntax highlighting on first call).
 */
export async function renderMarkdownAsync(
	source: string,
	opts: RenderMarkdownOptions = {}
): Promise<string> {
	await ensureMarkdownCodeLangs(source);
	return renderMarkdown(source, opts);
}

/**
 * Escapes plain text and replaces `:emoji_name:` tokens with Slack custom emoji `<img>` tags.
 */
export function renderInlineEmojis(
	text: string,
	emojis: Readonly<Record<string, string>> = {}
): string {
	const escaped = escapeHtml(text);
	if (!text.includes(':')) return escaped;
	return injectSlackEmojis(escaped, emojis);
}
