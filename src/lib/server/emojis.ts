import { extractSlackEmojiNames } from '#lib/markdown.ts';
import {
	bulkUpsertSlackEmojis,
	isHttpUrl,
	normalizeSlackEmojiCatalog,
	type NormalizedSlackEmoji
} from './emojiCatalog.ts';
import { getPrisma } from './prisma.ts';

export { normalizeSlackEmojiCatalog, type NormalizedSlackEmoji };

export interface SlackEmojiSearchResult {
	name: string;
	imageUrl: string;
	aliasOf: string | null;
}

interface CacheEntry {
	url: string | null;
	expiresAt: number;
}

const POSITIVE_TTL_MS = 15 * 60 * 1000;
const NEGATIVE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 10_000;

const globalForEmojis = globalThis as typeof globalThis & {
	slackEmojiCache?: Map<string, CacheEntry>;
	slackEmojiTablePopulated?: boolean;
};

function getCache(): Map<string, CacheEntry> {
	if (!globalForEmojis.slackEmojiCache) {
		globalForEmojis.slackEmojiCache = new Map();
	}
	return globalForEmojis.slackEmojiCache;
}

function setCached(name: string, url: string | null): void {
	const cache = getCache();
	if (cache.has(name)) cache.delete(name);
	cache.set(name, {
		url,
		expiresAt: Date.now() + (url ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS)
	});
	if (cache.size > MAX_CACHE_ENTRIES) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
}

export function clearSlackEmojiCache(): void {
	globalForEmojis.slackEmojiCache?.clear();
	globalForEmojis.slackEmojiTablePopulated = undefined;
}

/**
 * Bulk upsert normalized emojis into PostgreSQL `slack_emojis` via UNNEST arrays.
 */
export async function syncSlackEmojisToDb(
	entries: readonly NormalizedSlackEmoji[],
	chunkSize = 4000
): Promise<number> {
	const total = await bulkUpsertSlackEmojis(getPrisma(), entries, chunkSize);
	if (total > 0) {
		clearSlackEmojiCache();
		globalForEmojis.slackEmojiTablePopulated = true;
	}
	return total;
}

async function fetchCachetSingleEmoji(name: string): Promise<string | null> {
	try {
		const res = await fetch(`https://cachet.dunkirk.sh/emojis/${encodeURIComponent(name)}`, {
			signal: AbortSignal.timeout(2500)
		});
		if (!res.ok) return null;
		const data = (await res.json()) as { imageUrl?: unknown };
		return typeof data.imageUrl === 'string' && isHttpUrl(data.imageUrl) ? data.imageUrl : null;
	} catch {
		return null;
	}
}

/**
 * Look up a batch of custom Slack emoji names from PostgreSQL `slack_emojis`
 * (with in-memory LRU caching and optional Cachet fallback if the SQL table is empty/unconfigured).
 */
export async function lookupSlackEmojis(
	names: readonly string[],
	opts: { allowCachetFallback?: boolean } = {}
): Promise<Record<string, string>> {
	const clean = Array.from(
		new Set(names.map((n) => n.trim().toLowerCase()).filter((n) => n.length > 0 && n.length <= 64))
	).slice(0, 200);
	if (clean.length === 0) return {};

	const now = Date.now();
	const cache = getCache();
	const result: Record<string, string> = {};
	const missing: string[] = [];

	for (const name of clean) {
		const hit = cache.get(name);
		if (hit && hit.expiresAt > now) {
			if (hit.url) result[name] = hit.url;
		} else {
			missing.push(name);
		}
	}

	if (missing.length === 0) return result;

	let dbReady = false;
	try {
		const prisma = getPrisma();
		const rows = await prisma.slackEmoji.findMany({
			where: { name: { in: missing } },
			select: { name: true, imageUrl: true }
		});
		for (const row of rows) {
			result[row.name] = row.imageUrl;
			setCached(row.name, row.imageUrl);
		}
		if (rows.length > 0) {
			globalForEmojis.slackEmojiTablePopulated = true;
		}
		if (globalForEmojis.slackEmojiTablePopulated === undefined) {
			const anyRow = await prisma.slackEmoji.findFirst({ select: { name: true } });
			globalForEmojis.slackEmojiTablePopulated = Boolean(anyRow);
		}
		dbReady = Boolean(globalForEmojis.slackEmojiTablePopulated);
		if (dbReady) {
			for (const name of missing) {
				if (!(name in result)) setCached(name, null);
			}
			return result;
		}
	} catch {
		dbReady = false;
	}

	// Only fall back to Cachet when the SQL table is not configured or not seeded yet.
	if (opts.allowCachetFallback !== false && !dbReady) {
		const unresolved = missing.filter((n) => !(n in result)).slice(0, 24);
		await Promise.all(
			unresolved.map(async (name) => {
				const url = await fetchCachetSingleEmoji(name);
				if (url) result[name] = url;
				setCached(name, url);
			})
		);
	}

	return result;
}

/** Indexed SQL search by prefix/substring for emoji autocomplete. */
export async function searchSlackEmojis(
	query: string,
	limit = 24
): Promise<SlackEmojiSearchResult[]> {
	const q = query.trim().toLowerCase();
	if (!q) return [];
	const capped = Math.max(1, Math.min(50, limit));

	try {
		const prisma = getPrisma();
		const prefixRows = await prisma.slackEmoji.findMany({
			where: { name: { startsWith: q } },
			take: capped,
			orderBy: { name: 'asc' },
			select: { name: true, imageUrl: true, aliasOf: true }
		});
		if (prefixRows.length >= capped) return prefixRows;

		const seen = new Set(prefixRows.map((r) => r.name));
		const containsRows = await prisma.slackEmoji.findMany({
			where: {
				name: { contains: q, notIn: Array.from(seen) }
			},
			take: capped - prefixRows.length,
			orderBy: { name: 'asc' },
			select: { name: true, imageUrl: true, aliasOf: true }
		});
		return [...prefixRows, ...containsRows];
	} catch {
		return [];
	}
}

/** Extract all `:emoji:` tokens from Markdown and batch-resolve them on the server for SSR. */
export async function resolveMarkdownEmojis(source: string): Promise<Record<string, string>> {
	const names = extractSlackEmojiNames(source);
	if (names.length === 0) return {};
	return lookupSlackEmojis(names);
}
