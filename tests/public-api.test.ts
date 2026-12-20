import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	prisma: {
		apiKey: {
			count: vi.fn(),
			create: vi.fn(),
			findUnique: vi.fn(),
			update: vi.fn(() => Promise.resolve({})),
			updateMany: vi.fn()
		},
		$queryRaw: vi.fn()
	},
	staffAccess: vi.fn()
}));

vi.mock('#lib/server/prisma.ts', () => ({ getPrisma: () => mocks.prisma }));
vi.mock('#lib/server/access.ts', () => ({ staffAccess: mocks.staffAccess }));

import {
	API_KEY_PREFIX,
	checkRateLimit,
	clearPublicApiCaches,
	createUserApiKey,
	generateRawApiKey,
	getPublicReviewTimeStats,
	hashApiKey,
	MAX_ACTIVE_API_KEYS,
	requireApiStaff,
	requireApiUser
} from '../src/lib/server/publicApi.ts';

function fakeUser(overrides: Record<string, unknown> = {}) {
	return {
		id: 7,
		hcaId: 'hca_7',
		email: 'maker@example.com',
		firstName: 'Ada',
		lastName: 'Lovelace',
		slackId: 'U123456',
		slackUsername: 'ada',
		slackAvatarUrl: null,
		verificationStatus: 'verified',
		yswsEligible: true,
		hackatimeId: null,
		bannedAt: null,
		...overrides
	};
}

beforeEach(() => {
	vi.clearAllMocks();
	clearPublicApiCaches();
	mocks.staffAccess.mockResolvedValue({
		quickCheck: false,
		review: false,
		fulfillment: false,
		adminPages: false,
		admin: false
	});
});

describe('publicApi', () => {
	it('generates unique prefixed keys and hashes them with SHA-256', () => {
		const a = generateRawApiKey();
		const b = generateRawApiKey();
		expect(a.rawKey.startsWith(API_KEY_PREFIX)).toBe(true);
		expect(a.rawKey).not.toBe(b.rawKey);
		expect(a.keyHash).toBe(hashApiKey(a.rawKey));
		expect(a.keyHash).not.toBe(a.rawKey);
	});

	it('enforces max active API keys per user and retries on unique collisions', async () => {
		mocks.prisma.apiKey.count.mockResolvedValueOnce(MAX_ACTIVE_API_KEYS);
		const capped = await createUserApiKey(7, 'too many');
		expect(capped).toEqual({ ok: false, reason: 'limit_reached' });

		mocks.prisma.apiKey.count.mockResolvedValueOnce(0);
		mocks.prisma.apiKey.create
			.mockRejectedValueOnce({ code: 'P2002' })
			.mockResolvedValueOnce({
				id: 1,
				name: 'cli',
				keyPrefix: 'ue_live_abcdef',
				createdAt: new Date()
			});
		const created = await createUserApiKey(7, 'cli');
		expect(created.ok).toBe(true);
		expect(mocks.prisma.apiKey.create).toHaveBeenCalledTimes(2);
	});

	it('rejects missing, invalid, revoked, and banned API keys', async () => {
		const noKey = await requireApiUser(new Request('https://example.com/api/v1/me'));
		expect(noKey.ok).toBe(false);
		if (!noKey.ok) expect(noKey.response.status).toBe(401);

		mocks.prisma.apiKey.findUnique.mockResolvedValueOnce({
			id: 1,
			revokedAt: new Date(),
			lastUsedAt: null,
			user: fakeUser()
		});
		const revoked = await requireApiUser(
			new Request('https://example.com/api/v1/me', {
				headers: { authorization: `Bearer ${API_KEY_PREFIX}testkey123` }
			})
		);
		expect(revoked.ok).toBe(false);
		if (!revoked.ok) expect(revoked.response.status).toBe(401);

		mocks.prisma.apiKey.findUnique.mockResolvedValueOnce({
			id: 2,
			revokedAt: null,
			lastUsedAt: new Date(),
			user: fakeUser({ bannedAt: new Date() })
		});
		const banned = await requireApiUser(
			new Request('https://example.com/api/v1/me', {
				headers: { 'x-api-key': `${API_KEY_PREFIX}bannedkey` }
			})
		);
		expect(banned.ok).toBe(false);
		if (!banned.ok) expect(banned.response.status).toBe(403);
	});

	it('enforces live DB roles for staff API routes', async () => {
		mocks.prisma.apiKey.findUnique.mockResolvedValue({
			id: 3,
			revokedAt: null,
			lastUsedAt: new Date(),
			user: fakeUser()
		});
		const req = new Request('https://example.com/api/v1/review/queue', {
			headers: { authorization: `Bearer ${API_KEY_PREFIX}makerkey` }
		});
		const denied = await requireApiStaff(req, 'quickCheck');
		expect(denied.ok).toBe(false);
		if (!denied.ok) expect(denied.response.status).toBe(403);

		mocks.staffAccess.mockResolvedValueOnce({
			quickCheck: true,
			review: true,
			fulfillment: false,
			adminPages: false,
			admin: false
		});
		const allowed = await requireApiStaff(req, 'quickCheck');
		expect(allowed.ok).toBe(true);
	});

	it('rate limits bursts per bucket', () => {
		expect(checkRateLimit('test:1', 2, 60_000).ok).toBe(true);
		expect(checkRateLimit('test:1', 2, 60_000).ok).toBe(true);
		const third = checkRateLimit('test:1', 2, 60_000);
		expect(third.ok).toBe(false);
		if (!third.ok) expect(third.retryAfterSec).toBeGreaterThanOrEqual(1);
	});

	it('exposes only median and average review hours publicly', async () => {
		mocks.prisma.$queryRaw.mockResolvedValueOnce([
			{ median_ms: 14.2 * 3_600_000, avg_ms: 28.7 * 3_600_000 }
		]);
		const stats = await getPublicReviewTimeStats(new Date('2026-12-20T00:00:00Z'));
		expect(stats).toEqual({
			windowDays: 30,
			medianReviewHours: 14.2,
			averageReviewHours: 28.7,
			updatedAt: '2026-12-20T00:00:00.000Z'
		});
		expect(Object.keys(stats).sort()).toEqual([
			'averageReviewHours',
			'medianReviewHours',
			'updatedAt',
			'windowDays'
		]);
	});
});
