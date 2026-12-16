import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	staffAccess: vi.fn(),
	getOwnedProject: vi.fn(),
	createShip: vi.fn(),
	fetchRepoBomRows: vi.fn(),
	checkRepo: vi.fn(),
	runPreflightChecks: vi.fn(),
	prisma: {
		project: { findFirst: vi.fn() },
		journalEntry: { findMany: vi.fn(), count: vi.fn() },
		user: { findUnique: vi.fn() }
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
	KAIROS_API_KEY: ''
}));
vi.mock('#lib/server/prisma.ts', () => ({ getPrisma: () => mocks.prisma }));
vi.mock('#lib/server/access.ts', () => ({ staffAccess: mocks.staffAccess }));
vi.mock('#lib/server/hours.ts', () => ({ currentTracker: () => ({ source: 'hackatime' }) }));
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
	return { ...actual, createShip: mocks.createShip };
});
vi.mock('#lib/server/bom.ts', async () => {
	const actual = await vi.importActual<typeof import('../src/lib/server/bom.ts')>(
		'../src/lib/server/bom.ts'
	);
	return { ...actual, fetchRepoBomRows: mocks.fetchRepoBomRows };
});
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

import { parseCsvRows } from '../src/lib/server/bom.ts';
import { permuteId30 } from '../src/lib/server/randomId.ts';
import { parseOrderForm } from '../src/lib/server/shop.ts';
import { load as journalsLoad } from '../src/routes/(app)/projects/[id]/journals/+page.server.ts';
import { actions as shipActions } from '../src/routes/(app)/projects/[id]/ship/+page.server.ts';

const noAccess = { quickCheck: false };

describe('journals page', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.prisma.project.findFirst.mockResolvedValue({
			id: 7,
			userId: 1,
			name: 'proj',
			kind: 'hardware',
			description: 'd',
			repoUrl: 'https://github.com/a/b',
			user: { firstName: 'Ada', lastName: 'Lovelace' }
		});
		mocks.prisma.journalEntry.findMany.mockResolvedValue([]);
		mocks.staffAccess.mockResolvedValue(noAccess);
	});

	const run = (user: unknown) =>
		journalsLoad({ locals: { user }, params: { id: '7' } } as never) as Promise<{
			isOwner: boolean;
			project: { maker: string };
		}>;

	it('is a 404 when logged out', async () => {
		await expect(run(null)).rejects.toMatchObject({ status: 404 });
		expect(mocks.prisma.journalEntry.findMany).not.toHaveBeenCalled();
	});

	it('is a 404 for someone else who isnt on the team', async () => {
		await expect(run({ id: 2 })).rejects.toMatchObject({ status: 404 });
	});

	it('shows the owner their journals', async () => {
		const data = await run({ id: 1 });
		expect(data.isOwner).toBe(true);
		expect(data.project.maker).toBe('Ada Lovelace');
	});

	it('shows reviewers and the rest of the team', async () => {
		mocks.staffAccess.mockResolvedValue({ quickCheck: true });
		const data = await run({ id: 2, slackId: 'U1' });
		expect(data.isOwner).toBe(false);
	});
});

describe('shop order form ids', () => {
	it('takes the new 10 digit project ids', () => {
		const id = permuteId30(1);
		expect(String(id)).toHaveLength(10);
		const form = new FormData();
		form.set('itemId', '3');
		form.set('projectId', String(id));
		form.set('quantity', '20');
		expect(parseOrderForm(form)).toMatchObject({ itemId: 3, projectId: id, quantity: 20 });
	});

	it('still refuses ids that dont fit a postgres int', () => {
		const form = new FormData();
		form.set('projectId', '2147483648');
		expect(parseOrderForm(form).projectId).toBeNull();
	});
});

describe('bom csv', () => {
	it('reads more than 40 parts', () => {
		const csv = ['part,qty,price', ...Array.from({ length: 120 }, (_, i) => `p${i},1,2`)].join(
			'\n'
		);
		expect(parseCsvRows(csv)).toHaveLength(121);
	});
});

describe('ship action', () => {
	const savedAddress = {
		addressLine1: '1 real st',
		addressLine2: null,
		city: 'Ghent',
		stateProvince: null,
		zipCode: '9000',
		country: 'Belgium'
	};

	const software = (id: number) => ({
		id,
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

	beforeEach(() => {
		vi.clearAllMocks();
		mocks.prisma.journalEntry.findMany.mockResolvedValue([]);
		mocks.checkRepo.mockResolvedValue({ ok: true, isPublic: true });
		mocks.runPreflightChecks.mockResolvedValue({ summary: { canShip: true } });
		mocks.createShip.mockResolvedValue({});
	});

	const ship = (id: number, fd: FormData) =>
		shipActions.default({
			locals: { user: { id: 5, yswsEligible: true } },
			params: { id: String(id) },
			request: new Request(`https://example.com/projects/${id}/ship`, {
				method: 'POST',
				body: fd
			}),
			url: new URL(`https://example.com/projects/${id}/ship`)
		} as never);

	const softwareForm = () => {
		const fd = new FormData();
		fd.set('demoType', 'web');
		return fd;
	};

	it('asks for the birthday when we dont have it', async () => {
		mocks.getOwnedProject.mockResolvedValue(software(21));
		mocks.prisma.user.findUnique.mockResolvedValue({ birthday: null, ...savedAddress });
		const res = (await ship(21, softwareForm())) as {
			status: number;
			data: { fieldErrors: Record<string, string> };
		};
		expect(res.status).toBe(400);
		expect(res.data.fieldErrors.birthday).toBe('add your birthday');
		expect(mocks.createShip).not.toHaveBeenCalled();
	});

	it('saves the birthday with the address from settings, not the form', async () => {
		mocks.getOwnedProject.mockResolvedValue(software(22));
		mocks.prisma.user.findUnique.mockResolvedValue({ birthday: null, ...savedAddress });
		const fd = softwareForm();
		fd.set('birthday', '2010-05-05');
		fd.set('addressLine1', 'sneaky other address');
		await expect(ship(22, fd)).rejects.toMatchObject({ status: 303 });
		const input = mocks.createShip.mock.calls[0][0].input;
		expect(input.personal).toMatchObject({
			birthday: new Date('2010-05-05T00:00:00Z'),
			addressLine1: '1 real st',
			city: 'Ghent',
			country: 'Belgium'
		});
	});

	it('doesnt ask again once we have the birthday', async () => {
		mocks.getOwnedProject.mockResolvedValue(software(23));
		mocks.prisma.user.findUnique.mockResolvedValue({
			birthday: new Date('2010-05-05T00:00:00Z'),
			...savedAddress
		});
		await expect(ship(23, softwareForm())).rejects.toMatchObject({ status: 303 });
		expect(mocks.createShip.mock.calls[0][0].input.personal).toBeNull();
	});

	it('wont use the repo as the demo for a hardware final build', async () => {
		mocks.getOwnedProject.mockResolvedValue({
			...software(24),
			kind: 'hardware',
			demoUrl: null,
			hackatimeProject: null
		});
		mocks.prisma.user.findUnique.mockResolvedValue({
			birthday: new Date('2010-05-05T00:00:00Z'),
			...savedAddress
		});
		const fd = new FormData();
		fd.set('stage', 'build');
		fd.set('demoUrl', 'https://github.com/user/repo');
		const res = (await ship(24, fd)) as {
			status: number;
			data: { fieldErrors: Record<string, string> };
		};
		expect(res.status).toBe(400);
		expect(res.data.fieldErrors.demoUrl).toBe('add a link to photos or a video of it working');
		expect(mocks.createShip).not.toHaveBeenCalled();
	});

	it('only lets a project try to ship once every 15 seconds', async () => {
		mocks.getOwnedProject.mockResolvedValue(software(25));
		mocks.prisma.user.findUnique.mockResolvedValue({
			birthday: new Date('2010-05-05T00:00:00Z'),
			...savedAddress
		});
		mocks.runPreflightChecks.mockResolvedValue({ summary: { canShip: false } });
		const first = (await ship(25, softwareForm())) as { status: number };
		expect(first.status).toBe(400);
		const second = (await ship(25, softwareForm())) as { status: number };
		expect(second.status).toBe(429);
		expect(mocks.runPreflightChecks).toHaveBeenCalledTimes(1);
	});
});
