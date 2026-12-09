import { isActionFailure, isHttpError, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({
	DATABASE_URL: 'postgres://test',
	INITIAL_STAFF_IDS: '',
	CDN_API_KEY: 'sk_cdn_test',
	CDN_URL: 'https://cdn.example'
}));

// roles by slack id, like team_members
const team = vi.hoisted(() => new Map<string, string[]>());
vi.mock('../src/lib/server/prisma.ts', () => ({
	getPrisma: () => ({
		teamMember: {
			findUnique: async ({ where }: { where: { slackUserId: string } }) => {
				const roles = team.get(where.slackUserId);
				return roles ? { roles } : null;
			}
		}
	})
}));

// the database half of shop.ts is faked here (shop-db.test.ts covers it). the form parsers stay real
const shop = vi.hoisted(() => ({
	loadFulfillmentQueue: vi.fn(),
	loadOrderForStaff: vi.fn(),
	fulfillOrder: vi.fn(),
	refuseOrder: vi.fn(),
	saveOrderNote: vi.fn(),
	loadItemsForStaff: vi.fn(),
	loadItemForStaff: vi.fn(),
	createItem: vi.fn(),
	updateItem: vi.fn(),
	setItemActive: vi.fn()
}));
vi.mock('../src/lib/server/shop.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('../src/lib/server/shop.ts')>()),
	...shop
}));
const dmOrderUpdate = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../src/lib/server/notify.ts', () => ({ dmOrderUpdate }));
const uploadScreenshot = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/server/cdn.ts', () => ({ uploadScreenshot }));

import { ShopProblem } from '../src/lib/server/shop.ts';
import { SHOP_PROBLEMS } from '../src/lib/shop.ts';
import { load as adminLoad } from '../src/routes/(app)/admin/+page.server.ts';
import { load as queueLoad } from '../src/routes/(app)/fulfillment/+page.server.ts';
import {
	actions as itemActions,
	load as itemLoad
} from '../src/routes/(app)/fulfillment/items/[id]/+page.server.ts';
import {
	actions as itemsActions,
	load as itemsLoad
} from '../src/routes/(app)/fulfillment/items/+page.server.ts';
import {
	actions as newItemActions,
	load as newItemLoad
} from '../src/routes/(app)/fulfillment/items/new/+page.server.ts';
import {
	actions as orderActions,
	load as orderLoad
} from '../src/routes/(app)/fulfillment/orders/[id]/+page.server.ts';

const ALEX = 'UALEX00001';
const ADMIN = 'UADMIN0001';
const REVIEWER = 'UREVIEW001';
const ALEX_STAFF = { userId: 1, slackId: ALEX };

function locals(slackId: string | null) {
	if (slackId === null) return { user: null };
	return {
		user: {
			id: slackId === ALEX ? 1 : 2,
			firstName: 'alex',
			lastName: 'k',
			email: 'alex@example.com',
			slackId,
			verificationStatus: 'verified',
			yswsEligible: true
		}
	};
}

function page(path: string, params: Record<string, string> = {}, slackId: string | null = ALEX) {
	return { locals: locals(slackId), params, url: new URL(`https://site.example${path}`) } as never;
}

function post(
	path: string,
	fields: Record<string, string | File>,
	params: Record<string, string> = {},
	slackId: string | null = ALEX
) {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	const request = new Request(`https://site.example${path}`, { method: 'POST', body });
	return { locals: locals(slackId), params, request, url: new URL(request.url) } as never;
}

/** runs a handler and returns what it threw (sveltekit errors and redirects are throws) */
async function thrown(fn: () => unknown): Promise<unknown> {
	try {
		await fn();
	} catch (err) {
		return err;
	}
	throw new Error('expected the handler to throw');
}

async function redirectOf(fn: () => unknown): Promise<string> {
	const err = await thrown(fn);
	if (!isRedirect(err)) throw err;
	expect(err.status).toBe(303);
	return err.location;
}

type Failure = {
	status: number;
	data: { values?: Record<string, string>; errors?: Record<string, string>; problem?: string };
};

function failure(result: unknown): Failure {
	expect(isActionFailure(result)).toBe(true);
	return result as Failure;
}

const picture = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'sticker.png');

function queueOrder(id: number, fields: Record<string, unknown> = {}) {
	return {
		id,
		status: 'pending',
		quantity: 1,
		totalRolls: 12,
		region: 'eu',
		requestedAt: new Date('2026-12-06T10:00:00Z'),
		updatedAt: new Date('2026-12-06T10:00:00Z'),
		options: [],
		shopItem: { id: 4, name: 'sticker pack', kind: 'physical' },
		user: { id: 7, firstName: 'sam', lastName: 'lee', slackId: 'USAM000001' },
		project: null,
		...fields
	};
}

// what an a1 mini order kept of the options picked
const comboPicks = [
	{ kind: 'variant', name: 'combo', extraRolls: '120' },
	{ kind: 'addon', name: 'spare nozzle', extraRolls: '0' }
];

function staffOrder(fields: Record<string, unknown> = {}) {
	return {
		...queueOrder(12),
		shopItem: {
			id: 4,
			name: 'sticker pack',
			kind: 'physical',
			imageUrl: 'https://cdn.example/s.png'
		},
		user: {
			id: 7,
			firstName: 'sam',
			lastName: 'lee',
			slackId: 'USAM000001',
			email: 's@example.com'
		},
		shippingAddress: {
			line1: '1 main st',
			line2: null,
			city: 'ghent',
			stateProvince: null,
			zipCode: '9000',
			country: 'belgium'
		},
		trackingUrl: null,
		fulfillmentNotes: null,
		internalNotes: 'check the address',
		decisionReason: null,
		handledByUser: null,
		...fields
	};
}

const sentChange = {
	orderId: 12,
	status: 'fulfilled' as const,
	slackId: 'USAM000001',
	itemName: 'sticker pack',
	quantity: 1,
	refund: null,
	reason: null,
	trackingUrl: 'https://track.example/1',
	note: null
};

const prices = { us: 10, eu: 12.5, uk: null, in: 5, ca: 10, au: 10, row: null };

const item = {
	id: 5,
	name: 'sticker pack',
	description: 'stickers',
	imageUrl: 'https://cdn.example/old.png',
	kind: 'physical',
	isActive: true,
	updatedAt: new Date('2026-12-01T00:00:00Z'),
	prices,
	options: [],
	orders: 3
};

const itemForm = {
	name: 'sticker pack',
	description: 'stickers',
	kind: 'physical',
	isActive: 'on',
	price_us: '10',
	price_eu: '12.50',
	price_uk: '',
	price_in: '5',
	price_ca: '10',
	price_au: '10',
	price_row: ''
};

beforeEach(() => {
	vi.clearAllMocks();
	team.clear();
	team.set(ALEX, ['fulfillment']);
	team.set(ADMIN, ['admin']);
	team.set(REVIEWER, ['reviewer', 'support', 'log']);
	shop.loadFulfillmentQueue.mockResolvedValue({ waiting: [], done: [] });
	shop.loadOrderForStaff.mockResolvedValue(staffOrder());
	shop.loadItemsForStaff.mockResolvedValue([item]);
	shop.loadItemForStaff.mockResolvedValue(item);
	shop.createItem.mockResolvedValue(9);
	uploadScreenshot.mockResolvedValue({ ok: true, id: 'f1', url: 'https://cdn.example/new.png' });
});

describe('who can open the shopkeeper pages', () => {
	const handlers: [string, (slackId: string | null) => unknown][] = [
		['the queue', (id) => queueLoad(page('/fulfillment', {}, id))],
		['an order', (id) => orderLoad(page('/fulfillment/orders/12', { id: '12' }, id))],
		['mark sent', (id) => orderActions.fulfill(post('/', { note: 'hi' }, { id: '12' }, id))],
		['refuse', (id) => orderActions.refuse(post('/', { reason: 'x' }, { id: '12' }, id))],
		['the note', (id) => orderActions.note(post('/', { internalNote: 'x' }, { id: '12' }, id))],
		['the items', (id) => itemsLoad(page('/fulfillment/items', {}, id))],
		['on and off', (id) => itemsActions.toggle(post('/', { id: '5', turn: 'on' }, {}, id))],
		['a new item', (id) => newItemLoad(page('/fulfillment/items/new', {}, id))],
		['adding it', (id) => newItemActions.default(post('/', itemForm, {}, id))],
		['an item', (id) => itemLoad(page('/fulfillment/items/5', { id: '5' }, id))],
		['saving it', (id) => itemActions.default(post('/', itemForm, { id: '5' }, id))]
	];

	it('is a 404 for anyone without fulfillment or admin, logged out included', async () => {
		for (const [what, run] of handlers) {
			for (const who of [REVIEWER, 'UNOBODY001', null]) {
				const err = await thrown(() => run(who));
				expect(isHttpError(err, 404), `${what} for ${who}`).toBe(true);
			}
		}
		for (const fn of Object.values(shop)) expect(fn).not.toHaveBeenCalled();
		expect(uploadScreenshot).not.toHaveBeenCalled();
	});

	it('lets fulfillment and admins in', async () => {
		await expect(queueLoad(page('/fulfillment', {}, ALEX))).resolves.toBeTruthy();
		await expect(queueLoad(page('/fulfillment', {}, ADMIN))).resolves.toBeTruthy();
	});

	it('shows the fulfillment link on /admin only to people who can open it', async () => {
		expect(await adminLoad(page('/admin', {}, ALEX))).toMatchObject({ fulfillment: true });
		expect(await adminLoad(page('/admin', {}, REVIEWER))).toMatchObject({ fulfillment: false });
	});
});

describe('/fulfillment', () => {
	it('lists what was ordered, and only links projects for people who can open them', async () => {
		shop.loadFulfillmentQueue.mockResolvedValue({
			waiting: [
				queueOrder(1, {
					quantity: 3,
					totalRolls: 30,
					shopItem: { id: 2, name: 'domain grant', kind: 'grant' }
				}),
				queueOrder(2, {
					quantity: 45,
					totalRolls: 45,
					shopItem: { id: 3, name: 'parts money', kind: 'parts' },
					project: { id: 8, name: 'macropad' }
				})
			],
			done: [queueOrder(3, { status: 'fulfilled' })]
		});
		const data = (await queueLoad(page('/fulfillment?done=fulfilled'))) as {
			waiting: Record<string, unknown>[];
			done: Record<string, unknown>[];
			projectLinks: boolean;
			decided: string | null;
		};
		expect(data.waiting.map((order) => order.what)).toEqual([
			'domain grant x3',
			'parts money ($45)'
		]);
		expect(data.waiting[1]).toMatchObject({
			id: 2,
			who: 'sam lee',
			rolls: 45,
			region: 'eu',
			requestedAt: '2026-12-06T10:00:00.000Z',
			project: { id: 8, name: 'macropad' }
		});
		expect(data.done[0]).toMatchObject({ id: 3, status: 'fulfilled', what: 'sticker pack' });
		expect(data.decided).toBe('fulfilled');
		expect(data.projectLinks).toBe(false);
		const admin = (await queueLoad(page('/fulfillment', {}, ADMIN))) as { projectLinks: boolean };
		expect(admin.projectLinks).toBe(true);
	});

	it('says which one they picked and what they added', async () => {
		shop.loadFulfillmentQueue.mockResolvedValue({
			waiting: [
				queueOrder(5, {
					options: comboPicks,
					shopItem: { id: 6, name: 'a1 mini', kind: 'physical' }
				})
			],
			done: []
		});
		const data = (await queueLoad(page('/fulfillment'))) as { waiting: { what: string }[] };
		expect(data.waiting[0].what).toBe('a1 mini (combo) + spare nozzle');
	});
});

describe('/fulfillment/orders/[id]', () => {
	const order = (fields: Record<string, string>) => post('/', fields, { id: '12' });

	it('shows the order with its address and email, and 404s for ones that dont exist', async () => {
		const data = (await orderLoad(page('/fulfillment/orders/12', { id: '12' }))) as {
			order: Record<string, unknown>;
			own: boolean;
		};
		expect(shop.loadOrderForStaff).toHaveBeenCalledWith(12);
		expect(data.order).toMatchObject({
			id: 12,
			what: 'sticker pack',
			maker: { name: 'sam lee', slackId: 'USAM000001', email: 's@example.com' },
			address: { line1: '1 main st', city: 'ghent', country: 'belgium' },
			internalNotes: 'check the address',
			handledBy: null
		});
		expect(data.own).toBe(false);

		for (const id of ['abc', '0', '-3', '1.5', '1e3', '12345678901']) {
			expect(isHttpError(await thrown(() => orderLoad(page('/', { id }))), 404)).toBe(true);
		}
		shop.loadOrderForStaff.mockResolvedValue(null);
		expect(isHttpError(await thrown(() => orderLoad(page('/', { id: '13' }))), 404)).toBe(true);
	});

	it('lists the options they picked, with what each one added', async () => {
		shop.loadOrderForStaff.mockResolvedValue(
			staffOrder({
				options: comboPicks,
				shopItem: { ...staffOrder().shopItem, name: 'a1 mini' }
			})
		);
		const data = (await orderLoad(page('/', { id: '12' }))) as { order: Record<string, unknown> };
		expect(data.order).toMatchObject({
			what: 'a1 mini (combo) + spare nozzle',
			options: comboPicks
		});
	});

	it('knows when the order is their own', async () => {
		shop.loadOrderForStaff.mockResolvedValue(staffOrder({ user: { ...staffOrder().user, id: 1 } }));
		const data = (await orderLoad(page('/', { id: '12' }))) as { own: boolean };
		expect(data.own).toBe(true);
	});

	it('marks it sent, has wipey dm them, then goes back to the queue', async () => {
		shop.fulfillOrder.mockResolvedValue(sentChange);
		const location = await redirectOf(() =>
			orderActions.fulfill(order({ trackingUrl: ' https://track.example/1 ', note: '' }))
		);
		expect(location).toBe('/fulfillment?done=fulfilled');
		expect(shop.fulfillOrder).toHaveBeenCalledWith(ALEX_STAFF, 12, {
			trackingUrl: 'https://track.example/1',
			note: null
		});
		expect(dmOrderUpdate).toHaveBeenCalledWith({
			...sentChange,
			ordersUrl: 'https://site.example/shop/orders'
		});
	});

	it('sends the form back when theres nothing to tell them, or the link isnt one', async () => {
		const empty = failure(await orderActions.fulfill(order({ trackingUrl: '', note: '' })));
		expect(empty.status).toBe(400);
		expect(empty.data.errors?.note).toBeTruthy();
		const bad = failure(await orderActions.fulfill(order({ trackingUrl: 'nope', note: 'hi' })));
		expect(bad.data).toMatchObject({ values: { trackingUrl: 'nope', note: 'hi' } });
		expect(bad.data.errors?.trackingUrl).toBeTruthy();
		expect(shop.fulfillOrder).not.toHaveBeenCalled();
		expect(dmOrderUpdate).not.toHaveBeenCalled();
	});

	it('says why a decision didnt go through, and dms nobody', async () => {
		shop.fulfillOrder.mockRejectedValue(new ShopProblem('not_pending'));
		const sent = failure(await orderActions.fulfill(order({ note: 'on its way' })));
		expect(sent.status).toBe(409);
		expect(sent.data).toMatchObject({
			problem: SHOP_PROBLEMS.not_pending,
			values: { trackingUrl: '', note: 'on its way' }
		});

		shop.refuseOrder.mockRejectedValue(new ShopProblem('own'));
		const refused = failure(
			await orderActions.refuse(order({ decision: 'rejected', reason: 'fraud' }))
		);
		expect(refused.data).toMatchObject({
			problem: SHOP_PROBLEMS.own,
			values: { decision: 'rejected', reason: 'fraud' }
		});
		expect(dmOrderUpdate).not.toHaveBeenCalled();
	});

	it('lets other errors through', async () => {
		shop.fulfillOrder.mockRejectedValue(new Error('database down'));
		await expect(orderActions.fulfill(order({ note: 'hi' }))).rejects.toThrow('database down');
	});

	it('rejects or cancels it with a reason, and the dm says so', async () => {
		const change = {
			...sentChange,
			status: 'cancelled' as const,
			refund: 12,
			reason: 'sold out',
			trackingUrl: null
		};
		shop.refuseOrder.mockResolvedValue(change);
		const location = await redirectOf(() =>
			orderActions.refuse(order({ decision: 'cancelled', reason: ' sold out ' }))
		);
		expect(location).toBe('/fulfillment?done=cancelled');
		expect(shop.refuseOrder).toHaveBeenCalledWith(ALEX_STAFF, 12, {
			status: 'cancelled',
			reason: 'sold out'
		});
		expect(dmOrderUpdate).toHaveBeenCalledWith({
			...change,
			ordersUrl: 'https://site.example/shop/orders'
		});
	});

	it('wants a decision and a reason before refusing', async () => {
		const result = failure(await orderActions.refuse(order({ decision: 'maybe', reason: '' })));
		expect(result.status).toBe(400);
		expect(Object.keys(result.data.errors ?? {}).sort()).toEqual(['decision', 'reason']);
		expect(shop.refuseOrder).not.toHaveBeenCalled();
	});

	it('saves the staff note, clears it when its empty, and keeps it short', async () => {
		expect(await orderActions.note(order({ internalNote: '  call them first ' }))).toEqual({
			form: 'note',
			saved: 'saved'
		});
		expect(shop.saveOrderNote).toHaveBeenLastCalledWith(ALEX_STAFF, 12, 'call them first');
		expect(await orderActions.note(order({ internalNote: '   ' }))).toEqual({
			form: 'note',
			saved: 'cleared'
		});
		expect(shop.saveOrderNote).toHaveBeenLastCalledWith(ALEX_STAFF, 12, null);

		const long = failure(await orderActions.note(order({ internalNote: 'x'.repeat(2001) })));
		expect(long.status).toBe(400);
		expect(long.data.errors?.internalNote).toBeTruthy();
		expect(shop.saveOrderNote).toHaveBeenCalledTimes(2);
	});
});

describe('/fulfillment/items', () => {
	it('turns items on and off', async () => {
		expect(await itemsActions.toggle(post('/', { id: '5', turn: 'off' }))).toEqual({
			id: 5,
			turned: 'off'
		});
		expect(shop.setItemActive).toHaveBeenLastCalledWith(ALEX_STAFF, 5, false);
		await itemsActions.toggle(post('/', { id: '5', turn: 'on' }));
		expect(shop.setItemActive).toHaveBeenLastCalledWith(ALEX_STAFF, 5, true);
	});

	it('refuses a turn that isnt on or off, and says when the item is gone', async () => {
		expect(failure(await itemsActions.toggle(post('/', { id: '5', turn: 'yes' }))).status).toBe(
			400
		);
		expect(shop.setItemActive).not.toHaveBeenCalled();
		shop.setItemActive.mockRejectedValue(new ShopProblem('gone'));
		const gone = failure(await itemsActions.toggle(post('/', { id: '5', turn: 'on' })));
		expect(gone.data.problem).toBe(SHOP_PROBLEMS.gone);
	});
});

describe('/fulfillment/items/new', () => {
	it('needs a picture, and keeps what they typed', async () => {
		const result = failure(await newItemActions.default(post('/', itemForm)));
		expect(result.status).toBe(400);
		expect(result.data.errors).toEqual({ picture: 'add a picture' });
		expect(result.data.values).toMatchObject({ name: 'sticker pack', price_eu: '12.5' });
		expect(uploadScreenshot).not.toHaveBeenCalled();
		expect(shop.createItem).not.toHaveBeenCalled();
	});

	it('marks every field that needs fixing, the picture too, before uploading anything', async () => {
		const result = failure(
			await newItemActions.default(post('/', { ...itemForm, name: '', price_us: 'ten' }))
		);
		expect(Object.keys(result.data.errors ?? {}).sort()).toEqual(['name', 'picture', 'price_us']);
		expect(result.data.values).toMatchObject({ price_us: 'ten', description: 'stickers' });
		expect(uploadScreenshot).not.toHaveBeenCalled();
	});

	it('uploads the picture, adds the item and goes back to the list', async () => {
		const file = picture();
		const location = await redirectOf(() =>
			newItemActions.default(post('/', { ...itemForm, picture: file }))
		);
		expect(location).toBe('/fulfillment/items?done=added');
		const [sent, opts] = uploadScreenshot.mock.calls[0] as unknown as [File, object];
		expect(sent.name).toBe('sticker.png');
		expect(opts).toEqual({ apiKey: 'sk_cdn_test', baseUrl: 'https://cdn.example' });
		expect(shop.createItem).toHaveBeenCalledWith(ALEX_STAFF, {
			name: 'sticker pack',
			description: 'stickers',
			kind: 'physical',
			isActive: true,
			prices,
			options: [],
			imageUrl: 'https://cdn.example/new.png'
		});
	});

	it('says what went wrong with the upload, and adds nothing', async () => {
		uploadScreenshot.mockResolvedValue({ ok: false, reason: 'not_image' });
		const result = failure(
			await newItemActions.default(post('/', { ...itemForm, picture: picture() }))
		);
		expect(result.data.errors?.picture).toMatch(/png, jpg or webp/);
		expect(result.data.values).toMatchObject({ name: 'sticker pack', isActive: 'on' });
		expect(shop.createItem).not.toHaveBeenCalled();
	});
});

describe('/fulfillment/items/[id]', () => {
	it('starts the form from the item, blank where it isnt sold', async () => {
		const data = (await itemLoad(page('/', { id: '5' }))) as { values: Record<string, string> };
		expect(data.values).toEqual({ ...itemForm, price_eu: '12.5' });
	});

	it('keeps the old picture when no new one is picked', async () => {
		const location = await redirectOf(() => itemActions.default(post('/', itemForm, { id: '5' })));
		expect(location).toBe('/fulfillment/items?done=saved');
		expect(uploadScreenshot).not.toHaveBeenCalled();
		expect(shop.updateItem).toHaveBeenCalledWith(ALEX_STAFF, 5, {
			name: 'sticker pack',
			description: 'stickers',
			kind: 'physical',
			isActive: true,
			prices,
			options: [],
			imageUrl: null
		});
	});

	it('uploads a new picture when one is picked', async () => {
		await redirectOf(() =>
			itemActions.default(post('/', { ...itemForm, isActive: '', picture: picture() }, { id: '5' }))
		);
		expect(shop.updateItem).toHaveBeenCalledWith(
			ALEX_STAFF,
			5,
			expect.objectContaining({ isActive: false, imageUrl: 'https://cdn.example/new.png' })
		);
	});

	it('starts the option rows from the item and keeps their ids when its saved', async () => {
		shop.loadItemForStaff.mockResolvedValue({
			...item,
			options: [
				{ id: 'paperbk1', kind: 'variant', name: 'paperback', extraRolls: '0' },
				{ id: 'dock0001', kind: 'addon', name: 'charging dock', extraRolls: '5' },
				{ id: 'hardcvr1', kind: 'variant', name: 'hardcover', extraRolls: '12.5' }
			]
		});
		const data = (await itemLoad(page('/', { id: '5' }))) as { values: Record<string, string> };
		const rows = {
			variant_0_id: 'paperbk1',
			variant_0_name: 'paperback',
			variant_0_extra: '0',
			variant_1_id: 'hardcvr1',
			variant_1_name: 'hardcover',
			variant_1_extra: '12.5',
			addon_0_id: 'dock0001',
			addon_0_name: 'charging dock',
			addon_0_extra: '5'
		};
		expect(data.values).toEqual({ ...itemForm, price_eu: '12.5', ...rows });

		// the form sends the rows back as they were, with a new variant at the end
		await redirectOf(() =>
			itemActions.default(
				post(
					'/',
					{
						...itemForm,
						...rows,
						variant_2_id: '',
						variant_2_name: 'signed',
						variant_2_extra: '30'
					},
					{ id: '5' }
				)
			)
		);
		const saved = shop.updateItem.mock.calls[0][2] as { options: { id: string }[] };
		expect(saved.options.slice(0, 3)).toEqual([
			{ id: 'paperbk1', kind: 'variant', name: 'paperback', extraRolls: '0' },
			{ id: 'hardcvr1', kind: 'variant', name: 'hardcover', extraRolls: '12.5' },
			{
				id: expect.stringMatching(/^[A-Za-z0-9_-]{8}$/),
				kind: 'variant',
				name: 'signed',
				extraRolls: '30'
			}
		]);
		expect(saved.options[2].id).not.toMatch(/^(paperbk1|hardcvr1|dock0001)$/);
		expect(saved.options[3]).toEqual({
			id: 'dock0001',
			kind: 'addon',
			name: 'charging dock',
			extraRolls: '5'
		});
	});

	it('sends back option rows that need fixing, and saves nothing', async () => {
		const result = failure(
			await itemActions.default(
				post(
					'/',
					{ ...itemForm, variant_0_id: 'paperbk1', variant_0_name: '', variant_0_extra: '3' },
					{ id: '5' }
				)
			)
		);
		expect(result.status).toBe(400);
		expect(result.data.errors).toEqual({ variant_0_name: 'name it, or remove the row' });
		expect(result.data.values).toMatchObject({ variant_0_id: 'paperbk1', variant_0_extra: '3' });
		expect(shop.updateItem).not.toHaveBeenCalled();
	});

	it('is a 404 for an item that doesnt exist, before anything uploads', async () => {
		shop.loadItemForStaff.mockResolvedValue(null);
		const err = await thrown(() =>
			itemActions.default(post('/', { ...itemForm, picture: picture() }, { id: '6' }))
		);
		expect(isHttpError(err, 404)).toBe(true);
		expect(uploadScreenshot).not.toHaveBeenCalled();
		expect(shop.updateItem).not.toHaveBeenCalled();
	});
});
