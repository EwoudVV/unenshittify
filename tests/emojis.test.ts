import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	bulkUpsertSlackEmojis,
	normalizeSlackEmojiCatalog
} from '../src/lib/server/emojiCatalog.ts';

const mockFindMany = vi.fn(async () => []);
const mockAggregate = vi.fn(async () => ({ _max: { updatedAt: null } }));
const mockExecuteRaw = vi.fn(async () => 1);

vi.mock('#lib/server/prisma', () => ({
	getPrisma: () => ({
		slackEmoji: {
			findMany: mockFindMany,
			aggregate: mockAggregate
		},
		$executeRaw: mockExecuteRaw
	})
}));

vi.mock('../src/lib/server/prisma.ts', () => ({
	getPrisma: () => ({
		slackEmoji: {
			findMany: mockFindMany,
			aggregate: mockAggregate
		},
		$executeRaw: mockExecuteRaw
	})
}));

vi.mock('$app/env/private', () => ({
	DATABASE_URL: 'postgres://test',
	INITIAL_STAFF_IDS: ''
}));

import {
	clearSlackEmojiCache,
	isEmojiCatalogReady,
	lookupSlackEmojis,
	startEmojiSync,
	stopEmojiSync,
	syncCachetEmojisToDb
} from '../src/lib/server/emojis.ts';

describe('slack emoji SQL catalog normalization and bulk sync', () => {
	afterEach(() => {
		clearSlackEmojiCache();
		vi.restoreAllMocks();
		mockFindMany.mockClear();
		mockAggregate.mockClear();
		mockExecuteRaw.mockClear();
	});

	it('normalizes Cachet array format and resolves multi-hop aliases cleanly', () => {
		const rows = normalizeSlackEmojiCatalog([
			{
				name: 'Yay',
				alias: null,
				imageUrl: 'https://emoji.slack-edge.com/T0/yay/abc.gif',
				expiration: '2026-12-06T14:00:00.000Z'
			},
			{
				name: 'wahoo',
				alias: 'yay',
				imageUrl: 'https://emoji.slack-edge.com/T0/wahoo/fallback.png',
				expiration: null
			},
			{
				name: 'broken_alias',
				alias: 'missing_target',
				imageUrl: 'not-a-url',
				expiration: null
			}
		]);

		expect(rows).toHaveLength(2);
		expect(rows[0]).toMatchObject({
			name: 'yay',
			imageUrl: 'https://emoji.slack-edge.com/T0/yay/abc.gif',
			aliasOf: null
		});
		expect(rows[1]).toMatchObject({
			name: 'wahoo',
			imageUrl: 'https://emoji.slack-edge.com/T0/wahoo/fallback.png',
			aliasOf: 'yay'
		});
	});

	it('normalizes Slack emoji.list map format including alias chains', () => {
		const rows = normalizeSlackEmojiCatalog({
			ok: true,
			emoji: {
				blobhaj: 'https://emoji.slack-edge.com/T0/blobhaj/b.png',
				shark: 'alias:blobhaj',
				heart_alias: 'alias:heart',
				loop_a: 'alias:loop_b',
				loop_b: 'alias:loop_a'
			}
		});

		expect(rows).toEqual([
			{
				name: 'blobhaj',
				imageUrl: 'https://emoji.slack-edge.com/T0/blobhaj/b.png',
				aliasOf: null,
				expiresAt: null
			},
			{
				name: 'shark',
				imageUrl: 'https://emoji.slack-edge.com/T0/blobhaj/b.png',
				aliasOf: 'blobhaj',
				expiresAt: null
			}
		]);
	});

	it('batches SQL UNNEST upserts cleanly into chunks', async () => {
		const executeRaw = vi.fn(async () => 1);
		const entries = [
			{
				name: 'a',
				imageUrl: 'https://emoji.slack-edge.com/a.png',
				aliasOf: null,
				expiresAt: null
			},
			{
				name: 'b',
				imageUrl: 'https://emoji.slack-edge.com/b.png',
				aliasOf: null,
				expiresAt: null
			},
			{
				name: 'c',
				imageUrl: 'https://emoji.slack-edge.com/c.png',
				aliasOf: 'a',
				expiresAt: null
			}
		];

		const count = await bulkUpsertSlackEmojis({ $executeRaw: executeRaw }, entries, 2);
		expect(count).toBe(3);
		expect(executeRaw).toHaveBeenCalledTimes(2);
	});

	it('guards prototype keys, syncs single-flight in background, and never fetches during lookupSlackEmojis', async () => {
		const fetchMock = vi.fn(async () => ({
			ok: true,
			text: async () =>
				JSON.stringify([
					{
						name: 'yay',
						alias: null,
						imageUrl: 'https://emoji.slack-edge.com/T0/yay/abc.gif',
						expiration: null
					},
					{
						name: 'blobhaj',
						alias: null,
						imageUrl: 'https://emoji.slack-edge.com/T0/blobhaj/b.png',
						expiration: null
					}
				])
		}));
		vi.stubGlobal('fetch', fetchMock);

		const names = [
			'constructor',
			'__proto__',
			'toString',
			'yay',
			'blobhaj',
			'missing1',
			'missing2',
			'missing3'
		];

		// Lookup before background sync finishes must return immediately with zero network fetches.
		const beforeSync = await lookupSlackEmojis(names);
		expect(beforeSync).toEqual({});
		expect(fetchMock).toHaveBeenCalledTimes(0);

		// Background sync performs 1 single-flight catalog fetch even under concurrent calls.
		await Promise.all([syncCachetEmojisToDb(), syncCachetEmojisToDb()]);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(fetchMock).toHaveBeenCalledWith('https://cachet.dunkirk.sh/emojis', expect.any(Object));

		const resolved = await lookupSlackEmojis(names);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(resolved.yay).toBe('https://emoji.slack-edge.com/T0/yay/abc.gif');
		expect(resolved.blobhaj).toBe('https://emoji.slack-edge.com/T0/blobhaj/b.png');
		expect(Object.hasOwn(resolved, 'constructor')).toBe(false);
		expect(Object.hasOwn(resolved, 'toString')).toBe(false);
		expect(Object.hasOwn(resolved, '__proto__')).toBe(false);
	});

	it('backs off after a Cachet outage instead of refetching repeatedly', async () => {
		const fetchMock = vi.fn(async () => ({
			ok: false,
			status: 503,
			statusText: 'Service Unavailable'
		}));
		vi.stubGlobal('fetch', fetchMock);

		await expect(syncCachetEmojisToDb()).rejects.toThrow('503');
		// Subsequent sync attempts during backoff return 0 without calling fetch again.
		for (let i = 0; i < 5; i++) {
			expect(await syncCachetEmojisToDb()).toBe(0);
			const res = await lookupSlackEmojis([`outage_${i}`]);
			expect(res).toEqual({});
		}

		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('keeps retrying when the 6h sync runs during a backoff', async () => {
		vi.useFakeTimers();
		try {
			let cachetUp = false;
			const fetchMock = vi.fn(async () =>
				cachetUp
					? {
							ok: true,
							text: async () =>
								JSON.stringify([
									{
										name: 'yay',
										alias: null,
										imageUrl: 'https://emoji.slack-edge.com/T0/yay/abc.gif',
										expiration: null
									}
								])
						}
					: { ok: false, status: 503, statusText: 'Service Unavailable' }
			);
			vi.stubGlobal('fetch', fetchMock);
			vi.spyOn(console, 'warn').mockImplementation(() => {});

			startEmojiSync();
			// cachet is down for 6h, so the 6h sync lands inside one of the backoffs
			await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000 + 1000);
			expect(isEmojiCatalogReady()).toBe(false);

			// once it is back, the next retry (at most 30 min of backoff away) has to pick it up
			cachetUp = true;
			await vi.advanceTimersByTimeAsync(32 * 60 * 1000);
			expect(isEmojiCatalogReady()).toBe(true);
		} finally {
			stopEmojiSync();
			vi.useRealTimers();
		}
	});
});
