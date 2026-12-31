export interface EmojiSuggestion {
	name: string;
	imageUrl: string;
}

export const EMOJI_FETCH_LIMIT = 40;
export const EMOJI_DISPLAY_LIMIT = 24;

const clientEmojiCache = new Map<string, string | null>();
const pendingBatches = new Map<string, Promise<void>>();
const queryCache = new Map<string, EmojiSuggestion[]>();
const localPool = new Map<string, EmojiSuggestion>();
const listeners = new Set<() => void>();

const TOKEN_RE = /:([a-z0-9_+-]{1,64}):/gi;

function notify() {
	for (const fn of listeners) fn();
}

export function subscribeEmojiCache(fn: () => void): () => void {
	listeners.add(fn);
	return () => listeners.delete(fn);
}

export function recordEmojis(map: Readonly<Record<string, string>> | undefined) {
	if (!map) return;
	let changed = false;
	for (const [rawName, url] of Object.entries(map)) {
		if (!url) continue;
		const key = rawName.toLowerCase();
		if (clientEmojiCache.get(key) !== url) {
			clientEmojiCache.set(key, url);
			changed = true;
		}
		if (!localPool.has(key)) {
			localPool.set(key, { name: rawName, imageUrl: url });
		}
	}
	if (changed) notify();
}

export function getCachedEmojiUrl(name: string): string | undefined {
	const v = clientEmojiCache.get(name.toLowerCase());
	return v ?? undefined;
}

export function extractEmojiNames(text: string): string[] {
	if (!text || !text.includes(':')) return [];
	const out = new Set<string>();
	TOKEN_RE.lastIndex = 0;
	let m: RegExpExecArray | null;
	while ((m = TOKEN_RE.exec(text)) !== null) {
		out.add(m[1].toLowerCase());
	}
	return Array.from(out);
}

export async function resolveMissingEmojis(
	names: string[],
	known: Readonly<Record<string, string>> = {}
): Promise<void> {
	const missing = names.filter(
		(n) => !Object.hasOwn(known, n) && !clientEmojiCache.has(n)
	);
	if (missing.length === 0) return;

	const key = missing.slice().sort().join(',');
	let inflight = pendingBatches.get(key);
	if (!inflight) {
		inflight = (async () => {
			try {
				const res = await fetch(`/api/emojis?names=${encodeURIComponent(key)}`);
				if (!res.ok) return;
				const data = (await res.json()) as {
					emojis?: Record<string, string>;
					ready?: boolean;
				};
				const resolved = data.emojis ?? {};
				const ready = data.ready !== false || Object.keys(resolved).length > 0;
				for (const name of missing) {
					if (Object.hasOwn(resolved, name)) {
						const url = resolved[name];
						clientEmojiCache.set(name, url);
						if (url && !localPool.has(name)) {
							localPool.set(name, { name, imageUrl: url });
						}
					} else if (ready) {
						clientEmojiCache.set(name, null);
					}
				}
				notify();
			} catch {
				// Leave unresolved so a future render can retry.
			} finally {
				pendingBatches.delete(key);
			}
		})();
		pendingBatches.set(key, inflight);
	}
	await inflight;
}

export function filterLocalEmojiPool(q: string): EmojiSuggestion[] {
	const lower = q.toLowerCase();
	const out: EmojiSuggestion[] = [];
	for (const item of localPool.values()) {
		if (!lower || item.name.toLowerCase().includes(lower)) {
			out.push(item);
			if (out.length >= EMOJI_DISPLAY_LIMIT) break;
		}
	}
	if (lower) {
		out.sort((a, b) => {
			const aStarts = a.name.toLowerCase().startsWith(lower) ? 0 : 1;
			const bStarts = b.name.toLowerCase().startsWith(lower) ? 0 : 1;
			return aStarts - bStarts || a.name.localeCompare(b.name);
		});
	}
	return out;
}

export function getCachedEmojiSuggestions(q: string): EmojiSuggestion[] | null {
	const key = q.toLowerCase();
	if (!key) return null;
	if (queryCache.has(key)) {
		return (queryCache.get(key) ?? []).slice(0, EMOJI_DISPLAY_LIMIT);
	}
	for (let len = key.length - 1; len >= 1; len--) {
		const prefix = key.slice(0, len);
		const cached = queryCache.get(prefix);
		if (cached && cached.length < EMOJI_FETCH_LIMIT) {
			return cached
				.filter((item) => item.name.toLowerCase().includes(key))
				.slice(0, EMOJI_DISPLAY_LIMIT);
		}
	}
	return null;
}

export async function fetchEmojiSuggestions(
	q: string,
	signal?: AbortSignal
): Promise<EmojiSuggestion[]> {
	const key = q.toLowerCase();
	if (!key) return filterLocalEmojiPool('');

	const cached = getCachedEmojiSuggestions(key);
	if (cached !== null) return cached;

	const res = await fetch(`/api/emojis?q=${encodeURIComponent(key)}&limit=${EMOJI_FETCH_LIMIT}`, {
		signal
	});
	if (!res.ok) return [];
	const data = (await res.json()) as { items?: EmojiSuggestion[] };
	const items = data.items ?? [];
	queryCache.set(key, items);

	const map: Record<string, string> = {};
	for (const item of items) {
		map[item.name] = item.imageUrl;
		localPool.set(item.name.toLowerCase(), item);
	}
	recordEmojis(map);
	return items.slice(0, EMOJI_DISPLAY_LIMIT);
}
