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
		project: {
			count: vi.fn(),
			groupBy: vi.fn()
		},
		ship: {
			count: vi.fn(),
			findFirst: vi.fn()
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
	formatDurationHours,
	formatLeaderboardBlocks,
	formatLeaderboardHours,
	formatLeaderboardMessage,
	formatOldestAge,
	formatPublicStatsMessage,
	formatStatsTimestamp,
	generateRawApiKey,
	getApprovedHoursLeaderboard,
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
		mocks.prisma.apiKey.create.mockRejectedValueOnce({ code: 'P2002' }).mockResolvedValueOnce({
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

	it('exposes project tier breakdown, pending queue depth, and oldest age without fraud counts', async () => {
		const now = new Date('2026-12-31T10:21:00Z');
		const oldest = new Date(now.getTime() - 19 * 86_400_000);
		mocks.prisma.$queryRaw.mockResolvedValueOnce([
			{ median_ms: 14.2 * 3_600_000, avg_ms: 28.7 * 3_600_000 }
		]);
		mocks.prisma.project.count.mockResolvedValueOnce(1192);
		mocks.prisma.project.groupBy.mockResolvedValueOnce([
			{ tier: 'tier1', _count: { _all: 17 } },
			{ tier: 'tier2', _count: { _all: 9 } },
			{ tier: 'tier3', _count: { _all: 1 } },
			{ tier: null, _count: { _all: 1165 } }
		]);
		mocks.prisma.ship.count.mockResolvedValueOnce(42);
		mocks.prisma.ship.findFirst.mockResolvedValueOnce({ createdAt: oldest });

		const stats = await getPublicReviewTimeStats(now);
		expect(stats).toEqual({
			windowDays: 30,
			medianReviewHours: 14.2,
			averageReviewHours: 28.7,
			totalProjects: 1192,
			tiers: { tier1: 17, tier2: 9, tier3: 1, tier4: 0, untiered: 1165 },
			pendingReview: 42,
			oldestPendingAt: oldest.toISOString(),
			oldestPendingAge: '19 days',
			timestamp: 'December 31, 2026 at 10:21 AM UTC',
			updatedAt: '2026-12-31T10:21:00.000Z'
		});
		expect('fraudReview' in stats).toBe(false);
		expect(mocks.prisma.project.count).toHaveBeenCalledWith({
			where: { isHidden: false, deletedAt: null }
		});
		expect(mocks.prisma.ship.count).toHaveBeenCalledWith({
			where: { status: 'pending', project: { isHidden: false, deletedAt: null } }
		});

		const text = formatPublicStatsMessage(stats);
		expect(text).toBe(
			[
				'Oh you want the stats? Here ya go :oke:',
				'',
				'Total projects: 1192',
				'',
				'*Review Queues* :skully:',
				'T1: 17',
				'T2: 9',
				'T3: 1',
				'T4: 0',
				'Total Pending review: 42',
				'Oldest: 19 days',
				'',
				'Average Review Time: 1 day',
				'Median Review Time: 14 hrs 12 mins',
				'',
				'Timestamp: December 31, 2026 at 10:21 AM UTC'
			].join('\n')
		);
		expect(text.toLowerCase()).not.toContain('fraud');
	});

	it('formats oldest queue age and review durations in days or hours/mins', () => {
		const now = new Date('2027-01-01T12:00:00Z');
		expect(formatOldestAge(null, now)).toBeNull();
		expect(formatOldestAge(new Date(now.getTime() - 25_000), now)).toBe('< 1 min');
		expect(formatOldestAge(new Date(now.getTime() - 14 * 60_000), now)).toBe('14 mins');
		expect(formatOldestAge(new Date(now.getTime() - 60 * 60_000), now)).toBe('1 hr');
		expect(formatOldestAge(new Date(now.getTime() - (5 * 60 + 12) * 60_000), now)).toBe(
			'5 hrs 12 mins'
		);
		expect(formatOldestAge(new Date(now.getTime() - 24 * 3_600_000), now)).toBe('1 day');
		expect(formatOldestAge(new Date(now.getTime() - 19 * 86_400_000), now)).toBe('19 days');
		expect(formatDurationHours(null)).toBe('n/a');
		expect(formatDurationHours(0.25)).toBe('15 mins');
		expect(formatDurationHours(14.2)).toBe('14 hrs 12 mins');
		expect(formatDurationHours(28.7)).toBe('1 day');
		expect(formatStatsTimestamp(new Date('2026-12-31T10:21:00Z'))).toBe(
			'December 31, 2026 at 10:21 AM UTC'
		);
	});

	it('builds and formats the top-10 approved hours leaderboard with empty state', async () => {
		const now = new Date('2027-01-01T07:25:00Z');
		mocks.prisma.$queryRaw.mockResolvedValueOnce([]);
		const emptyBoard = await getApprovedHoursLeaderboard(10, now);
		expect(emptyBoard.entries).toEqual([]);
		expect(formatLeaderboardMessage(emptyBoard)).toBe(
			[
				'*Leaderboard* :tw_trophy:',
				'',
				'No one there yet! :tumbleweed: :sadge:',
				'Ship a project and get it approved to claim the crown :blobby-crown:',
				'',
				'_Timestamp: January 1, 2027 at 7:25 AM UTC_'
			].join('\n')
		);

		mocks.prisma.$queryRaw.mockResolvedValueOnce([
			{
				user_id: 1,
				first_name: 'Ada',
				slack_id: 'U001',
				slack_username: 'ada',
				slack_avatar_url: 'https://avatars.slack-edge.com/ada.png',
				total_hours: 42.5,
				project_count: 3
			},
			{
				user_id: 2,
				first_name: 'Grace',
				slack_id: null,
				slack_username: 'grace',
				slack_avatar_url: null,
				total_hours: 1,
				project_count: 1
			},
			{
				user_id: 3,
				first_name: 'Linus',
				slack_id: 'U003',
				slack_username: null,
				slack_avatar_url: 'javascript:alert(1)',
				total_hours: 0.75,
				project_count: 1
			},
			{
				user_id: 4,
				first_name: 'Ken',
				slack_id: 'U004',
				slack_username: 'ken',
				slack_avatar_url: 'https://avatars.slack-edge.com/ken.png',
				total_hours: 0.5,
				project_count: 1
			}
		]);
		const board = await getApprovedHoursLeaderboard(10, now);
		expect(formatLeaderboardHours(1)).toBe('1 hr');
		expect(formatLeaderboardHours(42.5)).toBe('42.5 hrs');
		expect(formatLeaderboardMessage(board)).toBe(
			[
				'*Leaderboard* :tw_trophy: :partyparrot:',
				'Top 10 shippers by total approved hours :orpheus-happy:',
				'',
				':tw_first_place_medal: *@ada* — *42.5 hrs* (3 projects) :blobby-crown:',
				':tw_second_place_medal: *@grace* — *1 hr* (1 project)',
				':tw_third_place_medal: *Linus* — *0.75 hrs* (1 project)',
				'*4.* @ken — *0.5 hrs* (1 project)',
				'',
				'_Timestamp: January 1, 2027 at 7:25 AM UTC_'
			].join('\n')
		);

		const blocks = formatLeaderboardBlocks(board);
		expect(blocks).toHaveLength(6); // header section + 4 context rows + timestamp context
		expect(blocks[1]).toEqual({
			type: 'context',
			elements: [
				{ type: 'image', image_url: 'https://avatars.slack-edge.com/ada.png', alt_text: 'ada' },
				{
					type: 'mrkdwn',
					text: ':tw_first_place_medal: *@ada* — *42.5 hrs* (3 projects) :blobby-crown:'
				}
			]
		});
		// Missing or non-http(s) avatar URLs gracefully omit the image element
		expect(blocks[2]).toEqual({
			type: 'context',
			elements: [{ type: 'mrkdwn', text: ':tw_second_place_medal: *@grace* — *1 hr* (1 project)' }]
		});
		expect(blocks[3]).toEqual({
			type: 'context',
			elements: [
				{ type: 'mrkdwn', text: ':tw_third_place_medal: *Linus* — *0.75 hrs* (1 project)' }
			]
		});
	});
});
