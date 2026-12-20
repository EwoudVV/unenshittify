import crypto from 'node:crypto';
import { json } from '@sveltejs/kit';
import { staffAccess, type StaffAccess, type StaffNeed } from './access.ts';
import { toSessionUser, type SessionUser } from './auth/session.ts';
import { getPrisma } from './prisma.ts';

export const API_KEY_PREFIX = 'ue_live_';
export const MAX_ACTIVE_API_KEYS = 5;

const KEY_CACHE_TTL_MS = 15_000;
const KEY_CACHE_MAX = 2_000;
const LAST_USED_THROTTLE_MS = 5 * 60_000;
const RATE_LIMIT_MAX_BUCKETS = 10_000;

export function hashApiKey(rawKey: string): string {
	return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

export function generateRawApiKey(): { rawKey: string; keyPrefix: string; keyHash: string } {
	const secret = crypto.randomBytes(32).toString('base64url');
	const rawKey = `${API_KEY_PREFIX}${secret}`;
	return {
		rawKey,
		keyPrefix: `${API_KEY_PREFIX}${secret.slice(0, 6)}`,
		keyHash: hashApiKey(rawKey)
	};
}

interface CachedKeyEntry {
	keyId: number;
	user: SessionUser;
	expiresAt: number;
	lastTouchAt: number;
}

const keyCache = new Map<string, CachedKeyEntry>();
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function clearPublicApiCaches(): void {
	keyCache.clear();
	rateBuckets.clear();
}

export function invalidateApiKeyCacheById(keyId: number): void {
	for (const [hash, entry] of keyCache.entries()) {
		if (entry.keyId === keyId) keyCache.delete(hash);
	}
}

function setKeyCache(hash: string, entry: CachedKeyEntry): void {
	if (keyCache.size >= KEY_CACHE_MAX && !keyCache.has(hash)) {
		const now = Date.now();
		for (const [k, v] of keyCache) {
			if (v.expiresAt <= now) keyCache.delete(k);
		}
		while (keyCache.size >= KEY_CACHE_MAX) {
			const oldest = keyCache.keys().next().value;
			if (oldest === undefined) break;
			keyCache.delete(oldest);
		}
	}
	keyCache.set(hash, entry);
}

export function checkRateLimit(
	bucketKey: string,
	limit: number,
	windowMs = 60_000
): { ok: true } | { ok: false; retryAfterSec: number } {
	const now = Date.now();
	const current = rateBuckets.get(bucketKey);
	if (!current || current.resetAt <= now) {
		if (rateBuckets.size >= RATE_LIMIT_MAX_BUCKETS) {
			for (const [k, v] of rateBuckets) {
				if (v.resetAt <= now) rateBuckets.delete(k);
			}
			while (rateBuckets.size >= RATE_LIMIT_MAX_BUCKETS) {
				const oldest = rateBuckets.keys().next().value;
				if (oldest === undefined) break;
				rateBuckets.delete(oldest);
			}
		}
		rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
		return { ok: true };
	}
	if (current.count >= limit) {
		return { ok: false, retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
	}
	current.count += 1;
	return { ok: true };
}

export function clientIpFromRequest(request: Request, fallback?: () => string): string {
	const forwarded =
		request.headers.get('cf-connecting-ip')?.trim() ||
		request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
		request.headers.get('x-real-ip')?.trim();
	if (forwarded) return forwarded;
	if (fallback) {
		try {
			return fallback();
		} catch {
			return 'unknown';
		}
	}
	return 'unknown';
}

export function extractBearerApiKey(request: Request): string | null {
	const auth = request.headers.get('authorization') ?? '';
	if (auth.startsWith('Bearer ')) {
		const token = auth.slice('Bearer '.length).trim();
		if (token) return token;
	}
	const header = request.headers.get('x-api-key')?.trim();
	return header || null;
}

export async function createUserApiKey(
	userId: number,
	rawName: string
): Promise<
	| { ok: true; key: { id: number; name: string; keyPrefix: string; createdAt: Date }; rawKey: string }
	| { ok: false; reason: 'invalid_name' | 'limit_reached' }
> {
	const name = rawName.trim().slice(0, 60);
	if (!name) return { ok: false, reason: 'invalid_name' };

	const prisma = getPrisma();
	const activeCount = await prisma.apiKey.count({
		where: { userId, revokedAt: null }
	});
	if (activeCount >= MAX_ACTIVE_API_KEYS) {
		return { ok: false, reason: 'limit_reached' };
	}

	// Extremely unlikely to collide with 256-bit entropy, but retry on unique violation to guarantee uniqueness.
	for (let attempt = 0; attempt < 3; attempt++) {
		const { rawKey, keyPrefix, keyHash } = generateRawApiKey();
		try {
			const created = await prisma.apiKey.create({
				data: { userId, name, keyPrefix, keyHash },
				select: { id: true, name: true, keyPrefix: true, createdAt: true }
			});
			return { ok: true, key: created, rawKey };
		} catch (err) {
			if ((err as { code?: string })?.code === 'P2002' && attempt < 2) {
				continue;
			}
			throw err;
		}
	}
	throw new Error('Could not generate a unique API key');
}

export async function listUserApiKeys(userId: number) {
	return getPrisma().apiKey.findMany({
		where: { userId },
		orderBy: { createdAt: 'desc' },
		select: {
			id: true,
			name: true,
			keyPrefix: true,
			lastUsedAt: true,
			revokedAt: true,
			createdAt: true
		}
	});
}

export async function revokeUserApiKey(userId: number, keyId: number): Promise<boolean> {
	const res = await getPrisma().apiKey.updateMany({
		where: { id: keyId, userId, revokedAt: null },
		data: { revokedAt: new Date() }
	});
	if (res.count > 0) {
		invalidateApiKeyCacheById(keyId);
		return true;
	}
	return false;
}

export async function requireApiUser(
	request: Request,
	opts: { rateLimit?: number } = {}
): Promise<{ ok: true; keyId: number; user: SessionUser; access: StaffAccess } | { ok: false; response: Response }> {
	const rawKey = extractBearerApiKey(request);
	if (!rawKey || !rawKey.startsWith(API_KEY_PREFIX)) {
		return { ok: false, response: json({ error: 'Missing or invalid API key' }, { status: 401 }) };
	}

	const keyHash = hashApiKey(rawKey);
	const now = Date.now();
	let keyId: number;
	let user: SessionUser;

	const cached = process.env.VITEST ? undefined : keyCache.get(keyHash);
	if (cached && cached.expiresAt > now) {
		keyId = cached.keyId;
		user = cached.user;
		if (now - cached.lastTouchAt >= LAST_USED_THROTTLE_MS) {
			cached.lastTouchAt = now;
			void getPrisma()
				.apiKey.update({ where: { id: keyId }, data: { lastUsedAt: new Date(now) } })
				.catch(() => {});
		}
	} else {
		const row = await getPrisma().apiKey.findUnique({
			where: { keyHash },
			select: { id: true, revokedAt: true, lastUsedAt: true, user: true }
		});
		if (!row || row.revokedAt) {
			return { ok: false, response: json({ error: 'Invalid or revoked API key' }, { status: 401 }) };
		}
		keyId = row.id;
		user = toSessionUser(row.user);
		const lastUsedMs = row.lastUsedAt?.getTime() ?? 0;
		const shouldTouch = now - lastUsedMs >= LAST_USED_THROTTLE_MS;
		if (shouldTouch) {
			void getPrisma()
				.apiKey.update({ where: { id: keyId }, data: { lastUsedAt: new Date(now) } })
				.catch(() => {});
		}
		if (!process.env.VITEST) {
			setKeyCache(keyHash, {
				keyId,
				user,
				expiresAt: now + KEY_CACHE_TTL_MS,
				lastTouchAt: shouldTouch ? now : lastUsedMs
			});
		}
	}

	if (user.bannedAt) {
		return { ok: false, response: json({ error: 'Account is suspended' }, { status: 403 }) };
	}

	const rl = checkRateLimit(`key:${keyId}`, opts.rateLimit ?? 60);
	if (!rl.ok) {
		return {
			ok: false,
			response: json(
				{ error: 'Rate limit exceeded' },
				{ status: 429, headers: { 'retry-after': String(rl.retryAfterSec) } }
			)
		};
	}

	const access = await staffAccess(user);
	return { ok: true, keyId, user, access };
}

export async function requireApiStaff(
	request: Request,
	need: StaffNeed
): Promise<{ ok: true; keyId: number; user: SessionUser; access: StaffAccess } | { ok: false; response: Response }> {
	const auth = await requireApiUser(request, { rateLimit: 120 });
	if (!auth.ok) return auth;
	if (!auth.access[need]) {
		return { ok: false, response: json({ error: 'Insufficient permissions' }, { status: 403 }) };
	}
	return auth;
}

const PUBLIC_STATS_TTL_MS = 60_000;
let cachedPublicStats: {
	expiresAt: number;
	data: {
		windowDays: number;
		medianReviewHours: number | null;
		averageReviewHours: number | null;
		updatedAt: string;
	};
} | null = null;

export function clearPublicStatsCache(): void {
	cachedPublicStats = null;
}

/**
 * Public review turnaround stats: ONLY median and average review hours over the last 30 days.
 * Intentionally omits queue depth, oldest pending age, review counts, and approval rates.
 */
export async function getPublicReviewTimeStats(now = new Date()) {
	if (!process.env.VITEST && cachedPublicStats && cachedPublicStats.expiresAt > now.getTime()) {
		return cachedPublicStats.data;
	}

	const windowDays = 30;
	const since = new Date(now.getTime() - windowDays * 86_400_000);
	const rows = await getPrisma().$queryRaw<
		Array<{ median_ms: number | null; avg_ms: number | null }>
	>`
		SELECT
			percentile_cont(0.5) WITHIN GROUP (
				ORDER BY EXTRACT(EPOCH FROM (s.reviewed_at - s.created_at)) * 1000.0
			) AS median_ms,
			AVG(EXTRACT(EPOCH FROM (s.reviewed_at - s.created_at)) * 1000.0) AS avg_ms
		FROM ships s
		INNER JOIN projects p ON p.id = s.project_id
		WHERE s.reviewed_at >= ${since}
			AND s.reviewed_at >= s.created_at
			AND p.is_hidden = false
			AND p.deleted_at IS NULL
	`;
	const row = rows[0];
	const toHours = (ms: number | null | undefined) =>
		ms !== null && ms !== undefined && Number.isFinite(Number(ms))
			? Math.round((Number(ms) / 3_600_000) * 10) / 10
			: null;

	const data = {
		windowDays,
		medianReviewHours: toHours(row?.median_ms),
		averageReviewHours: toHours(row?.avg_ms),
		updatedAt: now.toISOString()
	};
	if (!process.env.VITEST) {
		cachedPublicStats = { expiresAt: now.getTime() + PUBLIC_STATS_TTL_MS, data };
	}
	return data;
}
