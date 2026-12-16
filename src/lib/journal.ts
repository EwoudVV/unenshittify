export const JOURNAL_MIN_CHARS = 100;
export const JOURNAL_MIN_HOURS = 0.1;
export const JOURNAL_MAX_HOURS = 24;

const MD_IMAGE_RE = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const HTML_IMG_RE = /<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
const MD_LINK_RE = /\[([^\]]+)\]\([^)]+\)/g;
const RAW_URL_RE = /(?:https?:\/\/|www\.)\S+/gi;
const HTML_TAG_RE = /<[^>]+>/g;
const CUSTOM_EMOJI_RE = /:([a-z0-9_+-]{1,64}):/gi;
const ONE_DECIMAL_RE = /^\d+(?:\.\d)?$/;

/**
 * Required number of embedded images for a journal entry given logged hours:
 * P(h) = max(2, ceil(2 * sqrt(h)))
 */
export function requiredJournalImages(hours: number): number {
	const safeHours = Number.isFinite(hours) && hours > 0 ? hours : 0;
	return Math.max(2, Math.ceil(2 * Math.sqrt(safeHours)));
}

/**
 * Count embedded markdown images and HTML <img> tags in a journal entry body.
 */
export function countJournalImages(content: string): number {
	if (!content) return 0;
	let count = 0;
	MD_IMAGE_RE.lastIndex = 0;
	while (MD_IMAGE_RE.exec(content) !== null) count++;
	HTML_IMG_RE.lastIndex = 0;
	while (HTML_IMG_RE.exec(content) !== null) count++;
	return count;
}

/**
 * Measure meaningful character count of a journal body by stripping images,
 * URLs, HTML tags, and markdown formatting, and counting each `:emoji:` token as 1 character.
 */
export function countJournalChars(content: string): number {
	if (!content) return 0;

	let text = content
		// Remove markdown images and HTML img tags completely
		.replace(MD_IMAGE_RE, '')
		.replace(HTML_IMG_RE, '')
		// Replace markdown links [label](url) with just label
		.replace(MD_LINK_RE, '$1')
		// Strip standalone URLs
		.replace(RAW_URL_RE, '');

	// Strip HTML tags repeatedly in case of nested fragments
	let prev: string;
	do {
		prev = text;
		text = text.replace(HTML_TAG_RE, '');
	} while (text !== prev);

	// Count custom emojis (:xyz:) as a single character
	text = text.replace(CUSTOM_EMOJI_RE, '\u263A');

	// Strip markdown formatting syntax
	text = text
		.replace(/```[^\n]*\n?/g, '')
		.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
		.replace(/^[ \t]{0,3}>[ \t]?/gm, '')
		.replace(/^[ \t]{0,3}(?:[-*+]|\d+\.)[ \t]+/gm, '')
		.replace(/(\*\*|__|~~|\*|_|`)/g, '');

	return text.replace(/\s+/g, ' ').trim().length;
}

/**
 * Check that a raw hours string is a non-negative number with at most 1 decimal place.
 */
export function isOneDecimalHours(raw: string): boolean {
	return ONE_DECIMAL_RE.test(raw.trim());
}
