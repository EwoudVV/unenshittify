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
	| {
			ok: true;
			key: { id: number; name: string; keyPrefix: string; createdAt: Date };
			rawKey: string;
	  }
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
): Promise<
	| { ok: true; keyId: number; user: SessionUser; access: StaffAccess }
	| { ok: false; response: Response }
> {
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
			return {
				ok: false,
				response: json({ error: 'Invalid or revoked API key' }, { status: 401 })
			};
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
): Promise<
	| { ok: true; keyId: number; user: SessionUser; access: StaffAccess }
	| { ok: false; response: Response }
> {
	const auth = await requireApiUser(request, { rateLimit: 120 });
	if (!auth.ok) return auth;
	if (!auth.access[need]) {
		return { ok: false, response: json({ error: 'Insufficient permissions' }, { status: 403 }) };
	}
	return auth;
}

export interface PublicStats {
	windowDays: number;
	medianReviewHours: number | null;
	averageReviewHours: number | null;
	totalProjects: number;
	tiers: {
		tier1: number;
		tier2: number;
		tier3: number;
		tier4: number;
		untiered: number;
	};
	pendingReview: number;
	oldestPendingAt: string | null;
	oldestPendingAge: string | null;
	timestamp: string;
	updatedAt: string;
}

export interface LeaderboardEntry {
	rank: number;
	userId: number;
	displayName: string;
	slackId: string | null;
	slackUsername: string | null;
	slackAvatarUrl: string | null;
	totalApprovedHours: number;
	approvedProjects: number;
}

export type SlackBlock =
	| { type: 'section'; text: { type: 'mrkdwn'; text: string } }
	| {
			type: 'context';
			elements: Array<
				{ type: 'image'; image_url: string; alt_text: string } | { type: 'mrkdwn'; text: string }
			>;
	  };

export interface PublicLeaderboard {
	entries: LeaderboardEntry[];
	timestamp: string;
	updatedAt: string;
}

const PUBLIC_STATS_TTL_MS = 60_000;
let cachedPublicStats: {
	expiresAt: number;
	data: PublicStats;
} | null = null;
const cachedLeaderboards = new Map<number, { expiresAt: number; data: PublicLeaderboard }>();

export function clearPublicStatsCache(): void {
	cachedPublicStats = null;
	cachedLeaderboards.clear();
}

function formatDurationMs(rawMs: number): string {
	const diffMs = Math.max(0, rawMs);
	if (diffMs >= 86_400_000) {
		const days = Math.round(diffMs / 86_400_000);
		return `${days} ${days === 1 ? 'day' : 'days'}`;
	}
	const totalMinutes = Math.round(diffMs / 60_000);
	if (totalMinutes >= 60) {
		const hrs = Math.floor(totalMinutes / 60);
		const mins = totalMinutes % 60;
		const hrLabel = `${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
		return mins === 0 ? hrLabel : `${hrLabel} ${mins} ${mins === 1 ? 'min' : 'mins'}`;
	}
	if (totalMinutes >= 1) {
		return `${totalMinutes} ${totalMinutes === 1 ? 'min' : 'mins'}`;
	}
	return '< 1 min';
}

export function formatOldestAge(oldest: Date | null, now = new Date()): string | null {
	if (!oldest) return null;
	return formatDurationMs(now.getTime() - oldest.getTime());
}

export function formatDurationHours(hours: number | null): string {
	if (hours === null || !Number.isFinite(hours)) return 'n/a';
	return formatDurationMs(hours * 3_600_000);
}

export function formatStatsTimestamp(date: Date): string {
	const datePart = new Intl.DateTimeFormat('en-US', {
		month: 'long',
		day: 'numeric',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(date);
	const timePart = new Intl.DateTimeFormat('en-US', {
		hour: 'numeric',
		minute: '2-digit',
		hour12: true,
		timeZone: 'UTC'
	}).format(date);
	return `${datePart} at ${timePart} UTC`;
}

export function formatPublicStatsMessage(stats: PublicStats): string {
	return [
		'Oh you want the stats? Here ya go :oke:',
		'',
		`Total projects: ${stats.totalProjects}`,
		'',
		'*Review Queues* :skully:',
		`T1: ${stats.tiers.tier1}`,
		`T2: ${stats.tiers.tier2}`,
		`T3: ${stats.tiers.tier3}`,
		`T4: ${stats.tiers.tier4}`,
		`Total Pending review: ${stats.pendingReview}`,
		`Oldest: ${stats.oldestPendingAge ?? 'none'}`,
		'',
		`Average Review Time: ${formatDurationHours(stats.averageReviewHours)}`,
		`Median Review Time: ${formatDurationHours(stats.medianReviewHours)}`,
		'',
		`Timestamp: ${stats.timestamp}`
	].join('\n');
}

/**
 * Public project, tier, and review queue stats.
 * Intentionally omits fraud review counts and approval rates.
 */
export async function getPublicReviewTimeStats(now = new Date()): Promise<PublicStats> {
	if (!process.env.VITEST && cachedPublicStats && cachedPublicStats.expiresAt > now.getTime()) {
		return cachedPublicStats.data;
	}

	const prisma = getPrisma();
	const windowDays = 30;
	const since = new Date(now.getTime() - windowDays * 86_400_000);
	const activeProjectWhere = { isHidden: false, deletedAt: null };

	const [rows, totalProjects, tierGroups, pendingReview, oldestPending] = await Promise.all([
		prisma.$queryRaw<Array<{ median_ms: number | null; avg_ms: number | null }>>`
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
		`,
		prisma.project.count({ where: activeProjectWhere }),
		prisma.project.groupBy({
			by: ['tier'],
			where: activeProjectWhere,
			_count: { _all: true }
		}),
		prisma.ship.count({
			where: { status: 'pending', project: activeProjectWhere }
		}),
		prisma.ship.findFirst({
			where: { status: 'pending', project: activeProjectWhere },
			orderBy: { createdAt: 'asc' },
			select: { createdAt: true }
		})
	]);

	const tiers = { tier1: 0, tier2: 0, tier3: 0, tier4: 0, untiered: 0 };
	for (const group of tierGroups) {
		const count = group._count._all;
		if (group.tier === 'tier1') tiers.tier1 = count;
		else if (group.tier === 'tier2') tiers.tier2 = count;
		else if (group.tier === 'tier3') tiers.tier3 = count;
		else if (group.tier === 'tier4') tiers.tier4 = count;
		else tiers.untiered += count;
	}

	const row = rows[0];
	const toHours = (ms: number | null | undefined) =>
		ms !== null && ms !== undefined && Number.isFinite(Number(ms))
			? Math.round((Number(ms) / 3_600_000) * 10) / 10
			: null;

	const oldestDate = oldestPending?.createdAt ?? null;
	const data: PublicStats = {
		windowDays,
		medianReviewHours: toHours(row?.median_ms),
		averageReviewHours: toHours(row?.avg_ms),
		totalProjects,
		tiers,
		pendingReview,
		oldestPendingAt: oldestDate ? oldestDate.toISOString() : null,
		oldestPendingAge: formatOldestAge(oldestDate, now),
		timestamp: formatStatsTimestamp(now),
		updatedAt: now.toISOString()
	};
	if (!process.env.VITEST) {
		cachedPublicStats = { expiresAt: now.getTime() + PUBLIC_STATS_TTL_MS, data };
	}
	return data;
}

export function formatLeaderboardHours(hours: number): string {
	const rounded = Math.round(hours * 100) / 100;
	return `${rounded} ${rounded === 1 ? 'hr' : 'hrs'}`;
}

export async function getApprovedHoursLeaderboard(
	limit = 10,
	now = new Date()
): Promise<PublicLeaderboard> {
	const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
	if (!process.env.VITEST) {
		const cached = cachedLeaderboards.get(safeLimit);
		if (cached && cached.expiresAt > now.getTime()) return cached.data;
	}

	const rows = await getPrisma().$queryRaw<
		Array<{
			user_id: number;
			first_name: string | null;
			slack_id: string | null;
			slack_username: string | null;
			slack_avatar_url: string | null;
			total_hours: number | string;
			project_count: number | bigint;
		}>
	>`
		SELECT
			u.id AS user_id,
			u.first_name,
			u.slack_id,
			u.slack_username,
			u.slack_avatar_url,
			SUM(s.approved_hours)::float8 AS total_hours,
			COUNT(DISTINCT p.id)::int AS project_count
		FROM ships s
		INNER JOIN projects p ON p.id = s.project_id
		INNER JOIN users u ON u.id = p.user_id
		WHERE s.status IN ('approved', 'approved_with_hours_cut')
			AND s.approved_hours IS NOT NULL
			AND s.approved_hours > 0
			AND p.is_hidden = false
			AND p.deleted_at IS NULL
		GROUP BY u.id, u.first_name, u.slack_id, u.slack_username, u.slack_avatar_url
		ORDER BY total_hours DESC, project_count DESC, u.id ASC
		LIMIT ${safeLimit}
	`;

	const entries: LeaderboardEntry[] = rows.map((row, idx) => {
		const rawName = (row.slack_username || row.first_name || 'maker').trim();
		return {
			rank: idx + 1,
			userId: Number(row.user_id),
			displayName: rawName,
			slackId: row.slack_id ?? null,
			slackUsername: row.slack_username ?? null,
			slackAvatarUrl: row.slack_avatar_url ?? null,
			totalApprovedHours: Math.round(Number(row.total_hours) * 100) / 100,
			approvedProjects: Number(row.project_count)
		};
	});

	const data: PublicLeaderboard = {
		entries,
		timestamp: formatStatsTimestamp(now),
		updatedAt: now.toISOString()
	};
	if (!process.env.VITEST) {
		cachedLeaderboards.set(safeLimit, { expiresAt: now.getTime() + PUBLIC_STATS_TTL_MS, data });
	}
	return data;
}

const RANK_EMOJIS: Record<number, string> = {
	1: ':tw_first_place_medal:',
	2: ':tw_second_place_medal:',
	3: ':tw_third_place_medal:'
};

function formatLeaderboardEntryLine(entry: LeaderboardEntry): string {
	const badge = RANK_EMOJIS[entry.rank] ?? `*${entry.rank}.*`;
	const handle = entry.slackUsername
		? `@${entry.slackUsername.replace(/^@/, '')}`
		: entry.displayName;
	const nameText = entry.rank <= 3 ? `*${handle}*` : handle;
	const projLabel = entry.approvedProjects === 1 ? 'project' : 'projects';
	const crown = entry.rank === 1 ? ' :blobby-crown:' : '';
	return `${badge} ${nameText} — *${formatLeaderboardHours(entry.totalApprovedHours)}* (${entry.approvedProjects} ${projLabel})${crown}`;
}

export function formatLeaderboardMessage(board: PublicLeaderboard): string {
	if (board.entries.length === 0) {
		return [
			'*Leaderboard* :tw_trophy:',
			'',
			'No one there yet! :tumbleweed: :sadge:',
			'Ship a project and get it approved to claim the crown :blobby-crown:',
			'',
			`_Timestamp: ${board.timestamp}_`
		].join('\n');
	}

	return [
		'*Leaderboard* :tw_trophy: :partyparrot:',
		'Top 10 shippers by total approved hours :orpheus-happy:',
		'',
		...board.entries.map(formatLeaderboardEntryLine),
		'',
		`_Timestamp: ${board.timestamp}_`
	].join('\n');
}

export function formatLeaderboardBlocks(board: PublicLeaderboard): SlackBlock[] {
	if (board.entries.length === 0) {
		return [
			{
				type: 'section',
				text: {
					type: 'mrkdwn',
					text: [
						'*Leaderboard* :tw_trophy:',
						'',
						'No one there yet! :tumbleweed: :sadge:',
						'Ship a project and get it approved to claim the crown :blobby-crown:'
					].join('\n')
				}
			},
			{
				type: 'context',
				elements: [{ type: 'mrkdwn', text: `_Timestamp: ${board.timestamp}_` }]
			}
		];
	}

	const rows: SlackBlock[] = board.entries.map((entry) => {
		const elements: Array<
			{ type: 'image'; image_url: string; alt_text: string } | { type: 'mrkdwn'; text: string }
		> = [];
		const avatar = entry.slackAvatarUrl?.trim();
		if (avatar && /^https?:\/\//i.test(avatar)) {
			elements.push({
				type: 'image',
				image_url: avatar,
				alt_text: entry.displayName
			});
		}
		elements.push({
			type: 'mrkdwn',
			text: formatLeaderboardEntryLine(entry)
		});
		return { type: 'context', elements };
	});

	return [
		{
			type: 'section',
			text: {
				type: 'mrkdwn',
				text: '*Leaderboard* :tw_trophy: :partyparrot:\nTop 10 shippers by total approved hours :orpheus-happy:'
			}
		},
		...rows,
		{
			type: 'context',
			elements: [{ type: 'mrkdwn', text: `_Timestamp: ${board.timestamp}_` }]
		}
	];
}
