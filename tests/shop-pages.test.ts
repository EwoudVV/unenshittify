import { isActionFailure, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));
vi.mock('../src/lib/server/auth/config.ts', () => ({
	getHcaConfig: () => null,
	hasDatabase: () => true
}));

// what talks to the database is a stand-in here. ShopProblem and the order form stay real, so
// the pages are tested with the same parsing and the same problems as the real shop
const db = vi.hoisted(() => ({
	loadShop: vi.fn(),
	placeOrder: vi.fn(),
	loadMyOrders: vi.fn(),
	cancelOwnOrder: vi.fn()
}));
vi.mock('../src/lib/server/shop.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('../src/lib/server/shop.ts')>()),
	...db
}));

import { ShopProblem } from '../src/lib/server/shop.ts';
import { SHOP_PROBLEMS } from '../src/lib/shop.ts';
import { actions as shopActions, load as shopLoad } from '../src/routes/(app)/shop/+page.server.ts';
import {
	actions as ordersActions,
	load as ordersLoad
} from '../src/routes/(app)/shop/orders/+page.server.ts';

const MAKER = {
	id: 7,
	firstName: 'maya',
	lastName: 'k',
	email: 'maya@example.com',
	slackId: 'UMAYA00001',
	verificationStatus: 'verified',
	yswsEligible: true
};

function page(path: string, user: unknown = MAKER) {
	return { locals: { user }, url: new URL(`https://site.example${path}`) } as never;
}

function post(path: string, fields: Record<string, string>, user: unknown = MAKER) {
	return postPairs(path, Object.entries(fields), user);
}

/** like post, but a name can come more than once, like addon=<id> for every ticked add-on */
function postPairs(path: string, pairs: [string, string][], user: unknown = MAKER) {
	const form = new FormData();
	for (const [key, value] of pairs) form.append(key, value);
	const request = new Request(`https://site.example${path}`, { method: 'POST', body: form });
	return { locals: { user }, request, url: new URL(request.url) } as never;
}

/** runs a handler and returns what it threw (sveltekit redirects are throws) */
async function thrown(fn: () => unknown): Promise<unknown> {
	try {
		await fn();
	} catch (err) {
		return err;
	}
	throw new Error('expected the handler to throw');
}

const berlin = {
	addressLine1: '1 Teststrasse',
	addressLine2: '',
	city: 'Berlin',
	stateProvince: '',
	zipCode: '10115',
	country: 'Germany'
};

beforeEach(() => {
	for (const fn of Object.values(db)) fn.mockReset();
});

describe('the shop page', () => {
	it('asks people to log in, and doesnt load the shop for them', async () => {
		expect(await shopLoad(page('/shop', null))).toEqual({ shop: null, loginOpen: false });
		expect(db.loadShop).not.toHaveBeenCalled();
	});

	it('loads the shop for whoever is logged in', async () => {
		const shop = { eligible: true, region: 'eu', rolls: 40, address: null, items: [] };
		db.loadShop.mockResolvedValue(shop);
		expect(await shopLoad(page('/shop'))).toEqual({ shop, loginOpen: true });
		expect(db.loadShop).toHaveBeenCalledWith(MAKER.id);
	});
});

describe('ordering', () => {
	it('places the order and goes to their orders', async () => {
		db.placeOrder.mockResolvedValue({ orderId: 12, totalRolls: 18 });
		const err = await thrown(() =>
			shopActions.order(post('/shop?/order', { itemId: '3', quantity: '1', ...berlin }))
		);
		expect(isRedirect(err) && err.status).toBe(303);
		expect(isRedirect(err) && err.location).toBe('/shop/orders?placed=12');
		expect(db.placeOrder).toHaveBeenCalledWith({
			userId: MAKER.id,
			itemId: 3,
			quantity: 1,
			projectId: null,
			address: {
				line1: '1 Teststrasse',
				line2: null,
				city: 'Berlin',
				stateProvince: null,
				zipCode: '10115',
				country: 'Germany'
			},
			variant: null,
			addons: []
		});
	});

	it('sends the variant and every add-on they picked', async () => {
		db.placeOrder.mockResolvedValue({ orderId: 14, totalRolls: 37 });
		await thrown(() =>
			shopActions.order(
				postPairs('/shop?/order', [
					['itemId', '6'],
					['quantity', '1'],
					...Object.entries(berlin),
					['variant', 'hardcvr1'],
					['addon', 'dock0001'],
					['addon', 'strap001']
				])
			)
		);
		expect(db.placeOrder).toHaveBeenCalledWith(
			expect.objectContaining({ itemId: 6, variant: 'hardcvr1', addons: ['dock0001', 'strap001'] })
		);
	});

	it('keeps what they picked when an option changed under them', async () => {
		db.placeOrder.mockRejectedValue(new ShopProblem('option_gone'));
		const result = await shopActions.order(
			postPairs('/shop?/order', [
				['itemId', '6'],
				['quantity', '1'],
				['variant', 'hardcvr1'],
				['addon', 'dock0001'],
				['addon', 'strap001']
			])
		);
		expect(isActionFailure(result) && result.status).toBe(400);
		expect(isActionFailure(result) && result.data).toMatchObject({
			itemId: 6,
			problem: 'that option changed, reload the shop and pick again',
			values: { variant: 'hardcvr1' },
			addons: ['dock0001', 'strap001']
		});
	});

	it('sends the project and the dollars for parts money', async () => {
		db.placeOrder.mockResolvedValue({ orderId: 13, totalRolls: 40 });
		await thrown(() =>
			shopActions.order(post('/shop?/order', { itemId: '5', quantity: '40', projectId: '9' }))
		);
		expect(db.placeOrder).toHaveBeenCalledWith(
			expect.objectContaining({ itemId: 5, quantity: 40, projectId: 9, address: null })
		);
	});

	it('refuses a missing item or a quantity that isnt a whole number', async () => {
		const noItem = await shopActions.order(post('/shop?/order', { quantity: '1' }));
		expect(isActionFailure(noItem) && noItem.status).toBe(400);
		expect(isActionFailure(noItem) && noItem.data).toMatchObject({
			itemId: null,
			problem: SHOP_PROBLEMS.gone
		});

		const badAmount = await shopActions.order(
			post('/shop?/order', { itemId: '4', quantity: '2.5' })
		);
		expect(isActionFailure(badAmount) && badAmount.status).toBe(400);
		expect(isActionFailure(badAmount) && badAmount.data).toMatchObject({
			itemId: 4,
			problem: SHOP_PROBLEMS.bad_quantity,
			values: { quantity: '2.5' }
		});
		expect(db.placeOrder).not.toHaveBeenCalled();
	});

	it('says what went wrong next to the item and keeps what they typed', async () => {
		db.placeOrder.mockRejectedValue(new ShopProblem('no_address'));
		const result = await shopActions.order(
			post('/shop?/order', { itemId: '3', quantity: '1', ...berlin, addressLine1: '', city: '' })
		);
		expect(isActionFailure(result) && result.status).toBe(400);
		expect(isActionFailure(result) && result.data).toEqual({
			itemId: 3,
			problem: SHOP_PROBLEMS.no_address,
			addressErrors: { addressLine1: 'add your street address', city: 'add your city' },
			values: { quantity: '1', projectId: '', variant: '', ...berlin, addressLine1: '', city: '' },
			addons: []
		});
	});

	it('turns every shop problem into words', async () => {
		for (const reason of Object.keys(SHOP_PROBLEMS) as (keyof typeof SHOP_PROBLEMS)[]) {
			db.placeOrder.mockRejectedValueOnce(new ShopProblem(reason));
			const result = await shopActions.order(post('/shop?/order', { itemId: '2', quantity: '3' }));
			expect(isActionFailure(result) && result.data.problem).toBe(SHOP_PROBLEMS[reason]);
		}
	});

	it('lets other errors through instead of hiding them', async () => {
		const boom = new Error('database is down');
		db.placeOrder.mockRejectedValue(boom);
		expect(
			await thrown(() => shopActions.order(post('/shop?/order', { itemId: '2', quantity: '1' })))
		).toBe(boom);
	});

	it('sends people who arent logged in to log in', async () => {
		const err = await thrown(() =>
			shopActions.order(post('/shop?/order', { itemId: '2', quantity: '1' }, null))
		);
		expect(isRedirect(err) && err.location).toBe('/account');
		expect(db.placeOrder).not.toHaveBeenCalled();
	});
});

describe('your orders', () => {
	const order = {
		id: 12,
		status: 'fulfilled',
		quantity: 1,
		totalRolls: 18,
		requestedAt: new Date('2026-12-08T10:00:00Z'),
		updatedAt: new Date('2026-12-09T10:00:00Z'),
		shippingAddress: {
			line1: '1 Teststrasse',
			line2: null,
			city: 'Berlin',
			stateProvince: null,
			zipCode: '10115',
			country: 'Germany'
		},
		trackingUrl: 'https://tracking.example/abc',
		fulfillmentNotes: 'sent with dhl',
		decisionReason: null,
		options: [],
		shopItem: { name: 'sticker pack', imageUrl: 'https://cdn.example/s.png', kind: 'physical' },
		project: null
	};

	it('asks people to log in', async () => {
		expect(await ordersLoad(page('/shop/orders', null))).toEqual({
			orders: null,
			loginOpen: false
		});
		expect(db.loadMyOrders).not.toHaveBeenCalled();
	});

	it('lists their orders with only the city and country of the address', async () => {
		db.loadMyOrders.mockResolvedValue([order]);
		const data = (await ordersLoad(page('/shop/orders?placed=12'))) as {
			orders: unknown[];
			placed: boolean;
		};
		expect(db.loadMyOrders).toHaveBeenCalledWith(MAKER.id);
		expect(data.placed).toBe(true);
		expect(data.orders).toEqual([
			{
				id: 12,
				status: 'fulfilled',
				what: 'sticker pack',
				quantity: 1,
				totalRolls: 18,
				requestedAt: '2026-12-08T10:00:00.000Z',
				item: order.shopItem,
				project: null,
				shipsTo: { city: 'Berlin', country: 'Germany' },
				trackingUrl: 'https://tracking.example/abc',
				note: 'sent with dhl',
				reason: null
			}
		]);
		expect(JSON.stringify(data)).not.toContain('Teststrasse');
	});

	it('names each order with the options they picked and how many', async () => {
		db.loadMyOrders.mockResolvedValue([
			{
				...order,
				options: [
					{ kind: 'variant', name: 'combo', extraRolls: '120' },
					{ kind: 'addon', name: 'spare nozzle', extraRolls: '8' }
				],
				shopItem: { ...order.shopItem, name: 'a1 mini' }
			},
			{
				...order,
				id: 13,
				quantity: 3,
				shopItem: { ...order.shopItem, name: 'domain grant', kind: 'grant' }
			},
			{
				...order,
				id: 14,
				quantity: 40,
				shopItem: { ...order.shopItem, name: 'parts money', kind: 'parts' }
			}
		]);
		const data = (await ordersLoad(page('/shop/orders'))) as { orders: { what: string }[] };
		expect(data.orders.map((o) => o.what)).toEqual([
			'a1 mini (combo) + spare nozzle',
			'domain grant x3',
			'parts money ($40)'
		]);
	});

	it('only links tracking that is a web address', async () => {
		db.loadMyOrders.mockResolvedValue([{ ...order, trackingUrl: 'javascript:alert(1)' }]);
		const data = (await ordersLoad(page('/shop/orders'))) as {
			orders: { trackingUrl: string | null }[];
			placed: boolean;
		};
		expect(data.orders[0].trackingUrl).toBeNull();
		expect(data.placed).toBe(false);
	});

	it('cancels a waiting order', async () => {
		db.cancelOwnOrder.mockResolvedValue(undefined);
		expect(await ordersActions.cancel(post('/shop/orders?/cancel', { orderId: '12' }))).toEqual({
			orderId: 12,
			cancelled: true
		});
		expect(db.cancelOwnOrder).toHaveBeenCalledWith(MAKER.id, 12);
	});

	it('says why an order couldnt be cancelled', async () => {
		db.cancelOwnOrder.mockRejectedValue(new ShopProblem('not_pending'));
		const result = await ordersActions.cancel(post('/shop/orders?/cancel', { orderId: '12' }));
		expect(isActionFailure(result) && result.status).toBe(400);
		expect(isActionFailure(result) && result.data).toEqual({
			orderId: 12,
			problem: SHOP_PROBLEMS.not_pending
		});

		const noId = await ordersActions.cancel(post('/shop/orders?/cancel', { orderId: 'x' }));
		expect(isActionFailure(noId) && noId.data).toEqual({
			orderId: null,
			problem: SHOP_PROBLEMS.gone
		});
		expect(db.cancelOwnOrder).toHaveBeenCalledTimes(1);
	});

	it('lets other errors through, and sends logged out people to log in', async () => {
		const boom = new Error('database is down');
		db.cancelOwnOrder.mockRejectedValue(boom);
		expect(
			await thrown(() => ordersActions.cancel(post('/shop/orders?/cancel', { orderId: '12' })))
		).toBe(boom);

		const err = await thrown(() =>
			ordersActions.cancel(post('/shop/orders?/cancel', { orderId: '12' }, null))
		);
		expect(isRedirect(err) && err.location).toBe('/account');
	});
});
