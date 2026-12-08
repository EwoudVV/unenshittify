import { describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ deleted: [] as unknown[] }));
vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({
	getPrisma: () => ({
		reviewClaim: {
			deleteMany: async (args: unknown) => {
				db.deleted.push(args);
				return { count: 1 };
			}
		}
	})
}));
vi.mock('../src/lib/server/tickets/runtime.ts', () => ({ getSlackWebClient: () => ({}) }));

import { releaseClaim } from '../src/lib/server/review.ts';

describe('letting go of a ship', () => {
	it('only ever removes your own claim on that ship', async () => {
		await releaseClaim(12, 7);
		expect(db.deleted).toEqual([{ where: { shipId: 12, userId: 7 } }]);
	});
});
