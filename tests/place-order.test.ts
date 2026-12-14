import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));

/**
 * placeOrder with options, against a stand-in for its transaction: only the calls it makes,
 * keeping what it writes. shop-db.test.ts runs the same against a real postgres
 */
const fake = vi.hoisted(() => ({
	balance: null as unknown,
	item: null as unknown,
	orders: [] as Record<string, unknown>[],
	ledger: [] as Record<string, unknown>[]
}));
vi.mock('../src/lib/server/prisma.ts', () => {
	const tx = {
		// the lock on their balance, and the balance after the rolls move
		$queryRaw: async () => [{ balance: fake.balance }],
		user: { findUnique: async () => ({ yswsEligible: true, shopUnlocked: true, country: 'Germany' }) },
		shopItem: { findUnique: async () => fake.item },
		shopSnapshot: { findFirst: async () => ({ id: 3 }) },
		shopOrder: {
			create: async ({ data }: { data: Record<string, unknown> }) => {
				fake.orders.push(data);
				return { id: 41 };
			}
		},
		rollsLedger: {
			create: async ({ data }: { data: Record<string, unknown> }) => {
				fake.ledger.push(data);
				return { id: 90 };
			}
		},
		rollBalance: { update: async () => ({}) },
		auditEvent: { create: async () => ({}) }
	};
	return { getPrisma: () => ({ $transaction: (run: (t: typeof tx) => unknown) => run(tx) }) };
});

import { placeOrder, type ShopProblem } from '../src/lib/server/shop.ts';

const paperback = { id: 'paperbk1', kind: 'variant', name: 'paperback', extraRolls: '0' };
const hardcover = { id: 'hardcvr1', kind: 'variant', name: 'hardcover', extraRolls: '12' };
const bookmark = { id: 'bookmrk1', kind: 'addon', name: 'bookmark', extraRolls: '0.5' };

const book = {
	id: 6,
	name: 'enshittification',
	kind: 'physical',
	isActive: true,
	options: [paperback, hardcover, bookmark],
	prices: [{ region: 'eu', priceRolls: new Prisma.Decimal(20) }]
};

const order = (variant: string | null, addons: string[] = []) =>
	placeOrder({
		userId: 7,
		itemId: 6,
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
		variant,
		addons
	});

/** the reason it refused, or "none" when it went through */
async function problem(call: Promise<unknown>): Promise<string> {
	try {
		await call;
		return 'none';
	} catch (err) {
		return (err as ShopProblem).reason ?? String(err);
	}
}

beforeEach(() => {
	fake.balance = new Prisma.Decimal(100);
	fake.item = book;
	fake.orders.length = 0;
	fake.ledger.length = 0;
});

describe('placing an order with options', () => {
	it('charges the price plus the extras and keeps a copy of what they picked', async () => {
		expect(await order('hardcvr1', ['bookmrk1'])).toEqual({ orderId: 41, totalRolls: 32.5 });
		expect(String(fake.orders[0].totalRolls)).toBe('32.5');
		expect(fake.orders[0].options).toEqual([
			{ kind: 'variant', name: 'hardcover', extraRolls: '12' },
			{ kind: 'addon', name: 'bookmark', extraRolls: '0.5' }
		]);
		// the whole total leaves their rolls, and the ledger says what it was for
		expect(String(fake.ledger[0].amount)).toBe('-32.5');
		expect(fake.ledger[0].reason).toBe('order #41: enshittification (hardcover) + bookmark');
	});

	it('saves no options when the item has none', async () => {
		fake.item = { ...book, options: [] };
		expect(await order(null)).toEqual({ orderId: 41, totalRolls: 20 });
		expect(fake.orders[0]).not.toHaveProperty('options');
		expect(fake.ledger[0].reason).toBe('order #41: enshittification');
	});

	it('refuses picks that dont match the item anymore, before any rolls move', async () => {
		const picks: [string | null, string[]][] = [
			[null, []],
			['gone0001', []],
			['bookmrk1', []],
			['paperbk1', ['bookmrk1', 'bookmrk1']],
			['paperbk1', ['hardcvr1']],
			['paperbk1', ['gone0001']]
		];
		for (const [variant, addons] of picks) {
			expect(await problem(order(variant, addons)), `${variant} ${addons}`).toBe('option_gone');
		}
		fake.item = { ...book, options: [bookmark] };
		expect(await problem(order('paperbk1'))).toBe('option_gone');
		expect(fake.orders).toEqual([]);
		expect(fake.ledger).toEqual([]);
	});

	it('checks their rolls against the total with the extras', async () => {
		fake.balance = new Prisma.Decimal(32);
		expect(await problem(order('hardcvr1', ['bookmrk1']))).toBe('not_enough');
		expect(await problem(order('hardcvr1'))).toBe('none');
	});
});
