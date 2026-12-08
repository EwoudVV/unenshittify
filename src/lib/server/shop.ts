import { type ActorType, Prisma, type ShipStatus, type ShopRegion } from '@prisma/client';
import {
	ITEM_KINDS,
	type ItemKind,
	itemKind,
	orderLabel,
	partsLeft,
	quantityOk,
	regionForCountry,
	SHOP_REGIONS,
	type ShippingAddress,
	type ShopProblemReason
} from '../shop.ts';
import { logEvent } from './audit.ts';
import { getPrisma } from './prisma.ts';

/**
 * the shop (docs/submissions.md, the shop section). makers spend rolls on items, the
 * shopkeeper (fulfillment role) sends them or refuses them with a reason, and every roll that
 * moves gets a rolls_ledger row next to the payouts
 */

type Tx = Prisma.TransactionClient;
type Db = Tx | ReturnType<typeof getPrisma>;

export interface Staff {
	userId: number;
	slackId: string;
}

/** why something in the shop didnt go through. SHOP_PROBLEMS turns these into words */
export class ShopProblem extends Error {
	constructor(readonly reason: ShopProblemReason) {
		super(reason);
		this.name = 'ShopProblem';
	}
}

const APPROVED: ShipStatus[] = ['approved', 'approved_with_hours_cut'];

/** any number works as the key, it only has to be the same everywhere snapshots get written */
const SNAPSHOT_LOCK = 73_011_208;

type PriceRow = { region: ShopRegion; priceRolls: Prisma.Decimal | null };

function priceFor(prices: PriceRow[], region: ShopRegion): Prisma.Decimal | null {
	return prices.find((p) => p.region === region)?.priceRolls ?? null;
}

/** every region with its price in rolls, or null where it cant be bought */
function pricesByRegion(prices: PriceRow[]): Record<ShopRegion, number | null> {
	return Object.fromEntries(
		SHOP_REGIONS.map((region) => {
			const price = priceFor(prices, region);
			return [region, price === null ? null : Number(price)];
		})
	) as Record<ShopRegion, number | null>;
}

// forms

const text = (form: FormData, name: string, max: number) =>
	String(form.get(name) ?? '')
		.trim()
		.slice(0, max);

/** the address fields, named like the ship form's. errors use the ship form's words too */
export function parseAddress(form: FormData): {
	address: ShippingAddress | null;
	errors: Record<string, string>;
} {
	const line1 = text(form, 'addressLine1', 200);
	const line2 = text(form, 'addressLine2', 200);
	const city = text(form, 'city', 100);
	const stateProvince = text(form, 'stateProvince', 100);
	const zipCode = text(form, 'zipCode', 20);
	const country = text(form, 'country', 100);
	const errors: Record<string, string> = {};
	if (!line1) errors.addressLine1 = 'add your street address';
	if (!city) errors.city = 'add your city';
	if (!country) errors.country = 'add your country';
	if (Object.keys(errors).length > 0) return { address: null, errors };
	return {
		address: {
			line1,
			line2: line2 || null,
			city,
			stateProvince: stateProvince || null,
			zipCode: zipCode || null,
			country
		},
		errors
	};
}

/** a whole number from a form field, or null */
function wholeNumber(value: FormDataEntryValue | null): number | null {
	const raw = String(value ?? '').trim();
	if (!/^\d{1,9}$/.test(raw)) return null;
	return Number(raw);
}

export interface OrderForm {
	itemId: number | null;
	quantity: number | null;
	projectId: number | null;
	address: ShippingAddress | null;
	addressErrors: Record<string, string>;
}

/**
 * the order form: itemId, quantity (how many for grants, how many dollars for parts money,
 * always 1 for physical things), projectId for parts money and the address for physical things
 */
export function parseOrderForm(form: FormData): OrderForm {
	const { address, errors } = parseAddress(form);
	return {
		itemId: wholeNumber(form.get('itemId')),
		quantity: wholeNumber(form.get('quantity') ?? '1'),
		projectId: wholeNumber(form.get('projectId')),
		address,
		addressErrors: errors
	};
}

// a type, not an interface, so it can go straight into the json log details
export type ItemFields = {
	name: string;
	description: string;
	kind: ItemKind;
	isActive: boolean;
	prices: Record<ShopRegion, number | null>;
};

export type ItemFormResult =
	| { ok: true; data: ItemFields }
	| { ok: false; errors: Record<string, string>; values: Record<string, string> };

const PRICE = /^\d{1,7}(\.\d{1,2})?$/;

/**
 * the items editor: name, description, kind, isActive ("on"), and price_<region> for every
 * region. a blank price means it cant be bought there. the picture is handled by the page
 */
export function parseItemForm(form: FormData): ItemFormResult {
	const values: Record<string, string> = {
		name: text(form, 'name', 120),
		description: text(form, 'description', 2000),
		kind: text(form, 'kind', 20),
		isActive: form.get('isActive') === 'on' ? 'on' : ''
	};
	const errors: Record<string, string> = {};
	if (!values.name) errors.name = 'add a name';
	if (!values.description) errors.description = 'add a description';
	if (!(ITEM_KINDS as readonly string[]).includes(values.kind))
		errors.kind = 'pick what kind of item this is';

	const prices = {} as Record<ShopRegion, number | null>;
	for (const region of SHOP_REGIONS) {
		const raw = text(form, `price_${region}`, 20);
		values[`price_${region}`] = raw;
		if (!raw) {
			prices[region] = null;
		} else if (!PRICE.test(raw) || Number(raw) <= 0) {
			errors[`price_${region}`] = 'a price is a number of rolls, like 12 or 12.50';
		} else {
			prices[region] = Number(raw);
		}
	}
	if (SHOP_REGIONS.every((region) => values[`price_${region}`] === ''))
		errors.prices = 'add a price for at least one region';

	if (Object.keys(errors).length > 0) return { ok: false, errors, values };
	return {
		ok: true,
		data: {
			name: values.name,
			description: values.description,
			kind: values.kind as ItemKind,
			isActive: values.isActive === 'on',
			prices
		}
	};
}

export type FulfillFormResult =
	| { ok: true; trackingUrl: string | null; note: string | null }
	| { ok: false; errors: Record<string, string>; values: Record<string, string> };

/** marking an order sent: a tracking link, a note, or both */
export function parseFulfillForm(form: FormData): FulfillFormResult {
	const values = { trackingUrl: text(form, 'trackingUrl', 500), note: text(form, 'note', 1000) };
	const errors: Record<string, string> = {};
	if (values.trackingUrl) {
		let url: URL | null = null;
		try {
			url = new URL(values.trackingUrl);
		} catch {
			url = null;
		}
		if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:'))
			errors.trackingUrl = 'that doesnt look like a link';
	}
	if (!values.trackingUrl && !values.note)
		errors.note = 'add a tracking link or a note, so they know whats up';
	if (Object.keys(errors).length > 0) return { ok: false, errors, values };
	return { ok: true, trackingUrl: values.trackingUrl || null, note: values.note || null };
}

export type RefuseFormResult =
	| { ok: true; status: 'rejected' | 'cancelled'; reason: string }
	| { ok: false; errors: Record<string, string>; values: Record<string, string> };

/** rejecting or cancelling an order: decision ("rejected" or "cancelled") and a reason */
export function parseRefuseForm(form: FormData): RefuseFormResult {
	const values = { decision: text(form, 'decision', 20), reason: text(form, 'reason', 1000) };
	const errors: Record<string, string> = {};
	if (values.decision !== 'rejected' && values.decision !== 'cancelled')
		errors.decision = 'pick reject or cancel';
	if (!values.reason) errors.reason = 'say why, they get it in a dm';
	if (Object.keys(errors).length > 0) return { ok: false, errors, values };
	return { ok: true, status: values.decision as 'rejected' | 'cancelled', reason: values.reason };
}

// rolls

/**
 * adds (or with a negative amount, takes) rolls and writes the ledger row, the same way
 * review.ts pays a ship out. the caller already holds the lock on their balance when it matters
 */
async function moveRolls(
	tx: Tx,
	entry: {
		userId: number;
		amount: Prisma.Decimal;
		type: 'shop_order' | 'shop_refund';
		reason: string;
		orderId: number;
		actorType: ActorType;
		actorId: string;
	}
): Promise<void> {
	const [row] = await tx.$queryRaw<{ balance: Prisma.Decimal }[]>`
		INSERT INTO roll_balances (user_id, balance, updated_at)
		VALUES (${entry.userId}, ${entry.amount.toString()}::numeric, now())
		ON CONFLICT (user_id) DO UPDATE
			SET balance = roll_balances.balance + EXCLUDED.balance, updated_at = now()
		RETURNING balance`;
	const ledger = await tx.rollsLedger.create({
		data: {
			userId: entry.userId,
			type: entry.type,
			amount: entry.amount,
			balanceAfter: row.balance,
			reason: entry.reason,
			referenceType: 'shop_order',
			referenceId: String(entry.orderId),
			actorType: entry.actorType,
			actorId: entry.actorId
		}
	});
	await tx.rollBalance.update({
		where: { userId: entry.userId },
		data: { lastTransactionId: ledger.id }
	});
}

// what makers see

export interface PartsProject {
	id: number;
	name: string;
	/** the bom total from its latest approved design review */
	bomTotal: number;
	/** parts money already ordered for it (waiting or sent), in dollars */
	given: number;
	left: number;
}

/** someone's hardware projects that can get parts money: an approved design review, not hidden */
async function partsProjects(db: Db, userId: number, projectId?: number): Promise<PartsProject[]> {
	const projects = await db.project.findMany({
		where: {
			userId,
			kind: 'hardware',
			deletedAt: null,
			isHidden: false,
			...(projectId === undefined ? {} : { id: projectId }),
			ships: { some: { shipType: 'design', status: { in: APPROVED } } }
		},
		orderBy: { createdAt: 'asc' },
		select: {
			id: true,
			name: true,
			ships: {
				where: { shipType: 'design', status: { in: APPROVED } },
				orderBy: { reviewedAt: 'desc' },
				take: 1,
				select: { bomTotal: true }
			},
			shopOrders: {
				where: { status: { in: ['pending', 'fulfilled'] } },
				select: { quantity: true }
			}
		}
	});
	return projects.map((project) => {
		const bom = project.ships[0]?.bomTotal ?? null;
		const bomTotal = bom === null ? 0 : Number(bom);
		const given = project.shopOrders.reduce((sum, order) => sum + order.quantity, 0);
		return {
			id: project.id,
			name: project.name,
			bomTotal,
			given,
			left: partsLeft(bomTotal, given)
		};
	});
}

/** everything /shop needs: the items on sale, their rolls, their address and parts budgets */
export async function loadShop(userId: number) {
	const db = getPrisma();
	const [user, balance, items, parts] = await Promise.all([
		db.user.findUnique({
			where: { id: userId },
			select: {
				yswsEligible: true,
				addressLine1: true,
				addressLine2: true,
				city: true,
				stateProvince: true,
				zipCode: true,
				country: true
			}
		}),
		db.rollBalance.findUnique({ where: { userId }, select: { balance: true } }),
		db.shopItem.findMany({
			where: { isActive: true },
			orderBy: { createdAt: 'asc' },
			select: {
				id: true,
				name: true,
				description: true,
				imageUrl: true,
				kind: true,
				prices: { select: { region: true, priceRolls: true } }
			}
		}),
		partsProjects(db, userId)
	]);
	const address: ShippingAddress | null = user?.addressLine1
		? {
				line1: user.addressLine1,
				line2: user.addressLine2,
				city: user.city ?? '',
				stateProvince: user.stateProvince,
				zipCode: user.zipCode,
				country: user.country ?? ''
			}
		: null;
	return {
		eligible: Boolean(user?.yswsEligible),
		/** from their saved country. physical orders use the country of the address they send to */
		region: regionForCountry(user?.country),
		rolls: balance ? Number(balance.balance) : 0,
		address,
		items: items.map((item) => ({
			id: item.id,
			name: item.name,
			description: item.description,
			imageUrl: item.imageUrl,
			kind: itemKind(item.kind),
			prices: pricesByRegion(item.prices)
		})),
		partsProjects: parts
	};
}

export type ShopData = Awaited<ReturnType<typeof loadShop>>;

export interface OrderInput {
	userId: number;
	itemId: number;
	quantity: number;
	/** parts money only */
	projectId: number | null;
	/** physical items only */
	address: ShippingAddress | null;
}

/**
 * places an order (docs: "lock their balance, take the rolls with a shop_order row in the
 * ledger, then save the order as pending"). all of it or none of it happens
 */
export async function placeOrder(
	input: OrderInput
): Promise<{ orderId: number; totalRolls: number }> {
	return getPrisma().$transaction(async (tx) => {
		// their balance row stays locked until this commits, so a second order at the same
		// moment waits here and then sees what this one left
		const locked = await tx.$queryRaw<{ balance: Prisma.Decimal }[]>`
			SELECT balance FROM roll_balances WHERE user_id = ${input.userId} FOR UPDATE`;
		const balance = locked[0]?.balance ?? new Prisma.Decimal(0);

		const user = await tx.user.findUnique({
			where: { id: input.userId },
			select: { yswsEligible: true, country: true }
		});
		if (!user?.yswsEligible) throw new ShopProblem('not_eligible');

		const item = await tx.shopItem.findUnique({
			where: { id: input.itemId },
			select: {
				id: true,
				name: true,
				kind: true,
				isActive: true,
				prices: { select: { region: true, priceRolls: true } }
			}
		});
		if (!item?.isActive) throw new ShopProblem('gone');
		const kind = itemKind(item.kind);
		if (!quantityOk(kind, input.quantity)) throw new ShopProblem('bad_quantity');

		const address = kind === 'physical' ? input.address : null;
		if (kind === 'physical' && !address) throw new ShopProblem('no_address');
		// a physical thing goes where the address says, so that country picks the price
		const region = regionForCountry(address ? address.country : user.country);
		const price = priceFor(item.prices, region);
		if (price === null) throw new ShopProblem('not_sold_here');

		let projectId: number | null = null;
		if (kind === 'parts') {
			if (input.projectId === null) throw new ShopProblem('no_project');
			const [project] = await partsProjects(tx, input.userId, input.projectId);
			if (!project) throw new ShopProblem('no_project');
			if (input.quantity > project.left) throw new ShopProblem('over_bom');
			projectId = project.id;
		}

		const total = price.mul(input.quantity);
		if (balance.lessThan(total)) throw new ShopProblem('not_enough');

		// the catalog version the order was placed against. an item exists, so one does too
		const snapshot = await tx.shopSnapshot.findFirst({
			orderBy: { version: 'desc' },
			select: { id: true }
		});
		if (!snapshot) throw new ShopProblem('gone');

		const order = await tx.shopOrder.create({
			data: {
				userId: input.userId,
				shopItemId: item.id,
				shopSnapshotId: snapshot.id,
				region,
				quantity: input.quantity,
				totalRolls: total,
				status: 'pending',
				projectId,
				...(address ? { shippingAddress: { ...address } } : {})
			},
			select: { id: true }
		});
		await moveRolls(tx, {
			userId: input.userId,
			amount: total.negated(),
			type: 'shop_order',
			reason: `order #${order.id}: ${orderLabel(item.name, input.quantity, kind)}`,
			orderId: order.id,
			actorType: 'user',
			actorId: String(input.userId)
		});
		await logEvent(
			{
				actorType: 'user',
				actorId: String(input.userId),
				domain: 'shop',
				action: 'shop.order',
				targetType: 'shop_order',
				targetId: String(order.id),
				...(projectId === null ? {} : { projectId }),
				affectedUserId: input.userId,
				details: { item: item.name, quantity: input.quantity, totalRolls: Number(total), region }
			},
			tx
		);
		return { orderId: order.id, totalRolls: Number(total) };
	});
}

interface LockedOrder {
	user_id: number;
	status: string;
	total_rolls: Prisma.Decimal;
}

/** locks one order for a decision, so it can only be decided once */
async function lockOrder(tx: Tx, orderId: number): Promise<LockedOrder | null> {
	const rows = await tx.$queryRaw<LockedOrder[]>`
		SELECT user_id, status::text AS status, total_rolls
		FROM shop_orders WHERE id = ${orderId} FOR UPDATE`;
	return rows[0] ?? null;
}

/** a maker cancels their own waiting order and gets the rolls back */
export async function cancelOwnOrder(userId: number, orderId: number): Promise<void> {
	await getPrisma().$transaction(async (tx) => {
		const order = await lockOrder(tx, orderId);
		if (!order || order.user_id !== userId) throw new ShopProblem('gone');
		if (order.status !== 'pending') throw new ShopProblem('not_pending');
		const updated = await tx.shopOrder.update({
			where: { id: orderId },
			data: { status: 'cancelled', decisionReason: 'cancelled by you' },
			select: { quantity: true, projectId: true, shopItem: { select: { name: true, kind: true } } }
		});
		await moveRolls(tx, {
			userId,
			amount: order.total_rolls,
			type: 'shop_refund',
			reason: `order #${orderId} cancelled by them: ${orderLabel(updated.shopItem.name, updated.quantity, itemKind(updated.shopItem.kind))}`,
			orderId,
			actorType: 'user',
			actorId: String(userId)
		});
		await logEvent(
			{
				actorType: 'user',
				actorId: String(userId),
				domain: 'shop',
				action: 'shop.cancel_own',
				targetType: 'shop_order',
				targetId: String(orderId),
				...(updated.projectId === null ? {} : { projectId: updated.projectId }),
				affectedUserId: userId,
				details: { item: updated.shopItem.name, refund: Number(order.total_rolls) }
			},
			tx
		);
	});
}

/** someone's own orders, newest first, for /shop/orders */
export async function loadMyOrders(userId: number) {
	const orders = await getPrisma().shopOrder.findMany({
		where: { userId },
		orderBy: { requestedAt: 'desc' },
		select: {
			id: true,
			status: true,
			quantity: true,
			totalRolls: true,
			requestedAt: true,
			updatedAt: true,
			shippingAddress: true,
			trackingUrl: true,
			fulfillmentNotes: true,
			decisionReason: true,
			shopItem: { select: { name: true, imageUrl: true, kind: true } },
			project: { select: { id: true, name: true } }
		}
	});
	return orders.map((order) => ({
		...order,
		totalRolls: Number(order.totalRolls),
		shippingAddress: asAddress(order.shippingAddress),
		shopItem: { ...order.shopItem, kind: itemKind(order.shopItem.kind) }
	}));
}

/** the address saved on an order, if it still looks like one */
function asAddress(value: Prisma.JsonValue | null): ShippingAddress | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const v = value as Record<string, unknown>;
	const str = (key: string) => (typeof v[key] === 'string' ? (v[key] as string) : null);
	const line1 = str('line1');
	const city = str('city');
	const country = str('country');
	if (!line1 || !city || !country) return null;
	return {
		line1,
		line2: str('line2'),
		city,
		stateProvince: str('stateProvince'),
		zipCode: str('zipCode'),
		country
	};
}

// what the shopkeeper sees

const orderListSelect = {
	id: true,
	status: true,
	quantity: true,
	totalRolls: true,
	region: true,
	requestedAt: true,
	updatedAt: true,
	shopItem: { select: { id: true, name: true, kind: true } },
	user: { select: { id: true, firstName: true, lastName: true, slackId: true } },
	project: { select: { id: true, name: true } }
} satisfies Prisma.ShopOrderSelect;

type OrderListRow = Prisma.ShopOrderGetPayload<{ select: typeof orderListSelect }>;

function listRow(order: OrderListRow) {
	return {
		...order,
		totalRolls: Number(order.totalRolls),
		shopItem: { ...order.shopItem, kind: itemKind(order.shopItem.kind) }
	};
}

/** /fulfillment: every waiting order oldest first, and the last 50 decided ones */
export async function loadFulfillmentQueue() {
	const db = getPrisma();
	const [waiting, done] = await Promise.all([
		db.shopOrder.findMany({
			where: { status: 'pending' },
			orderBy: { requestedAt: 'asc' },
			select: orderListSelect
		}),
		db.shopOrder.findMany({
			where: { status: { not: 'pending' } },
			orderBy: { updatedAt: 'desc' },
			take: 50,
			select: orderListSelect
		})
	]);
	return { waiting: waiting.map(listRow), done: done.map(listRow) };
}

/** one order with everything the shopkeeper needs, address included. null if theres none */
export async function loadOrderForStaff(orderId: number) {
	const order = await getPrisma().shopOrder.findUnique({
		where: { id: orderId },
		select: {
			...orderListSelect,
			shippingAddress: true,
			trackingUrl: true,
			fulfillmentNotes: true,
			internalNotes: true,
			decisionReason: true,
			handledByUser: { select: { firstName: true, lastName: true } },
			user: { select: { id: true, firstName: true, lastName: true, slackId: true, email: true } },
			shopItem: { select: { id: true, name: true, kind: true, imageUrl: true } }
		}
	});
	if (!order) return null;
	return {
		...order,
		totalRolls: Number(order.totalRolls),
		shippingAddress: asAddress(order.shippingAddress),
		shopItem: { ...order.shopItem, kind: itemKind(order.shopItem.kind) }
	};
}

/** what changed, for wipey's dm */
export interface OrderChange {
	orderId: number;
	status: 'fulfilled' | 'rejected' | 'cancelled';
	slackId: string | null;
	itemName: string;
	kind: ItemKind;
	quantity: number;
	/** rolls that went back, for rejected and cancelled orders */
	refund: number | null;
	reason: string | null;
	trackingUrl: string | null;
	note: string | null;
}

/** locks a waiting order for a staff decision and checks it isnt their own */
async function lockForDecision(tx: Tx, orderId: number, staff: Staff): Promise<LockedOrder> {
	const order = await lockOrder(tx, orderId);
	if (!order) throw new ShopProblem('gone');
	if (order.status !== 'pending') throw new ShopProblem('not_pending');
	if (order.user_id === staff.userId) throw new ShopProblem('own');
	return order;
}

/** marks an order sent, with a tracking link and/or a note for them */
export async function fulfillOrder(
	staff: Staff,
	orderId: number,
	input: { trackingUrl: string | null; note: string | null }
): Promise<OrderChange> {
	return getPrisma().$transaction(async (tx) => {
		const locked = await lockForDecision(tx, orderId, staff);
		const order = await tx.shopOrder.update({
			where: { id: orderId },
			data: {
				status: 'fulfilled',
				trackingUrl: input.trackingUrl,
				fulfillmentNotes: input.note,
				handledByUserId: staff.userId
			},
			select: {
				quantity: true,
				projectId: true,
				shopItem: { select: { name: true, kind: true } },
				user: { select: { slackId: true } }
			}
		});
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'shop',
				action: 'shop.fulfill',
				targetType: 'shop_order',
				targetId: String(orderId),
				...(order.projectId === null ? {} : { projectId: order.projectId }),
				affectedUserId: locked.user_id,
				details: {
					item: order.shopItem.name,
					quantity: order.quantity,
					tracking: Boolean(input.trackingUrl)
				}
			},
			tx
		);
		return {
			orderId,
			status: 'fulfilled',
			slackId: order.user.slackId,
			itemName: order.shopItem.name,
			kind: itemKind(order.shopItem.kind),
			quantity: order.quantity,
			refund: null,
			reason: null,
			trackingUrl: input.trackingUrl,
			note: input.note
		};
	});
}

/** rejects or cancels an order with a reason. the rolls go back as a shop_refund row */
export async function refuseOrder(
	staff: Staff,
	orderId: number,
	input: { status: 'rejected' | 'cancelled'; reason: string }
): Promise<OrderChange> {
	return getPrisma().$transaction(async (tx) => {
		const locked = await lockForDecision(tx, orderId, staff);
		const order = await tx.shopOrder.update({
			where: { id: orderId },
			data: { status: input.status, decisionReason: input.reason, handledByUserId: staff.userId },
			select: {
				quantity: true,
				projectId: true,
				shopItem: { select: { name: true, kind: true } },
				user: { select: { slackId: true } }
			}
		});
		await moveRolls(tx, {
			userId: locked.user_id,
			amount: locked.total_rolls,
			type: 'shop_refund',
			reason: `order #${orderId} ${input.status}: ${input.reason}`,
			orderId,
			actorType: 'staff',
			actorId: staff.slackId
		});
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'shop',
				action: input.status === 'rejected' ? 'shop.reject' : 'shop.cancel',
				targetType: 'shop_order',
				targetId: String(orderId),
				...(order.projectId === null ? {} : { projectId: order.projectId }),
				affectedUserId: locked.user_id,
				details: {
					item: order.shopItem.name,
					quantity: order.quantity,
					refund: Number(locked.total_rolls),
					reason: input.reason
				}
			},
			tx
		);
		return {
			orderId,
			status: input.status,
			slackId: order.user.slackId,
			itemName: order.shopItem.name,
			kind: itemKind(order.shopItem.kind),
			quantity: order.quantity,
			refund: Number(locked.total_rolls),
			reason: input.reason,
			trackingUrl: null,
			note: null
		};
	});
}

/** the staff-only note on an order. makers never see it */
export async function saveOrderNote(
	staff: Staff,
	orderId: number,
	note: string | null
): Promise<void> {
	await getPrisma().$transaction(async (tx) => {
		const order = await tx.shopOrder.findUnique({
			where: { id: orderId },
			select: { userId: true }
		});
		if (!order) throw new ShopProblem('gone');
		await tx.shopOrder.update({ where: { id: orderId }, data: { internalNotes: note } });
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'shop',
				action: 'shop.note',
				targetType: 'shop_order',
				targetId: String(orderId),
				affectedUserId: order.userId,
				details: { cleared: note === null }
			},
			tx
		);
	});
}

// the items editor

const itemSelect = {
	id: true,
	name: true,
	description: true,
	imageUrl: true,
	kind: true,
	isActive: true,
	updatedAt: true,
	prices: { select: { region: true, priceRolls: true } },
	_count: { select: { orders: true } }
} satisfies Prisma.ShopItemSelect;

type ItemRow = Prisma.ShopItemGetPayload<{ select: typeof itemSelect }>;

function itemForStaff(item: ItemRow) {
	return {
		id: item.id,
		name: item.name,
		description: item.description,
		imageUrl: item.imageUrl,
		kind: itemKind(item.kind),
		isActive: item.isActive,
		updatedAt: item.updatedAt,
		prices: pricesByRegion(item.prices),
		orders: item._count.orders
	};
}

/** every item, on ones first */
export async function loadItemsForStaff() {
	const items = await getPrisma().shopItem.findMany({
		orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
		select: itemSelect
	});
	return items.map(itemForStaff);
}

export async function loadItemForStaff(id: number) {
	const item = await getPrisma().shopItem.findUnique({ where: { id }, select: itemSelect });
	return item ? itemForStaff(item) : null;
}

type ItemState = ItemFields & { imageUrl: string };

function itemState(item: ItemRow | ItemState): ItemState {
	if ('_count' in item) {
		return {
			name: item.name,
			description: item.description,
			imageUrl: item.imageUrl,
			kind: itemKind(item.kind),
			isActive: item.isActive,
			prices: pricesByRegion(item.prices)
		};
	}
	return {
		name: item.name,
		description: item.description,
		imageUrl: item.imageUrl,
		kind: item.kind,
		isActive: item.isActive,
		prices: { ...item.prices }
	};
}

/**
 * every change to the shop saves a new numbered version (docs: "every change makes a new
 * snapshot so old orders keep the price they paid"). orders point at the version they used
 */
async function addSnapshot(tx: Tx, staff: Staff, diff: Prisma.InputJsonObject): Promise<void> {
	// one change at a time, so two people saving at once cant take the same version number
	await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SNAPSHOT_LOCK}::bigint)`;
	const last = await tx.shopSnapshot.findFirst({
		orderBy: { version: 'desc' },
		select: { version: true }
	});
	await tx.shopSnapshot.create({
		data: { version: (last?.version ?? 0) + 1, diff, updatedBy: staff.slackId }
	});
}

/** adds an item to the shop. returns its id */
export async function createItem(staff: Staff, fields: ItemState): Promise<number> {
	return getPrisma().$transaction(async (tx) => {
		const item = await tx.shopItem.create({
			data: {
				name: fields.name,
				description: fields.description,
				imageUrl: fields.imageUrl,
				kind: fields.kind,
				isActive: fields.isActive,
				prices: {
					create: SHOP_REGIONS.map((region) => ({ region, priceRolls: fields.prices[region] }))
				}
			},
			select: { id: true }
		});
		const after = itemState(fields);
		await addSnapshot(tx, staff, { change: 'create', item: item.id, after });
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'shop',
				action: 'shop.item_create',
				targetType: 'shop_item',
				targetId: String(item.id),
				details: { after }
			},
			tx
		);
		return item.id;
	});
}

/** changes an item. imageUrl null keeps the picture it has */
export async function updateItem(
	staff: Staff,
	id: number,
	fields: ItemFields & { imageUrl: string | null }
): Promise<void> {
	await getPrisma().$transaction(async (tx) => {
		const current = await tx.shopItem.findUnique({ where: { id }, select: itemSelect });
		if (!current) throw new ShopProblem('gone');
		const before = itemState(current);
		const after = itemState({ ...fields, imageUrl: fields.imageUrl ?? current.imageUrl });
		await tx.shopItem.update({
			where: { id },
			data: {
				name: after.name,
				description: after.description,
				imageUrl: after.imageUrl,
				kind: after.kind,
				isActive: after.isActive
			}
		});
		for (const region of SHOP_REGIONS) {
			await tx.shopItemPrice.upsert({
				where: { shopItemId_region: { shopItemId: id, region } },
				create: { shopItemId: id, region, priceRolls: after.prices[region] },
				update: { priceRolls: after.prices[region] }
			});
		}
		await addSnapshot(tx, staff, { change: 'update', item: id, before, after });
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'shop',
				action: 'shop.item_update',
				targetType: 'shop_item',
				targetId: String(id),
				details: { before, after }
			},
			tx
		);
	});
}

/** turns an item on or off, which is how the weekly drops work */
export async function setItemActive(staff: Staff, id: number, isActive: boolean): Promise<void> {
	await getPrisma().$transaction(async (tx) => {
		const current = await tx.shopItem.findUnique({ where: { id }, select: { isActive: true } });
		if (!current) throw new ShopProblem('gone');
		if (current.isActive === isActive) return;
		await tx.shopItem.update({ where: { id }, data: { isActive } });
		await addSnapshot(tx, staff, { change: isActive ? 'on' : 'off', item: id });
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'shop',
				action: isActive ? 'shop.item_on' : 'shop.item_off',
				targetType: 'shop_item',
				targetId: String(id),
				details: { isActive }
			},
			tx
		);
	});
}
