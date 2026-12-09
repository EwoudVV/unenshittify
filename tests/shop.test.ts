import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));
vi.mock('../src/lib/server/tickets/runtime.ts', () => ({ getSlackWebClient: () => ({}) }));

import {
	chosenOptions,
	formatRolls,
	isExtraRolls,
	isPrice,
	itemKind,
	itemOptions,
	MAX_GRANT_QUANTITY,
	OPTION_ID,
	orderLabel,
	orderStatusBadge,
	orderTotal,
	partsLeft,
	pickOptions,
	quantityOk,
	regionForCountry,
	SHOP_REGIONS,
	unitPrice
} from '../src/lib/shop.ts';
import { orderMessage } from '../src/lib/server/notify.ts';
import {
	parseFulfillForm,
	parseItemForm,
	parseOrderForm,
	parseRefuseForm
} from '../src/lib/server/shop.ts';

function formOf(fields: Record<string, string>): FormData {
	const form = new FormData();
	for (const [key, value] of Object.entries(fields)) form.set(key, value);
	return form;
}

describe('regions', () => {
	it('lists every region of the enum once', () => {
		expect(SHOP_REGIONS).toEqual(['us', 'eu', 'uk', 'in', 'ca', 'au', 'row']);
	});

	it('finds the region however people write their country', () => {
		const cases: [string, string][] = [
			['United States', 'us'],
			['USA', 'us'],
			['U.S.A.', 'us'],
			['the united states of america', 'us'],
			['Germany', 'eu'],
			['Deutschland', 'eu'],
			['FR', 'eu'],
			['Österreich', 'eu'],
			['Czech Republic', 'eu'],
			['The Netherlands', 'eu'],
			['España', 'eu'],
			['United Kingdom', 'uk'],
			['England', 'uk'],
			['India', 'in'],
			['Canada', 'ca'],
			['australia', 'au'],
			['Brazil', 'row'],
			['Switzerland', 'row'],
			['  ', 'row']
		];
		for (const [country, region] of cases) expect(regionForCountry(country), country).toBe(region);
		expect(regionForCountry(null)).toBe('row');
		expect(regionForCountry(undefined)).toBe('row');
	});
});

describe('items and amounts', () => {
	it('treats a missing or unknown kind as physical', () => {
		expect(itemKind('grant')).toBe('grant');
		expect(itemKind('parts')).toBe('parts');
		expect(itemKind(null)).toBe('physical');
		expect(itemKind('sticker')).toBe('physical');
	});

	it('sells physical things one at a time and grants up to the cap', () => {
		expect(quantityOk('physical', 1)).toBe(true);
		expect(quantityOk('physical', 2)).toBe(false);
		expect(quantityOk('grant', 3)).toBe(true);
		expect(quantityOk('grant', MAX_GRANT_QUANTITY)).toBe(true);
		expect(quantityOk('grant', MAX_GRANT_QUANTITY + 1)).toBe(false);
		expect(quantityOk('parts', 70)).toBe(true);
		expect(quantityOk('grant', 0)).toBe(false);
		expect(quantityOk('grant', 1.5)).toBe(false);
	});

	it('caps parts money at the approved bom minus what was already given', () => {
		expect(partsLeft(70, 0)).toBe(70);
		expect(partsLeft(70.5, 0)).toBe(70);
		expect(partsLeft(70, 50)).toBe(20);
		expect(partsLeft(70, 90)).toBe(0);
		expect(partsLeft(null, 0)).toBe(0);
		expect(partsLeft(0, 0)).toBe(0);
	});

	it('writes rolls the way the pages show them', () => {
		expect(formatRolls(1)).toBe('1 roll');
		expect(formatRolls(12)).toBe('12 rolls');
		expect(formatRolls(12.5)).toBe('12.5 rolls');
		expect(formatRolls(42.456)).toBe('42.46 rolls');
		expect(formatRolls(0)).toBe('0 rolls');
	});

	it('gives each order status a badge color', () => {
		expect(orderStatusBadge('pending')).toBe('accent');
		expect(orderStatusBadge('fulfilled')).toBe('success');
		expect(orderStatusBadge('rejected')).toBe('danger');
		expect(orderStatusBadge('cancelled')).toBe('neutral');
	});
});

describe('the order form', () => {
	it('reads the item, amount, project and address', () => {
		const order = parseOrderForm(
			formOf({
				itemId: '4',
				quantity: '3',
				projectId: '9',
				addressLine1: ' 1 Main St ',
				city: 'Berlin',
				country: 'Germany'
			})
		);
		expect(order).toMatchObject({ itemId: 4, quantity: 3, projectId: 9 });
		expect(order.address).toEqual({
			line1: '1 Main St',
			line2: null,
			city: 'Berlin',
			stateProvince: null,
			zipCode: null,
			country: 'Germany'
		});
		expect(order.addressErrors).toEqual({});
	});

	it('defaults to one, and says which address fields are missing', () => {
		const order = parseOrderForm(formOf({ itemId: '4', city: 'Berlin' }));
		expect(order.quantity).toBe(1);
		expect(order.projectId).toBeNull();
		expect(order.address).toBeNull();
		expect(Object.keys(order.addressErrors).sort()).toEqual(['addressLine1', 'country']);
	});

	it('refuses amounts that arent whole numbers', () => {
		expect(parseOrderForm(formOf({ itemId: '4', quantity: '2.5' })).quantity).toBeNull();
		expect(parseOrderForm(formOf({ itemId: '4', quantity: '-1' })).quantity).toBeNull();
		expect(parseOrderForm(formOf({ itemId: 'x' })).itemId).toBeNull();
	});

	it('reads the variant and every add-on they ticked', () => {
		const form = formOf({ itemId: '4', variant: ' hardcvr1 ' });
		for (const id of ['dock0001', 'strap001', '  ']) form.append('addon', id);
		expect(parseOrderForm(form)).toMatchObject({
			variant: 'hardcvr1',
			addons: ['dock0001', 'strap001']
		});
		expect(parseOrderForm(formOf({ itemId: '4', variant: '' }))).toMatchObject({
			variant: null,
			addons: []
		});
	});
});

describe('the items editor form', () => {
	const good = {
		name: 'PineTime',
		description: 'an open smartwatch',
		kind: 'physical',
		isActive: 'on',
		price_us: '50',
		price_eu: '52.50'
	};

	it('reads an item with prices per region, blank meaning not sold there', () => {
		const result = parseItemForm(formOf(good));
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data).toMatchObject({ name: 'PineTime', kind: 'physical', isActive: true });
		expect(result.data.prices).toEqual({
			us: 50,
			eu: 52.5,
			uk: null,
			in: null,
			ca: null,
			au: null,
			row: null
		});
	});

	it('says what is missing or wrong', () => {
		const result = parseItemForm(
			formOf({ name: '', description: '', kind: 'sticker', price_us: '12,50', price_eu: '0' })
		);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(Object.keys(result.errors).sort()).toEqual([
			'description',
			'kind',
			'name',
			'price_eu',
			'price_us'
		]);
		expect(result.values.price_us).toBe('12,50');
	});

	it('needs a price somewhere', () => {
		const result = parseItemForm(formOf({ ...good, price_us: '', price_eu: '' }));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.errors.prices).toBeTruthy();
	});

	it('leaves an item off unless the box is ticked', () => {
		const result = parseItemForm(formOf({ ...good, isActive: '' }));
		expect(result.ok && result.data.isActive).toBe(false);
	});

	it('takes the same prices the fill button offers to copy', () => {
		for (const price of ['11', '12.5', '12.50', '450']) expect(isPrice(price), price).toBe(true);
		for (const price of ['12,50', '0', '0.00', '', '-3', '1.234', 'free'])
			expect(isPrice(price), price).toBe(false);
	});
});

describe('the options in the items editor', () => {
	const book = {
		name: 'enshittification',
		description: 'the book',
		kind: 'physical',
		isActive: 'on',
		price_us: '20'
	};
	const row = (kind: 'variant' | 'addon', index: number, name: string, extra: string, id = '') => ({
		[`${kind}_${index}_id`]: id,
		[`${kind}_${index}_name`]: name,
		[`${kind}_${index}_extra`]: extra
	});

	it('reads variants and add-ons, trimmed, with a blank extra meaning 0', () => {
		const result = parseItemForm(
			formOf({
				...book,
				...row('variant', 0, ' paperback ', ''),
				...row('variant', 1, 'hardcover', '12.50'),
				...row('addon', 0, 'bookmark', '0.5')
			})
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.options.map((option) => ({ ...option, id: 'x' }))).toEqual([
			{ id: 'x', kind: 'variant', name: 'paperback', extraRolls: '0' },
			{ id: 'x', kind: 'variant', name: 'hardcover', extraRolls: '12.5' },
			{ id: 'x', kind: 'addon', name: 'bookmark', extraRolls: '0.5' }
		]);
		// new rows get new ids, made here and not by the page
		for (const option of result.data.options) expect(option.id).toMatch(OPTION_ID);
		expect(new Set(result.data.options.map((option) => option.id)).size).toBe(3);
	});

	it('keeps the ids it gave out on an edit, and makes new ones for anything else', () => {
		const result = parseItemForm(
			formOf({
				...book,
				...row('variant', 0, 'paperback', '0', 'paperbk1'),
				...row('variant', 1, 'hardcover', '12', 'paperbk1'),
				...row('addon', 0, 'bookmark', '1', 'not an id')
			})
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const [paperback, hardcover, bookmark] = result.data.options;
		expect(paperback.id).toBe('paperbk1');
		expect(hardcover.id).not.toBe('paperbk1');
		expect(hardcover.id).toMatch(OPTION_ID);
		expect(bookmark.id).toMatch(OPTION_ID);
	});

	it('skips rows left blank, and sends them back when something else needs fixing', () => {
		const result = parseItemForm(
			formOf({ ...book, ...row('variant', 0, '', ''), ...row('addon', 0, 'bookmark', '') })
		);
		expect(result.ok && result.data.options.map((option) => option.name)).toEqual(['bookmark']);

		const failed = parseItemForm(formOf({ ...book, name: '', ...row('variant', 0, '', '') }));
		expect(failed.ok).toBe(false);
		if (!failed.ok) expect(failed.values).toMatchObject(row('variant', 0, '', ''));
	});

	it('says which row needs fixing: a name, a short one, a different one, and extra rolls', () => {
		const result = parseItemForm(
			formOf({
				...book,
				...row('variant', 0, 'Hardcover', '12'),
				...row('variant', 1, ' hardcover ', '-3'),
				...row('variant', 2, '', '4'),
				...row('addon', 0, 'x'.repeat(61), '1.234'),
				...row('addon', 1, 'HARDCOVER', '')
			})
		);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(Object.keys(result.errors).sort()).toEqual([
			'addon_0_extra',
			'addon_0_name',
			'addon_1_name',
			'variant_1_extra',
			'variant_1_name',
			'variant_2_name'
		]);
		expect(result.values).toMatchObject({ variant_1_name: 'hardcover', variant_1_extra: '-3' });
	});

	it('takes up to 10 variants and 10 add-ons', () => {
		const rows = (kind: 'variant' | 'addon', count: number) =>
			Object.assign(
				{},
				...Array.from({ length: count }, (_, i) => row(kind, i, `${kind} ${i}`, '1'))
			);
		const ten = parseItemForm(formOf({ ...book, ...rows('variant', 10), ...rows('addon', 10) }));
		expect(ten.ok && ten.data.options.length).toBe(20);

		const eleven = parseItemForm(formOf({ ...book, ...rows('variant', 11), ...rows('addon', 11) }));
		expect(eleven.ok).toBe(false);
		if (!eleven.ok) expect(Object.keys(eleven.errors).sort()).toEqual(['addons', 'variants']);
	});

	it('keeps options off parts money, but not off grants', () => {
		const parts = { ...book, kind: 'parts', price_us: '1' };
		const result = parseItemForm(formOf({ ...parts, ...row('addon', 0, 'bonus', '1') }));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(Object.keys(result.errors)).toEqual(['options']);
		const plain = parseItemForm(formOf(parts));
		expect(plain.ok && plain.data.options).toEqual([]);

		const grant = parseItemForm(
			formOf({ ...book, kind: 'grant', ...row('variant', 0, '128 gb', '5') })
		);
		expect(grant.ok && grant.data.options.map((option) => option.name)).toEqual(['128 gb']);
	});
});

describe('options on items and orders', () => {
	const paperback = {
		id: 'paperbk1',
		kind: 'variant',
		name: 'paperback',
		extraRolls: '0'
	} as const;
	const hardcover = {
		id: 'hardcvr1',
		kind: 'variant',
		name: 'hardcover',
		extraRolls: '12'
	} as const;
	const dock = { id: 'dock0001', kind: 'addon', name: 'charging dock', extraRolls: '5' } as const;
	const strap = { id: 'strap001', kind: 'addon', name: 'strap', extraRolls: '2.5' } as const;
	const all = [paperback, hardcover, dock, strap];

	it('takes 0 as an extra, but still not as a price', () => {
		for (const extra of ['0', '0.00', '5', '12.5', '12.50', '9999999.99'])
			expect(isExtraRolls(extra), extra).toBe(true);
		for (const extra of ['', '-1', '1.234', '12,5', '.5', 'free', '10000000'])
			expect(isExtraRolls(extra), extra).toBe(false);
		expect(isPrice('0')).toBe(false);
	});

	it('reads the options saved on an item, leaving out anything that isnt one', () => {
		expect(itemOptions(all)).toEqual(all);
		for (const value of [null, undefined, '[]', 5, { id: 'paperbk1' }])
			expect(itemOptions(value)).toEqual([]);
		expect(
			itemOptions([
				paperback,
				null,
				'hardcover',
				{ ...hardcover, kind: 'size' },
				{ ...hardcover, name: '  ' },
				{ ...hardcover, extraRolls: 12 },
				{ ...hardcover, extraRolls: '-1' },
				{ ...hardcover, id: 'short' },
				{ ...hardcover, id: 7 },
				{ ...dock, id: paperback.id },
				dock
			])
		).toEqual([paperback, dock]);
	});

	it('reads the options saved on an order, without ids', () => {
		expect(chosenOptions(null)).toEqual([]);
		expect(chosenOptions([hardcover, { kind: 'addon', name: '', extraRolls: '1' }, 5])).toEqual([
			{ kind: 'variant', name: 'hardcover', extraRolls: '12' }
		]);
	});

	it('adds the extras to the price in whole cents, then times how many', () => {
		expect(unitPrice(20, [])).toBe(20);
		expect(unitPrice(20, [hardcover])).toBe(32);
		expect(orderTotal(20, [paperback], 1)).toBe(20);
		expect(orderTotal(30, [paperback, dock, strap], 1)).toBe(37.5);
		expect(orderTotal(10, [{ extraRolls: '2.5' }], 3)).toBe(37.5);
		expect(orderTotal(0.1, [{ extraRolls: '0.2' }], 1)).toBe(0.3);
		expect(orderTotal(19.99, [{ extraRolls: '0.01' }], 3)).toBe(60);
		expect(orderTotal(12.5, [], 4)).toBe(50);
	});

	it('needs exactly one of the variants when an item has them', () => {
		expect(pickOptions(all, 'hardcvr1', [])).toEqual([hardcover]);
		expect(pickOptions(all, null, [])).toBeNull();
		expect(pickOptions(all, 'gone0001', [])).toBeNull();
		// an add-on isnt a variant
		expect(pickOptions(all, 'dock0001', [])).toBeNull();
	});

	it('refuses a variant for an item without any', () => {
		expect(pickOptions([dock], 'paperbk1', [])).toBeNull();
		expect(pickOptions([dock], null, [])).toEqual([]);
		expect(pickOptions([], null, [])).toEqual([]);
	});

	it('takes add-ons the item has, each once, in the items order', () => {
		expect(pickOptions(all, 'paperbk1', ['strap001', 'dock0001'])).toEqual([
			paperback,
			dock,
			strap
		]);
		expect(pickOptions(all, 'paperbk1', ['dock0001', 'dock0001'])).toBeNull();
		expect(pickOptions(all, 'paperbk1', ['gone0001'])).toBeNull();
		// a variant isnt an add-on
		expect(pickOptions(all, 'paperbk1', ['hardcvr1'])).toBeNull();
	});
});

describe('the shopkeeper forms', () => {
	it('marks sent with a link, a note or both', () => {
		expect(parseFulfillForm(formOf({ trackingUrl: 'https://track.example/1' }))).toEqual({
			ok: true,
			trackingUrl: 'https://track.example/1',
			note: null
		});
		expect(parseFulfillForm(formOf({ note: 'sent the grant on hcb' }))).toMatchObject({
			ok: true,
			note: 'sent the grant on hcb'
		});
		expect(parseFulfillForm(formOf({})).ok).toBe(false);
		const bad = parseFulfillForm(formOf({ trackingUrl: 'javascript:alert(1)' }));
		expect(bad.ok === false && bad.errors.trackingUrl).toBeTruthy();
	});

	it('needs a decision and a reason to refuse', () => {
		expect(parseRefuseForm(formOf({ decision: 'rejected', reason: 'out of stock' }))).toEqual({
			ok: true,
			status: 'rejected',
			reason: 'out of stock'
		});
		const missing = parseRefuseForm(formOf({ decision: 'fulfilled' }));
		expect(missing.ok).toBe(false);
		if (!missing.ok) expect(Object.keys(missing.errors).sort()).toEqual(['decision', 'reason']);
	});
});

describe('wipeys order dms', () => {
	const base = {
		itemName: 'Laptop grant',
		kind: 'grant' as const,
		quantity: 3,
		options: [],
		refund: null,
		reason: null,
		trackingUrl: null,
		note: null,
		ordersUrl: 'https://unenshittify.duck.hackclub.app/shop/orders'
	};

	it('says it got sent, with the tracking link and note', () => {
		const text = orderMessage({
			...base,
			status: 'fulfilled',
			trackingUrl: 'https://track.example/1?a=1&b=2',
			note: 'check your hcb email'
		});
		expect(text).toContain('your order of *Laptop grant* x3 got sent!');
		expect(text).toContain('tracking: https://track.example/1?a=1&amp;b=2');
		expect(text).toContain('> check your hcb email');
		expect(text.endsWith(base.ordersUrl)).toBe(true);
	});

	it('says the rolls are back when it gets refused, with the reason', () => {
		const text = orderMessage({
			...base,
			quantity: 1,
			status: 'rejected',
			refund: 33,
			reason: 'no <b>'
		});
		expect(text).toContain('your order of *Laptop grant* got rejected. your 33 rolls are back.');
		expect(text).toContain('> no &lt;b&gt;');
	});

	it('writes parts money as dollars, not as a count', () => {
		const text = orderMessage({
			...base,
			itemName: 'parts money',
			kind: 'parts',
			quantity: 40,
			status: 'fulfilled',
			note: 'sent on hcb'
		});
		expect(text).toContain('your order of *parts money* ($40) got sent!');
		expect(text).not.toContain('x40');
	});

	it('says which one they picked and what they added', () => {
		const text = orderMessage({
			...base,
			itemName: 'pinetime',
			kind: 'physical',
			quantity: 1,
			options: [
				{ kind: 'variant', name: 'black', extraRolls: '0' },
				{ kind: 'addon', name: 'charging <dock>', extraRolls: '5' }
			],
			status: 'fulfilled',
			trackingUrl: 'https://track.example/1'
		});
		expect(text).toContain('your order of *pinetime* (black) + charging &lt;dock&gt; got sent!');
	});
});

describe('order labels', () => {
	it('counts items, but writes parts money in dollars', () => {
		expect(orderLabel('PineTime', 1, 'physical')).toBe('PineTime');
		expect(orderLabel('Laptop grant', 3, 'grant')).toBe('Laptop grant x3');
		expect(orderLabel('parts money', 40, 'parts')).toBe('parts money ($40)');
	});

	it('puts the variant in brackets and the add-ons after a plus', () => {
		const variant = (name: string) => ({ kind: 'variant' as const, name });
		const addon = (name: string) => ({ kind: 'addon' as const, name });
		expect(orderLabel('enshittification', 1, 'physical', [variant('hardcover')])).toBe(
			'enshittification (hardcover)'
		);
		expect(orderLabel('pinetime', 1, 'physical', [addon('charging dock')])).toBe(
			'pinetime + charging dock'
		);
		expect(orderLabel('a1 mini', 1, 'physical', [variant('combo'), addon('spare nozzle')])).toBe(
			'a1 mini (combo) + spare nozzle'
		);
		expect(orderLabel('pinetime', 1, 'physical', [addon('charging dock'), addon('strap')])).toBe(
			'pinetime + charging dock + strap'
		);
		expect(orderLabel('flash drive grant', 3, 'grant', [variant('128 gb')])).toBe(
			'flash drive grant (128 gb) x3'
		);
		expect(orderLabel('PineTime', 1, 'physical', [])).toBe('PineTime');
	});
});
