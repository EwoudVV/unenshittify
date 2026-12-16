import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	verifyPasskeyAssertion: vi.fn(),
	requireStaff: vi.fn(),
	getOwnedProject: vi.fn(),
	hasPersonalInfo: vi.fn(),
	fetchRepoBomRows: vi.fn(),
	checkRepo: vi.fn(),
	runPreflightChecks: vi.fn(),
	createShip: vi.fn(),
	logEvent: vi.fn(),
	prisma: {
		user: {
			findUnique: vi.fn(),
			update: vi.fn()
		},
		teamMember: {
			findUnique: vi.fn()
		},
		session: {
			deleteMany: vi.fn()
		},
		reviewClaim: {
			findUnique: vi.fn(),
			deleteMany: vi.fn()
		},
		ship: {
			deleteMany: vi.fn()
		},
		journalEntry: {
			findMany: vi.fn(),
			create: vi.fn()
		},
		$transaction: vi.fn()
	}
}));

vi.mock('$app/env', () => ({ dev: true }));
vi.mock('$app/env/private', () => ({
	DATABASE_URL: 'postgres://test',
	INITIAL_STAFF_IDS: '',
	GITHUB_TOKEN: '',
	CDN_API_KEY: '',
	CDN_URL: '',
	HACKATIME_URL: '',
	SESSION_SECRET: 'test-secret'
}));
vi.mock('#lib/server/prisma.ts', () => ({ getPrisma: () => mocks.prisma }));
vi.mock('#lib/server/access.ts', () => ({ requireStaff: mocks.requireStaff }));
vi.mock('#lib/server/passkeys.ts', () => ({
	verifyPasskeyAssertion: mocks.verifyPasskeyAssertion
}));
vi.mock('#lib/server/audit.ts', () => ({ logEvent: mocks.logEvent }));
vi.mock('#lib/server/projects.ts', async () => {
	const actual = await vi.importActual<typeof import('../src/lib/server/projects.ts')>(
		'../src/lib/server/projects.ts'
	);
	return { ...actual, getOwnedProject: mocks.getOwnedProject };
});
vi.mock('#lib/server/ships.ts', async () => {
	const actual = await vi.importActual<typeof import('../src/lib/server/ships.ts')>(
		'../src/lib/server/ships.ts'
	);
	return {
		...actual,
		hasPersonalInfo: mocks.hasPersonalInfo,
		createShip: mocks.createShip
	};
});
vi.mock('#lib/server/bom.ts', () => ({ fetchRepoBomRows: mocks.fetchRepoBomRows }));
vi.mock('#lib/server/github.ts', async () => {
	const actual = await vi.importActual<typeof import('../src/lib/server/github.ts')>(
		'../src/lib/server/github.ts'
	);
	return { ...actual, checkRepo: mocks.checkRepo };
});
vi.mock('#lib/server/preflight.ts', async () => {
	const actual = await vi.importActual<typeof import('../src/lib/server/preflight.ts')>(
		'../src/lib/server/preflight.ts'
	);
	return { ...actual, runPreflightChecks: mocks.runPreflightChecks };
});
vi.mock('#lib/server/tickets/runtime.ts', () => ({ getSlackWebClient: () => ({}) }));

import { computeBomColumnTotal, getNumericBomColumns } from '../src/lib/bom.ts';
import { isPrivateOrReservedIp } from '../src/lib/server/preflight.ts';
import { CLAIM_MINUTES } from '../src/lib/server/review.ts';
import { parseShipForm } from '../src/lib/server/ships.ts';
import { POST as adminCommandPost } from '../src/routes/api/admin/command/+server.ts';
import { actions as projectActions } from '../src/routes/(app)/projects/[id]/+page.server.ts';
import { actions as shipActions } from '../src/routes/(app)/projects/[id]/ship/+page.server.ts';

describe('SSRF IP checks', () => {
	it('blocks IPv4-mapped IPv6 hex and dotted loopback/private addresses', () => {
		expect(isPrivateOrReservedIp('[::ffff:7f00:1]')).toBe(true);
		expect(isPrivateOrReservedIp('::ffff:7f00:1')).toBe(true);
		expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('::ffff:a00:1')).toBe(true);
		expect(isPrivateOrReservedIp('::1')).toBe(true);
		expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
		expect(isPrivateOrReservedIp('8.8.8.8')).toBe(false);
		expect(isPrivateOrReservedIp('2606:4700:4700::1111')).toBe(false);
	});
});

describe('BOM CSV summary row exclusion', () => {
	it('does not double-count TOTAL or Subtotal rows', () => {
		const rows = [
			['Part', 'Qty', 'Total'],
			['ESP32', '1', '$10.00'],
			['PCB', '1', '$15.50'],
			['TOTAL', '', '$25.50']
		];
		const numeric = getNumericBomColumns(rows);
		const computed = computeBomColumnTotal(rows, 2, numeric);
		expect(computed?.rounded).toBe(25.5);
		expect(computed?.count).toBe(2);
	});
});

describe('ban_user admin command', () => {
	it('requires passkey confirmation and blocks banning staff', async () => {
		mocks.requireStaff.mockResolvedValue({ user: { id: 1, slackId: 'UADMIN' } });

		const noPasskey = await adminCommandPost({
			locals: {},
			request: new Request('https://example.com/api/admin/command', {
				method: 'POST',
				body: JSON.stringify({ action: 'ban_user', payload: { targetUserId: 2 } })
			}),
			url: new URL('https://example.com/api/admin/command'),
			cookies: { get: () => undefined, set: vi.fn(), delete: vi.fn() }
		} as never);
		expect(noPasskey.status).toBe(403);

		mocks.verifyPasskeyAssertion.mockResolvedValue({ ok: true });
		mocks.prisma.user.findUnique.mockResolvedValue({ id: 2, slackId: 'USTAFF' });
		mocks.prisma.teamMember.findUnique.mockResolvedValue({ roles: ['admin'] });

		const staffBan = await adminCommandPost({
			locals: {},
			request: new Request('https://example.com/api/admin/command', {
				method: 'POST',
				body: JSON.stringify({
					action: 'ban_user',
					assertion: { id: 'a' },
					payload: { targetUserId: 2 }
				})
			}),
			url: new URL('https://example.com/api/admin/command'),
			cookies: { get: () => undefined, set: vi.fn(), delete: vi.fn() }
		} as never);
		expect(staffBan.status).toBe(403);

		mocks.prisma.teamMember.findUnique.mockResolvedValue(null);
		const okBan = await adminCommandPost({
			locals: {},
			request: new Request('https://example.com/api/admin/command', {
				method: 'POST',
				body: JSON.stringify({
					action: 'ban_user',
					assertion: { id: 'a' },
					payload: { targetUserId: 2, reason: 'spam' }
				})
			}),
			url: new URL('https://example.com/api/admin/command'),
			cookies: { get: () => undefined, set: vi.fn(), delete: vi.fn() }
		} as never);
		expect(okBan.status).toBe(200);
		expect(mocks.prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 2 } });
	});
});

describe('withdraw ship (removeFromQueue)', () => {
	it('allows withdrawing when claim is expired and blocks when claim is active', async () => {
		mocks.getOwnedProject.mockResolvedValue({
			id: 10,
			ships: [{ id: 99, status: 'pending' }]
		});

		mocks.prisma.reviewClaim.findUnique.mockResolvedValue({
			shipId: 99,
			lastSeenAt: new Date()
		});
		const blocked = (await projectActions.removeFromQueue({
			locals: { user: { id: 5, slackId: 'U5' } },
			params: { id: '10' }
		} as never)) as { status: number };
		expect(blocked.status).toBe(409);

		mocks.prisma.reviewClaim.findUnique.mockResolvedValue({
			shipId: 99,
			lastSeenAt: new Date(Date.now() - (CLAIM_MINUTES + 1) * 60_000)
		});
		mocks.prisma.$transaction.mockImplementation(async (fn: (tx: typeof mocks.prisma) => unknown) =>
			fn(mocks.prisma)
		);
		mocks.prisma.reviewClaim.deleteMany.mockResolvedValue({ count: 1 });
		mocks.prisma.ship.deleteMany.mockResolvedValue({ count: 1 });

		const allowed = await projectActions.removeFromQueue({
			locals: { user: { id: 5, slackId: 'U5' } },
			params: { id: '10' }
		} as never);
		expect(allowed).toEqual({ removedFromQueue: true });
	});
});

describe('ship action and journals', () => {
	it('accepts selfhosted and firmware demo types', () => {
		for (const demoType of ['selfhosted', 'firmware'] as const) {
			const fd = new FormData();
			fd.set('demoType', demoType);
			fd.set('demoUrl', 'https://github.com/user/repo/releases');
			fd.set('hackatime', 'my-app');
			const res = parseShipForm(fd, { kind: 'software', needsPersonal: false });
			expect(res.ok).toBe(true);
			if (res.ok) expect(res.data.demoType).toBe(demoType);
		}
	});

	it('blocks shipping when yswsEligible is false', async () => {
		mocks.getOwnedProject.mockResolvedValue({
			id: 10,
			kind: 'software',
			name: 'proj',
			description: 'desc',
			repoUrl: 'https://github.com/user/repo',
			demoUrl: 'https://example.com',
			coverImageUrl: 'https://example.com/img.png',
			hackatimeProject: 'proj',
			whatGotWorse: 'ads',
			gotWorseLink: 'https://example.com',
			replacesWhat: 'thing',
			ships: [],
			journal: { _count: { entries: 1 } }
		});

		const fd = new FormData();
		fd.set('demoType', 'selfhosted');

		const res = (await shipActions.default({
			locals: { user: { id: 5, yswsEligible: false } },
			params: { id: '10' },
			request: new Request('https://example.com/projects/10/ship', { method: 'POST', body: fd }),
			url: new URL('https://example.com/projects/10/ship')
		} as never)) as { status: number; data: { problem?: string } };
		expect(res.status).toBe(400);
		expect(res.data.problem).toContain('auth.hackclub.com');
	});

	it('validates journal entries require title, content, and hours', async () => {
		mocks.getOwnedProject.mockResolvedValue({ id: 10, ships: [] });
		const fd = new FormData();
		fd.set('title', '');
		fd.set('content', 'short');
		fd.set('timeLogged', '0');

		const res = (await projectActions.addJournalEntry({
			locals: { user: { id: 5 } },
			params: { id: '10' },
			request: new Request('https://example.com/projects/10', { method: 'POST', body: fd })
		} as never)) as { status: number };
		expect(res.status).toBe(400);
	});
});
