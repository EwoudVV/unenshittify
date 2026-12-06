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
const CACHET_FETCH_TIMEOUT_MS = 15_000;
const CACHET_INITIAL_BACKOFF_MS = 3 * 60 * 1000;
const CACHET_MAX_BACKOFF_MS = 30 * 60 * 1000;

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
	cachetBackoffUntil?: number;
	cachetConsecutiveFailures?: number;
	pendingCatalogSync?: Promise<number> | null;
	emojiSyncTimer?: ReturnType<typeof setInterval>;
	emojiRetryTimer?: ReturnType<typeof setTimeout>;
	emojiSyncStarted?: boolean;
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
	globalForEmojis.cachetBackoffUntil = undefined;
	globalForEmojis.cachetConsecutiveFailures = undefined;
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

function recordCachetFailure(): void {
	const failures = (globalForEmojis.cachetConsecutiveFailures ?? 0) + 1;
	globalForEmojis.cachetConsecutiveFailures = failures;
	const backoff = Math.min(
		CACHET_MAX_BACKOFF_MS,
		CACHET_INITIAL_BACKOFF_MS * 2 ** Math.min(failures - 1, 4)
	);
	globalForEmojis.cachetBackoffUntil = Date.now() + backoff;
}

async function fetchCachetCatalog(): Promise<NormalizedSlackEmoji[]> {
	const res = await fetch(CACHET_EMOJIS_URL, {
		headers: { 'accept-encoding': 'br, gzip, deflate' },
		signal: AbortSignal.timeout(CACHET_FETCH_TIMEOUT_MS)
	});
	if (!res.ok) {
		throw new Error(`Cachet fetch failed: ${res.status} ${res.statusText}`);
	}
	const raw = JSON.parse(await res.text()) as unknown;
	const normalized = normalizeSlackEmojiCatalog(raw);
	updateInMemoryCatalog(normalized);
	return normalized;
}

/**
 * Sync the full emoji catalog from `cachet.dunkirk.sh` into PostgreSQL `slack_emojis`
 * (single-flight with failure backoff so Cachet outages never stampede or hang requests).
 */
export async function syncCachetEmojisToDb(
	opts: { force?: boolean; maxAgeMs?: number } = {}
): Promise<number> {
	if (globalForEmojis.pendingCatalogSync) {
		return globalForEmojis.pendingCatalogSync;
	}

	if (
		!opts.force &&
		globalForEmojis.cachetBackoffUntil &&
		Date.now() < globalForEmojis.cachetBackoffUntil
	) {
		return 0;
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

		let entries: NormalizedSlackEmoji[];
		try {
			entries = await fetchCachetCatalog();
		} catch (err) {
			recordCachetFailure();
			throw err;
		}

		globalForEmojis.cachetConsecutiveFailures = 0;
		globalForEmojis.cachetBackoffUntil = undefined;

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

function scheduleBackgroundRetry(): void {
	if (!globalForEmojis.emojiSyncStarted || globalForEmojis.emojiRetryTimer) return;
	const backoffUntil = globalForEmojis.cachetBackoffUntil ?? Date.now() + CACHET_INITIAL_BACKOFF_MS;
	// +1s so the retry never wakes up a hair before the backoff ends and gets skipped
	const delayMs = Math.max(1000, backoffUntil - Date.now() + 1000);
	globalForEmojis.emojiRetryTimer = setTimeout(() => {
		globalForEmojis.emojiRetryTimer = undefined;
		runBackgroundEmojiSync();
	}, delayMs);
	globalForEmojis.emojiRetryTimer.unref?.();
}

function runBackgroundEmojiSync(): void {
	// a failed sync already scheduled a retry for when its backoff ends, so let that one run.
	// syncing now would just return 0 during the backoff, and dropping the retry here left
	// nothing scheduled until the next 6h tick
	if (globalForEmojis.emojiRetryTimer) return;
	void syncCachetEmojisToDb().catch((err) => {
		console.warn('Background Cachet emoji sync failed; backing off:', err);
		scheduleBackgroundRetry();
	});
}

/** Start periodic background Cachet -> PostgreSQL emoji catalog sync on server boot. */
export function startEmojiSync(): void {
	if (globalForEmojis.emojiSyncTimer) return;
	globalForEmojis.emojiSyncStarted = true;

	runBackgroundEmojiSync();

	globalForEmojis.emojiSyncTimer = setInterval(runBackgroundEmojiSync, EMOJI_SYNC_INTERVAL_MS);
	globalForEmojis.emojiSyncTimer.unref?.();
}

/** Stop periodic background Cachet emoji sync during graceful shutdown. */
export function stopEmojiSync(): void {
	globalForEmojis.emojiSyncStarted = false;
	if (globalForEmojis.emojiSyncTimer) {
		clearInterval(globalForEmojis.emojiSyncTimer);
		globalForEmojis.emojiSyncTimer = undefined;
	}
	if (globalForEmojis.emojiRetryTimer) {
		clearTimeout(globalForEmojis.emojiRetryTimer);
		globalForEmojis.emojiRetryTimer = undefined;
	}
}

/** Whether PostgreSQL `slack_emojis` or the background in-memory catalog has finished syncing. */
export function isEmojiCatalogReady(): boolean {
	return Boolean(globalForEmojis.slackEmojiTablePopulated || globalForEmojis.cachetCatalogCache);
}

const PROTOTYPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Look up a batch of custom emoji names instantaneously from the in-memory cache,
 * PostgreSQL `slack_emojis`, or the already-warmed background catalog (never blocks on Cachet).
 */
export async function lookupSlackEmojis(names: readonly string[]): Promise<Record<string, string>> {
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

	// If Postgres has not yet been populated or is unavailable, read only from an already-warmed
	// background catalog without issuing HTTP requests during request handling.
	const catalog = !dbReady ? globalForEmojis.cachetCatalogCache : undefined;
	if (catalog) {
		for (const name of missing) {
			const url = catalog.get(name) ?? null;
			if (url) result[name] = url;
			setCached(name, url);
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
