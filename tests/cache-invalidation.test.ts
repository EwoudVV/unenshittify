import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	teamMember: { findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
	session: { findUnique: vi.fn(), update: vi.fn(), deleteMany: vi.fn() }
}));

vi.mock('$app/env', () => ({ dev: true }));
vi.mock('#lib/server/prisma.ts', () => ({ getPrisma: () => mocks }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => mocks }));

import { invalidateStaffAccessCache, staffAccess } from '../src/lib/server/access.ts';
import {
	clearSessionCache,
	invalidateUserSessionCache,
	validateSession
} from '../src/lib/server/auth/session.ts';
import { PrismaRoleStore } from '../src/lib/server/roles.ts';

const user = { id: 7, slackId: 'UCACHE' } as Parameters<typeof staffAccess>[0];
const TOKEN = 'a'.repeat(43);

// the caches are off under vitest, so turn them on for these tests only
let savedVitest: string | undefined;
beforeEach(() => {
	savedVitest = process.env.VITEST;
	delete process.env.VITEST;
	invalidateStaffAccessCache();
	clearSessionCache();
	for (const group of Object.values(mocks)) for (const fn of Object.values(group)) fn.mockReset();
});
afterEach(() => {
	process.env.VITEST = savedVitest;
});

describe('staff access cache', () => {
	it('serves repeat lookups from the cache until it is cleared', async () => {
		mocks.teamMember.findUnique.mockResolvedValue({ roles: ['admin'] });
		expect((await staffAccess(user)).admin).toBe(true);
		expect((await staffAccess(user)).admin).toBe(true);
		expect(mocks.teamMember.findUnique).toHaveBeenCalledTimes(1);

		mocks.teamMember.findUnique.mockResolvedValue(null);
		invalidateStaffAccessCache('UCACHE');
		expect((await staffAccess(user)).admin).toBe(false);
	});

	it('is cleared when the role store changes or removes someone', async () => {
		mocks.teamMember.findUnique.mockResolvedValue({ roles: ['admin'] });
		await staffAccess(user);

		const store = new PrismaRoleStore();
		mocks.teamMember.deleteMany.mockResolvedValue({ count: 1 });
		await store.removeMember('UCACHE');
		mocks.teamMember.findUnique.mockResolvedValue(null);
		expect((await staffAccess(user)).admin).toBe(false);

		mocks.teamMember.upsert.mockResolvedValue({ slackUserId: 'UCACHE', roles: ['support'] });
		await store.upsertMember({ slackUserId: 'UCACHE', roles: ['support'] });
		mocks.teamMember.findUnique.mockResolvedValue({ roles: ['support'] });
		expect((await staffAccess(user)).support).toBe(true);
	});
});

describe('session cache', () => {
	it('drops a user right away when their cache is cleared (what a ban does)', async () => {
		const expiresAt = new Date(Date.now() + 29 * 24 * 60 * 60 * 1000);
		mocks.session.findUnique.mockResolvedValue({ expiresAt, user: { id: 7, bannedAt: null } });
		expect(await validateSession(TOKEN)).not.toBeNull();
		expect(await validateSession(TOKEN)).not.toBeNull();
		expect(mocks.session.findUnique).toHaveBeenCalledTimes(1);

		// the ban deletes their sessions
		mocks.session.findUnique.mockResolvedValue(null);
		invalidateUserSessionCache(7);
		expect(await validateSession(TOKEN)).toBeNull();
	});
});
