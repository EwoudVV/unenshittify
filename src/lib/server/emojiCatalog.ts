import type { PrismaClient } from '@prisma/client';

export interface NormalizedSlackEmoji {
	name: string;
	imageUrl: string;
	aliasOf: string | null;
	expiresAt: Date | null;
}

export function isHttpUrl(value: string | null | undefined): value is string {
	return Boolean(value && (value.startsWith('https://') || value.startsWith('http://')));
}

/**
 * Normalize either Cachet's JSON array (`[{ name, alias, imageUrl, expiration }]`)
 * or Slack's `emoji.list` map (`{ ok, emoji: { name: url_or_alias } }`) into
 * deduplicated rows with resolved target image URLs.
 */
export function normalizeSlackEmojiCatalog(input: unknown): NormalizedSlackEmoji[] {
	const byName = new Map<
		string,
		{ imageUrl: string | null; aliasOf: string | null; expiresAt: Date | null }
	>();

	if (Array.isArray(input)) {
		for (const item of input) {
			if (!item || typeof item !== 'object') continue;
			const rec = item as Record<string, unknown>;
			const rawName = typeof rec.name === 'string' ? rec.name.trim().toLowerCase() : '';
			if (!rawName) continue;
			const rawUrl = typeof rec.imageUrl === 'string' ? rec.imageUrl.trim() : '';
			const rawAlias = typeof rec.alias === 'string' ? rec.alias.trim().toLowerCase() : '';
			const exp =
				typeof rec.expiration === 'string' && !Number.isNaN(Date.parse(rec.expiration))
					? new Date(rec.expiration)
					: null;
			byName.set(rawName, {
				imageUrl: isHttpUrl(rawUrl) ? rawUrl : null,
				aliasOf: rawAlias || null,
				expiresAt: exp
			});
		}
	} else if (input && typeof input === 'object') {
		const obj = input as Record<string, unknown>;
		const rawMap =
			obj.emoji && typeof obj.emoji === 'object' && !Array.isArray(obj.emoji)
				? (obj.emoji as Record<string, unknown>)
				: obj;
		for (const [k, v] of Object.entries(rawMap)) {
			const name = k.trim().toLowerCase();
			if (!name || typeof v !== 'string') continue;
			const val = v.trim();
			if (val.startsWith('alias:')) {
				const target = val.slice(6).trim().toLowerCase();
				if (target) byName.set(name, { imageUrl: null, aliasOf: target, expiresAt: null });
			} else if (isHttpUrl(val)) {
				byName.set(name, { imageUrl: val, aliasOf: null, expiresAt: null });
			}
		}
	}

	const resolveUrl = (
		entry: { imageUrl: string | null; aliasOf: string | null },
		name: string
	): { url: string | null; aliasOf: string | null } => {
		if (entry.imageUrl) {
			return { url: entry.imageUrl, aliasOf: entry.aliasOf };
		}
		if (!entry.aliasOf) {
			return { url: null, aliasOf: null };
		}
		const directAlias = entry.aliasOf;
		const seen = new Set<string>([name]);
		let curName: string | null = directAlias;
		for (let hop = 1; hop < 8 && curName; hop++) {
			if (seen.has(curName)) break;
			seen.add(curName);
			const next = byName.get(curName);
			if (!next) break;
			if (next.imageUrl) return { url: next.imageUrl, aliasOf: directAlias };
			curName = next.aliasOf;
		}
		return { url: null, aliasOf: directAlias };
	};

	const out: NormalizedSlackEmoji[] = [];
	for (const [name, entry] of byName.entries()) {
		const { url, aliasOf } = resolveUrl(entry, name);
		if (!url) continue;
		out.push({
			name,
			imageUrl: url,
			aliasOf,
			expiresAt: entry.expiresAt
		});
	}
	return out;
}

/** Bulk upsert normalized emojis into PostgreSQL `slack_emojis` via UNNEST arrays. */
export async function bulkUpsertSlackEmojis(
	prisma: Pick<PrismaClient, '$executeRaw'>,
	entries: readonly NormalizedSlackEmoji[],
	chunkSize = 4000
): Promise<number> {
	if (entries.length === 0) return 0;
	let total = 0;

	for (let offset = 0; offset < entries.length; offset += chunkSize) {
		const chunk = entries.slice(offset, offset + chunkSize);
		const names: string[] = new Array(chunk.length);
		const urls: string[] = new Array(chunk.length);
		const aliases: (string | null)[] = new Array(chunk.length);
		const expiries: (Date | null)[] = new Array(chunk.length);

		for (let i = 0; i < chunk.length; i++) {
			const e = chunk[i];
			names[i] = e.name;
			urls[i] = e.imageUrl;
			aliases[i] = e.aliasOf;
			expiries[i] = e.expiresAt;
		}

		await prisma.$executeRaw`
			INSERT INTO slack_emojis (name, image_url, alias_of, expires_at, updated_at)
			SELECT n, u, a, x, NOW()
			FROM UNNEST(${names}::text[], ${urls}::text[], ${aliases}::text[], ${expiries}::timestamptz[])
				AS t(n, u, a, x)
			ON CONFLICT (name) DO UPDATE SET
				image_url = EXCLUDED.image_url,
				alias_of = EXCLUDED.alias_of,
				expires_at = EXCLUDED.expires_at,
				updated_at = NOW()
		`;
		total += chunk.length;
	}

	return total;
}
