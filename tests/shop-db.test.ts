import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * the shop against a real postgres, because row locks and the ledger only prove anything there.
 * skipped unless SHOP_TEST_DATABASE_URL points at an empty schema with the prisma schema pushed
 * and prisma/audit-immutability.sql applied, like postgresql://...?schema=shoptest
 */
const url = process.env.SHOP_TEST_DATABASE_URL;

vi.mock('$app/env/private', () => ({
	DATABASE_URL: process.env.SHOP_TEST_DATABASE_URL,
	INITIAL_STAFF_IDS: ''
}));

import type { Prisma, ShopRegion } from '@prisma/client';
import type { ShippingAddress } from '../src/lib/shop.ts';
import { disconnectPrisma, getPrisma } from '../src/lib/server/prisma.ts';
import {
	cancelOwnOrder,
	createItem,
	fulfillOrder,
	loadShop,
	placeOrder,
	refuseOrder,
	setItemActive,
	ShopProblem,
	updateItem
} from '../src/lib/server/shop.ts';

const everywhere = (price: number | null): Record<ShopRegion, number | null> => ({
	us: price,
	eu: price,
	uk: price,
	in: price,
	ca: price,
	au: price,
	row: price
});

const berlin: ShippingAddress = {
	line1: '1 Teststrasse',
	line2: null,
	city: 'Berlin',
	stateProvince: null,
	zipCode: '10115',
	country: 'Germany'
};

let maker = 0;
let other = 0;
let tooYoung = 0;
let shopkeeper = 0;
let watch = 0;
let usOnly = 0;
let grant = 0;
let parts = 0;
let project = 0;

const staff = () => ({ userId: shopkeeper, slackId: 'UTESTSHOPKEEPER' });

/** rolls the way an admin adjustment gives them, so the ledger and the balance agree */
async function give(userId: number, amount: number): Promise<void> {
	await getPrisma().$transaction(async (tx) => {
		const [row] = await tx.$queryRaw<{ balance: Prisma.Decimal }[]>`
			INSERT INTO roll_balances (user_id, balance, updated_at) VALUES (${userId}, ${amount}, now())
			ON CONFLICT (user_id) DO UPDATE
				SET balance = roll_balances.balance + EXCLUDED.balance, updated_at = now()
			RETURNING balance`;
		const ledger = await tx.rollsLedger.create({
			data: {
				userId,
				type: 'admin_adjustment',
				amount,
				balanceAfter: row.balance,
				reason: 'test rolls',
				actorType: 'system',
				actorId: 'test'
			}
		});
		await tx.rollBalance.update({ where: { userId }, data: { lastTransactionId: ledger.id } });
	});
}

async function balanceOf(userId: number): Promise<number> {
	const row = await getPrisma().rollBalance.findUnique({ where: { userId } });
	return row ? Number(row.balance) : 0;
}

async function ledgerSum(userId: number): Promise<number> {
	const rows = await getPrisma().rollsLedger.findMany({
		where: { userId },
		select: { amount: true }
	});
	return rows.reduce((sum, row) => sum + Number(row.amount), 0);
}

/** the reason a shop call refused, or "none" when it went through */
async function problem(call: Promise<unknown>): Promise<string> {
	try {
		await call;
		return 'none';
	} catch (err) {
		if (err instanceof ShopProblem) return err.reason;
		throw err;
	}
}

const buyWatch = (userId = maker) =>
	placeOrder({ userId, itemId: watch, quantity: 1, projectId: null, address: berlin });
const buyGrant = (userId = maker, quantity = 1) =>
	placeOrder({ userId, itemId: grant, quantity, projectId: null, address: null });

describe.skipIf(!url)('the shop against a real database', () => {
	beforeAll(async () => {
		const db = getPrisma();
		const stamp = Date.now();
		const person = async (name: string, eligible: boolean, country: string) =>
			(
				await db.user.create({
					data: {
						hcaId: `test-${name}-${stamp}`,
						email: `${name}@test.invalid`,
						firstName: name,
						lastName: 'test',
						yswsEligible: eligible,
						country
					},
					select: { id: true }
				})
			).id;
		maker = await person('maker', true, 'Germany');
		other = await person('other', true, 'USA');
		tooYoung = await person('young', false, 'Germany');
		shopkeeper = await person('shopkeeper', true, 'United Kingdom');

		const item = {
			description: 'test item',
			imageUrl: 'https://example.com/i.png',
			isActive: true,
			options: []
		};
		watch = await createItem(staff(), {
			...item,
			name: 'test watch',
			kind: 'physical',
			prices: { ...everywhere(null), eu: 30, us: 30 }
		});
		usOnly = await createItem(staff(), {
			...item,
			name: 'us only',
			kind: 'physical',
			prices: { ...everywhere(null), us: 5 }
		});
		grant = await createItem(staff(), {
			...item,
			name: 'test grant',
			kind: 'grant',
			prices: everywhere(11)
		});
		parts = await createItem(staff(), {
			...item,
			name: 'parts money',
			kind: 'parts',
			prices: everywhere(1)
		});

		project = (
			await db.project.create({
				data: { userId: maker, name: 'test keyboard', description: 'test', kind: 'hardware' },
				select: { id: true }
			})
		).id;
		await db.ship.create({
			data: {
				projectId: project,
				demoUrl: 'https://example.com',
				shipType: 'design',
				status: 'approved',
				bomTotal: 70,
				reviewedAt: new Date()
			}
		});
	});

	afterAll(async () => {
		await disconnectPrisma();
	});

	it('takes the rolls, writes the ledger and saves the order in one go', async () => {
		await give(maker, 50);
		const { orderId, totalRolls } = await buyWatch();
		expect(totalRolls).toBe(30);
		expect(await balanceOf(maker)).toBe(20);
		expect(await ledgerSum(maker)).toBe(20);
		const order = await getPrisma().shopOrder.findUniqueOrThrow({ where: { id: orderId } });
		expect(order).toMatchObject({ status: 'pending', region: 'eu', quantity: 1 });
		expect(order.shippingAddress).toMatchObject({ city: 'Berlin', country: 'Germany' });
		const ledger = await getPrisma().rollsLedger.findFirstOrThrow({
			where: { referenceType: 'shop_order', referenceId: String(orderId) }
		});
		expect(ledger).toMatchObject({ type: 'shop_order', actorType: 'user' });
		expect(Number(ledger.amount)).toBe(-30);
		expect(Number(ledger.balanceAfter)).toBe(20);
		const event = await getPrisma().auditEvent.findFirst({
			where: { action: 'shop.order', targetId: String(orderId) }
		});
		expect(event).not.toBeNull();
	});

	it('refuses what they cant buy, without touching their rolls', async () => {
		expect(await problem(buyWatch())).toBe('not_enough');
		expect(
			await problem(
				placeOrder({ userId: maker, itemId: usOnly, quantity: 1, projectId: null, address: berlin })
			)
		).toBe('not_sold_here');
		expect(
			await problem(
				placeOrder({ userId: maker, itemId: watch, quantity: 2, projectId: null, address: berlin })
			)
		).toBe('bad_quantity');
		expect(
			await problem(
				placeOrder({ userId: maker, itemId: watch, quantity: 1, projectId: null, address: null })
			)
		).toBe('no_address');
		expect(await problem(buyGrant(tooYoung))).toBe('not_eligible');
		expect(await problem(buyGrant(maker, 101))).toBe('bad_quantity');
		expect(await balanceOf(maker)).toBe(20);
		expect(await ledgerSum(maker)).toBe(20);
	});

	it('gives the rolls back when they cancel their own waiting order', async () => {
		const mine = await getPrisma().shopOrder.findFirstOrThrow({
			where: { userId: maker, status: 'pending' }
		});
		await cancelOwnOrder(maker, mine.id);
		expect(await balanceOf(maker)).toBe(50);
		expect(await ledgerSum(maker)).toBe(50);
		expect(await problem(cancelOwnOrder(maker, mine.id))).toBe('not_pending');
		expect(await problem(cancelOwnOrder(other, mine.id))).toBe('gone');
	});

	it('never lets orders at the same moment spend the same rolls twice', async () => {
		// 100 rolls and six 30 roll orders at once: exactly three fit
		await give(maker, 50);
		const results = await Promise.allSettled(Array.from({ length: 6 }, () => buyWatch()));
		const placed = results.filter((r) => r.status === 'fulfilled');
		const refused = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
		expect(placed).toHaveLength(3);
		expect(refused.map((r) => (r.reason as ShopProblem).reason)).toEqual([
			'not_enough',
			'not_enough',
			'not_enough'
		]);
		expect(await balanceOf(maker)).toBe(10);
		expect(await ledgerSum(maker)).toBe(10);
	});

	it('lets the shopkeeper send or refuse an order once, and never their own', async () => {
		await give(maker, 30);
		const sent = await buyGrant();
		const change = await fulfillOrder(staff(), sent.orderId, {
			trackingUrl: null,
			note: 'sent on hcb'
		});
		expect(change).toMatchObject({ status: 'fulfilled', itemName: 'test grant', refund: null });
		expect(
			await problem(refuseOrder(staff(), sent.orderId, { status: 'rejected', reason: 'late' }))
		).toBe('not_pending');

		const refused = await buyGrant();
		const before = await balanceOf(maker);
		const back = await refuseOrder(staff(), refused.orderId, {
			status: 'cancelled',
			reason: 'out of stock'
		});
		expect(back).toMatchObject({ status: 'cancelled', refund: 11, reason: 'out of stock' });
		expect(await balanceOf(maker)).toBe(before + 11);
		expect(await ledgerSum(maker)).toBe(await balanceOf(maker));

		await give(shopkeeper, 20);
		const own = await buyGrant(shopkeeper);
		expect(
			await problem(fulfillOrder(staff(), own.orderId, { trackingUrl: null, note: 'mine' }))
		).toBe('own');
	});

	it('caps parts money at what is left of the approved bom', async () => {
		await give(maker, 200);
		const partsOrder = (quantity: number, projectId: number | null, userId = maker) =>
			placeOrder({ userId, itemId: parts, quantity, projectId, address: null });
		expect(await problem(partsOrder(50, null))).toBe('no_project');
		const first = await partsOrder(50, project);
		expect(first.totalRolls).toBe(50);
		expect(await problem(partsOrder(21, project))).toBe('over_bom');
		expect(await problem(partsOrder(20, project))).toBe('none');
		await cancelOwnOrder(maker, first.orderId);
		const shop = await loadShop(maker);
		expect(shop.partsProjects).toEqual([
			{ id: project, name: 'test keyboard', bomTotal: 70, given: 20, left: 50 }
		]);
		expect(await problem(partsOrder(1, project, other))).toBe('no_project');
	});

	it('keeps old orders at the price they paid when an item changes', async () => {
		const db = getPrisma();
		const old = await db.shopOrder.findFirstOrThrow({
			where: { userId: maker, shopItemId: grant, status: 'fulfilled' }
		});
		const last = await db.shopSnapshot.findFirstOrThrow({ orderBy: { version: 'desc' } });
		await updateItem(staff(), grant, {
			name: 'test grant',
			description: 'test item',
			kind: 'grant',
			isActive: true,
			prices: everywhere(15),
			options: [],
			imageUrl: null
		});
		const after = await db.shopOrder.findUniqueOrThrow({ where: { id: old.id } });
		expect(Number(after.totalRolls)).toBe(11);
		const newest = await db.shopSnapshot.findFirstOrThrow({ orderBy: { version: 'desc' } });
		expect(newest.version).toBe(last.version + 1);
		expect(after.shopSnapshotId).not.toBe(newest.id);
		const next = await buyGrant();
		expect(next.totalRolls).toBe(15);
		expect(
			(await db.shopOrder.findUniqueOrThrow({ where: { id: next.orderId } })).shopSnapshotId
		).toBe(newest.id);
	});

	it('stops selling an item that gets turned off', async () => {
		await setItemActive(staff(), watch, false);
		expect(await problem(buyWatch())).toBe('gone');
		expect((await loadShop(maker)).items.map((item) => item.id)).not.toContain(watch);
		await setItemActive(staff(), watch, true);
		expect((await loadShop(maker)).items.map((item) => item.id)).toContain(watch);
	});

	it('charges for the options picked and keeps a copy of them on the order', async () => {
		const db = getPrisma();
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
		const bookmark = {
			id: 'bookmrk1',
			kind: 'addon',
			name: 'bookmark',
			extraRolls: '0.5'
		} as const;
		const fields = {
			name: 'test book',
			description: 'test item',
			kind: 'physical' as const,
			isActive: true,
			prices: everywhere(20)
		};
		const book = await createItem(staff(), {
			...fields,
			imageUrl: 'https://example.com/i.png',
			options: [paperback, hardcover, bookmark]
		});
		const buyBook = (variant: string | null, addons: string[] = []) =>
			placeOrder({
				userId: maker,
				itemId: book,
				quantity: 1,
				projectId: null,
				address: berlin,
				variant,
				addons
			});

		await give(maker, 40);
		const before = await balanceOf(maker);
		expect((await loadShop(maker)).items.find((i) => i.id === book)?.options).toEqual([
			paperback,
			hardcover,
			bookmark
		]);
		expect(await problem(buyBook(null))).toBe('option_gone');
		expect(await problem(buyBook('gone0001'))).toBe('option_gone');
		expect(await problem(buyBook('paperbk1', ['bookmrk1', 'bookmrk1']))).toBe('option_gone');
		expect(await balanceOf(maker)).toBe(before);

		const { orderId, totalRolls } = await buyBook('hardcvr1', ['bookmrk1']);
		expect(totalRolls).toBe(32.5);
		expect(await balanceOf(maker)).toBe(before - 32.5);
		expect(await ledgerSum(maker)).toBe(await balanceOf(maker));
		const ledger = await db.rollsLedger.findFirstOrThrow({
			where: { referenceType: 'shop_order', referenceId: String(orderId) }
		});
		expect(Number(ledger.amount)).toBe(-32.5);
		expect(ledger.reason).toBe(`order #${orderId}: test book (hardcover) + bookmark`);
		const saved = [
			{ kind: 'variant', name: 'hardcover', extraRolls: '12' },
			{ kind: 'addon', name: 'bookmark', extraRolls: '0.5' }
		];
		expect((await db.shopOrder.findUniqueOrThrow({ where: { id: orderId } })).options).toEqual(
			saved
		);

		// taking the hardcover out changes the shop, not the order. an old page offering it gets told
		await updateItem(staff(), book, { ...fields, options: [paperback, bookmark], imageUrl: null });
		expect((await db.shopOrder.findUniqueOrThrow({ where: { id: orderId } })).options).toEqual(
			saved
		);
		expect(await problem(buyBook('hardcvr1'))).toBe('option_gone');
		const snapshot = await db.shopSnapshot.findFirstOrThrow({ orderBy: { version: 'desc' } });
		expect(snapshot.diff).toMatchObject({
			change: 'update',
			item: book,
			before: { options: [paperback, hardcover, bookmark] },
			after: { options: [paperback, bookmark] }
		});

		// orders without options keep null there
		const plain = await db.shopOrder.findFirstOrThrow({
			where: { userId: maker, shopItemId: grant }
		});
		expect(plain.options).toBeNull();

		await cancelOwnOrder(maker, orderId);
		expect(await balanceOf(maker)).toBe(before);
	});

	it('ends with every balance matching its ledger', async () => {
		for (const userId of [maker, other, tooYoung, shopkeeper]) {
			expect(await balanceOf(userId)).toBe(await ledgerSum(userId));
		}
	});
});
