import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));
vi.mock('../src/lib/server/tickets/runtime.ts', () => ({ getSlackWebClient: () => ({}) }));

import {
	formatRolls,
	isPrice,
	itemKind,
	MAX_GRANT_QUANTITY,
	orderLabel,
	orderStatusBadge,
	partsLeft,
	quantityOk,
	regionForCountry,
	SHOP_REGIONS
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
});

describe('order labels', () => {
	it('counts items, but writes parts money in dollars', () => {
		expect(orderLabel('PineTime', 1, 'physical')).toBe('PineTime');
		expect(orderLabel('Laptop grant', 3, 'grant')).toBe('Laptop grant x3');
		expect(orderLabel('parts money', 40, 'parts')).toBe('parts money ($40)');
	});
});
