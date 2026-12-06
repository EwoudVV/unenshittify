import { extractSlackEmojiNames } from '#lib/markdown.ts';
import {
	bulkUpsertSlackEmojis,
	normalizeSlackEmojiCatalog,
	type NormalizedSlackEmoji
} from './emojiCatalog.ts';
import { getPrisma } from './prisma.ts';

export { normalizeSlackEmojiCatalog, type NormalizedSlackEmoji };

export const CACHET_EMOJIS_URL = 'https://cachet.dunkirk.sh/emojis';

const POSITIVE_TTL_MS = 15 * 60 * 1000;
const NEGATIVE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 10_000;
const EMOJI_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;

export interface SlackEmojiSearchResult {
	name: string;
	imageUrl: string;
	aliasOf: string | null;
}

interface CacheEntry {
	url: string | null;
	expiresAt: number;
}

const globalForEmojis = globalThis as typeof globalThis & {
	slackEmojiCache?: Map<string, CacheEntry>;
	slackEmojiTablePopulated?: boolean;
	cachetCatalogCache?: Map<string, string>;
	cachetCatalogFetchedAt?: number;
	pendingCatalogSync?: Promise<number> | null;
	emojiSyncTimer?: ReturnType<typeof setInterval>;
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
	globalForEmojis.cachetCatalogCache = undefined;
	globalForEmojis.cachetCatalogFetchedAt = undefined;
}

/** Bulk upsert normalized emojis into PostgreSQL `slack_emojis` via UNNEST arrays. */
export async function syncSlackEmojisToDb(
	entries: readonly NormalizedSlackEmoji[],
	chunkSize = 4000
): Promise<number> {
	const total = await bulkUpsertSlackEmojis(getPrisma(), entries, chunkSize);
	if (total > 0) {
		globalForEmojis.slackEmojiCache?.clear();
		globalForEmojis.slackEmojiTablePopulated = true;
	}
	return total;
}

function updateInMemoryCatalog(entries: readonly NormalizedSlackEmoji[]): void {
	const map = new Map<string, string>();
	for (const entry of entries) {
		map.set(entry.name, entry.imageUrl);
	}
	globalForEmojis.cachetCatalogCache = map;
	globalForEmojis.cachetCatalogFetchedAt = Date.now();
}

async function fetchCachetCatalog(): Promise<NormalizedSlackEmoji[]> {
	const res = await fetch(CACHET_EMOJIS_URL, {
		signal: AbortSignal.timeout(30_000)
	});
	if (!res.ok) {
		throw new Error(`Cachet fetch failed: ${res.status} ${res.statusText}`);
	}
	const raw = await res.json();
	const normalized = normalizeSlackEmojiCatalog(raw);
	updateInMemoryCatalog(normalized);
	return normalized;
}

/**
 * Sync the full emoji catalog from `cachet.dunkirk.sh` into PostgreSQL `slack_emojis`
 * (single-flight so concurrent requests never stampede Cachet).
 */
export async function syncCachetEmojisToDb(
	opts: { force?: boolean; maxAgeMs?: number } = {}
): Promise<number> {
	if (globalForEmojis.pendingCatalogSync) {
		return globalForEmojis.pendingCatalogSync;
	}

	const maxAgeMs = opts.maxAgeMs ?? EMOJI_SYNC_INTERVAL_MS;
	const run = (async () => {
		let hasDb = false;
		try {
			const prisma = getPrisma();
			hasDb = true;
			if (!opts.force) {
				const stats = await prisma.slackEmoji.aggregate({
					_max: { updatedAt: true },
					_count: { name: true }
				});
				const count = stats._count.name;
				const latest = stats._max.updatedAt?.getTime() ?? 0;
				if (count > 0 && Date.now() - latest < maxAgeMs) {
					globalForEmojis.slackEmojiTablePopulated = true;
					return 0;
				}
			}
		} catch {
			hasDb = false;
		}

		// If DB is unavailable, avoid hammering Cachet if we already warmed in-memory recently.
		if (
			!hasDb &&
			!opts.force &&
			globalForEmojis.cachetCatalogCache &&
			globalForEmojis.cachetCatalogFetchedAt &&
			Date.now() - globalForEmojis.cachetCatalogFetchedAt < maxAgeMs
		) {
			return 0;
		}

		const entries = await fetchCachetCatalog();
		if (entries.length === 0) return 0;

		if (hasDb) {
			return syncSlackEmojisToDb(entries);
		}
		return entries.length;
	})().finally(() => {
		globalForEmojis.pendingCatalogSync = null;
	});

	globalForEmojis.pendingCatalogSync = run;
	return run;
}

/** Start periodic background Cachet -> PostgreSQL emoji catalog sync on server boot. */
export function startEmojiSync(): void {
	if (globalForEmojis.emojiSyncTimer) return;

	void syncCachetEmojisToDb().catch((err) => {
		console.warn('Initial Cachet emoji sync failed:', err);
	});

	globalForEmojis.emojiSyncTimer = setInterval(() => {
		void syncCachetEmojisToDb().catch((err) => {
			console.warn('Scheduled Cachet emoji sync failed:', err);
		});
	}, EMOJI_SYNC_INTERVAL_MS);
	globalForEmojis.emojiSyncTimer.unref?.();
}

/** Stop periodic background Cachet emoji sync during graceful shutdown. */
export function stopEmojiSync(): void {
	if (globalForEmojis.emojiSyncTimer) {
		clearInterval(globalForEmojis.emojiSyncTimer);
		globalForEmojis.emojiSyncTimer = undefined;
	}
}

const PROTOTYPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Look up a batch of custom emoji names from PostgreSQL `slack_emojis` (synced from Cachet),
 * falling back to a single-flight Cachet catalog sync + in-memory map if the table is still empty.
 */
export async function lookupSlackEmojis(
	names: readonly string[],
	opts: { allowCachetFallback?: boolean } = {}
): Promise<Record<string, string>> {
	const clean = Array.from(
		new Set(
			names
				.map((n) => n.trim().toLowerCase())
				.filter((n) => n.length > 0 && n.length <= 64 && !PROTOTYPE_KEYS.has(n))
		)
	).slice(0, 200);
	if (clean.length === 0) return {};

	const now = Date.now();
	const cache = getCache();
	const result: Record<string, string> = Object.create(null) as Record<string, string>;
	const missing: string[] = [];

	for (const name of clean) {
		const hit = cache.get(name);
		if (hit && hit.expiresAt > now) {
			if (hit.url) result[name] = hit.url;
		} else {
			missing.push(name);
		}
	}

	if (missing.length === 0) return { ...result };

	let dbReady = false;
	try {
		const prisma = getPrisma();
		const rows = await prisma.slackEmoji.findMany({
			where: { name: { in: missing } },
			select: { name: true, imageUrl: true }
		});
		for (const row of rows) {
			if (!PROTOTYPE_KEYS.has(row.name)) {
				result[row.name] = row.imageUrl;
				setCached(row.name, row.imageUrl);
			}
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
				if (!Object.hasOwn(result, name)) setCached(name, null);
			}
			return { ...result };
		}
	} catch {
		dbReady = false;
	}

	// Table is empty or DB isn't configured: perform at most one single-flight catalog sync
	// from Cachet rather than hitting Cachet once per emoji name.
	if (opts.allowCachetFallback !== false && !dbReady) {
		try {
			await syncCachetEmojisToDb();
		} catch {
			// Best effort fallback; callers keep plain :name: text if Cachet is unreachable.
		}
		const catalog = globalForEmojis.cachetCatalogCache;
		if (catalog) {
			for (const name of missing) {
				const url = catalog.get(name) ?? null;
				if (url) result[name] = url;
				setCached(name, url);
			}
		}
	}

	return { ...result };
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
