import { randomBytes } from 'node:crypto';
import { type ActorType, Prisma, type ShipStatus, type ShopRegion } from '@prisma/client';
import {
	type ChosenOption,
	chosenOptions,
	isExtraRolls,
	isPrice,
	ITEM_KINDS,
	type ItemKind,
	itemKind,
	type ItemOption,
	itemOptions,
	MAX_OPTIONS,
	OPTION_ID,
	OPTION_KINDS,
	OPTION_NAME_MAX,
	optionField,
	orderLabel,
	orderTotal,
	partsLeft,
	pickOptions,
	quantityOk,
	regionForCountry,
	SHOP_REGIONS,
	type ShippingAddress,
	type ShopProblemReason
} from '../shop.ts';
import { logEvent } from './audit.ts';
import { emitUserEvent } from './events.ts';
import { getPrisma } from './prisma.ts';
import { nextRandomId, parsePgIntId } from './randomId.ts';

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

/** the options makers can pick. parts money is a dollar amount, so it never has any */
function optionsOnSale(item: { kind: string | null; options: Prisma.JsonValue }): ItemOption[] {
	return itemKind(item.kind) === 'parts' ? [] : itemOptions(item.options);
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

/** a whole number from a form field that fits a postgres int (new ids are 10 digits), or null */
function wholeNumber(value: FormDataEntryValue | null): number | null {
	return parsePgIntId(String(value ?? '').trim());
}

export interface OrderForm {
	itemId: number | null;
	quantity: number | null;
	projectId: number | null;
	/** the id of the variant they picked, for items with variants */
	variant: string | null;
	/** the ids of the add-ons they ticked */
	addons: string[];
	address: ShippingAddress | null;
	addressErrors: Record<string, string>;
}

/**
 * the order form: itemId, quantity (how many for grants, how many dollars for parts money,
 * always 1 for physical things), projectId for parts money, the address for physical things,
 * and the options: variant=<id> and addon=<id> once for every add-on. placeOrder checks those
 */
export function parseOrderForm(form: FormData): OrderForm {
	const { address, errors } = parseAddress(form);
	return {
		itemId: wholeNumber(form.get('itemId')),
		quantity: wholeNumber(form.get('quantity') ?? '1'),
		projectId: wholeNumber(form.get('projectId')),
		variant: text(form, 'variant', 20) || null,
		addons: form
			.getAll('addon')
			.map((id) => String(id).trim().slice(0, 20))
			.filter(Boolean),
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
	minItemQty?: number;
	maxItemQty?: number | null;
	prices: Record<ShopRegion, number | null>;
	/** variants first, then add-ons, each in the order the editor shows them */
	options: ItemOption[];
};

export type ItemFormResult =
	| { ok: true; data: ItemFields }
	| { ok: false; errors: Record<string, string>; values: Record<string, string> };

/** a new option's id: 6 random bytes are exactly 8 url-safe characters */
function newOptionId(): string {
	return randomBytes(6).toString('base64url');
}

/**
 * the option rows: <kind>_<n>_id, <kind>_<n>_name and <kind>_<n>_extra for every row, n from 0.
 * a row left all blank is one they didnt fill in, so its skipped. a blank extra means 0. a row
 * keeps the id the editor sent back, so an edit doesnt make old shop pages pick something else
 */
function parseOptions(
	form: FormData,
	values: Record<string, string>,
	errors: Record<string, string>
): ItemOption[] {
	const options: ItemOption[] = [];
	// names are unique across both lists, so a label never says the same thing twice
	const names = new Set<string>();
	for (const kind of OPTION_KINDS) {
		let count = 0;
		for (
			let index = 0;
			(['id', 'name', 'extra'] as const).some((part) => form.has(optionField(kind, index, part)));
			index++
		) {
			const field = (part: 'id' | 'name' | 'extra') => optionField(kind, index, part);
			const id = text(form, field('id'), 20);
			const name = text(form, field('name'), 200);
			const extra = text(form, field('extra'), 20);
			values[field('id')] = id;
			values[field('name')] = name;
			values[field('extra')] = extra;
			if (!name && !extra) continue;
			count++;

			if (!name) errors[field('name')] = 'name it, or remove the row';
			else if (name.length > OPTION_NAME_MAX)
				errors[field('name')] = `keep it under ${OPTION_NAME_MAX} characters`;
			else if (names.has(name.toLowerCase()))
				errors[field('name')] = 'another option already has that name';
			names.add(name.toLowerCase());

			const extraRolls = extra || '0';
			if (!isExtraRolls(extraRolls))
				errors[field('extra')] = 'extra rolls are a number, like 0, 12 or 12.50';
			// a new row gets an id here, and so does one with a made up id or the id of a row above
			const keep = OPTION_ID.test(id) && !options.some((option) => option.id === id);
			options.push({
				id: keep ? id : newOptionId(),
				kind,
				name,
				// "12.50" is saved as "12.5", the way prices come back
				extraRolls: isExtraRolls(extraRolls) ? String(Number(extraRolls)) : extraRolls
			});
		}
		if (count > MAX_OPTIONS)
			errors[`${kind}s`] =
				`up to ${MAX_OPTIONS} ${kind === 'variant' ? 'variants' : 'add-ons'}, remove ${count - MAX_OPTIONS}`;
	}
	return options;
}

/**
 * the items editor: name, description, kind, isActive ("on"), price_<region> for every region
 * and the option rows (parseOptions). a blank price means it cant be bought there. the picture is
 * handled by the page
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
		} else if (!isPrice(raw)) {
			errors[`price_${region}`] = 'a price is a number of rolls, like 12 or 12.50';
		} else {
			prices[region] = Number(raw);
		}
	}
	if (SHOP_REGIONS.every((region) => values[`price_${region}`] === ''))
		errors.prices = 'add a price for at least one region';

	const options = parseOptions(form, values, errors);
	// parts money is a dollar amount, so there is nothing to pick
	if (values.kind === 'parts' && options.length > 0)
		errors.options = 'parts money cant have options. remove them, or pick another kind';

	let minItemQty: number | undefined;
	if (form.has('minItemQty')) {
		const rawMin = text(form, 'minItemQty', 10);
		values.minItemQty = rawMin;
		if (rawMin === '') {
			minItemQty = 1;
		} else if (!/^[1-9]\d{0,5}$/.test(rawMin)) {
			errors.minItemQty = 'min quantity must be a whole number of 1 or more';
		} else {
			minItemQty = Number(rawMin);
		}
	}

	let maxItemQty: number | null | undefined;
	if (form.has('maxItemQty')) {
		const rawMax = text(form, 'maxItemQty', 10);
		values.maxItemQty = rawMax;
		if (rawMax === '') {
			maxItemQty = values.kind === 'physical' ? 1 : null;
		} else if (!/^[1-9]\d{0,5}$/.test(rawMax)) {
			errors.maxItemQty = 'max quantity must be a whole number of 1 or more, or blank for unlimited';
		} else {
			maxItemQty = Number(rawMax);
		}
	}

	if (minItemQty !== undefined && maxItemQty != null && minItemQty > maxItemQty) {
		errors.minItemQty = 'min quantity cant be greater than max quantity';
	}

	if (Object.keys(errors).length > 0) return { ok: false, errors, values };
	return {
		ok: true,
		data: {
			name: values.name,
			description: values.description,
			kind: values.kind as ItemKind,
			isActive: values.isActive === 'on',
			...(minItemQty !== undefined ? { minItemQty } : {}),
			...(maxItemQty !== undefined ? { maxItemQty } : {}),
			prices,
			options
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
		referenceType?: string;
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
			referenceType: entry.referenceType ?? 'shop_order',
			referenceId: String(entry.orderId),
			actorType: entry.actorType,
			actorId: entry.actorId
		}
	});
	await tx.rollBalance.update({
		where: { userId: entry.userId },
		data: { lastTransactionId: ledger.id }
	});
	emitUserEvent(entry.userId, 'shell');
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
export async function partsProjects(db: Db, userId: number, projectId?: number): Promise<PartsProject[]> {
	const projects = await db.project.findMany({
		where: {
			userId,
			kind: 'hardware',
			deletedAt: null,
			isHidden: false,
			...(projectId === undefined ? {} : { id: projectId }),
			ships: {
				some: { shipType: 'design', status: { in: APPROVED } },
				none: { shipType: 'build', status: { in: APPROVED } }
			}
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
				select: {
					quantity: true,
					orderKind: true,
					totalRolls: true,
					approvedAmountUsd: true,
					shopItem: { select: { kind: true } }
				}
			}
		}
	});
	return projects.map((project) => {
		const bom = project.ships[0]?.bomTotal ?? null;
		const bomTotal = bom === null ? 0 : Number(bom);
		const given = project.shopOrders.reduce((sum, order) => {
			if (order.orderKind === 'hw_grant') {
				return sum + Number(order.approvedAmountUsd ?? order.totalRolls);
			}
			if (order.shopItem?.kind === 'parts') {
				return sum + order.quantity;
			}
			return sum;
		}, 0);
		return {
			id: project.id,
			name: project.name,
			bomTotal,
			given,
			left: partsLeft(bomTotal, given)
		};
	});
}

const CATALOG_CACHE_TTL_MS = 60_000;
type ShopCatalogItem = {
	id: number;
	name: string;
	description: string;
	imageUrl: string;
	kind: ReturnType<typeof itemKind>;
	minItemQty: number;
	maxItemQty: number | null;
	prices: ReturnType<typeof pricesByRegion>;
	options: ReturnType<typeof optionsOnSale>;
};
let catalogCache: { items: ShopCatalogItem[]; expiresAt: number } | null = null;

export function invalidateShopCatalogCache(): void {
	catalogCache = null;
}

export async function loadActiveCatalog(
	db: ReturnType<typeof getPrisma> = getPrisma()
): Promise<ShopCatalogItem[]> {
	const now = Date.now();
	if (!process.env.VITEST && catalogCache && catalogCache.expiresAt > now) {
		return catalogCache.items;
	}
	const rows = await db.shopItem.findMany({
		where: { isActive: true },
		orderBy: { createdAt: 'asc' },
		select: {
			id: true,
			name: true,
			description: true,
			imageUrl: true,
			kind: true,
			minItemQty: true,
			maxItemQty: true,
			options: true,
			prices: { select: { region: true, priceRolls: true } }
		}
	});
	const items = rows.map((item) => ({
		id: item.id,
		name: item.name,
		description: item.description,
		imageUrl: item.imageUrl,
		kind: itemKind(item.kind),
		minItemQty: item.minItemQty,
		maxItemQty: item.maxItemQty,
		prices: pricesByRegion(item.prices),
		options: optionsOnSale(item)
	}));
	if (!process.env.VITEST) {
		catalogCache = { items, expiresAt: now + CATALOG_CACHE_TTL_MS };
	}
	return items;
}

const shopUserSelect = {
	firstName: true,
	lastName: true,
	yswsEligible: true,
	addressLine1: true,
	addressLine2: true,
	city: true,
	stateProvince: true,
	zipCode: true,
	country: true,
	shopRegion: true
} as const;

function toShopUserMeta(
	user: {
		firstName: string;
		lastName: string;
		yswsEligible: boolean;
		addressLine1: string | null;
		addressLine2: string | null;
		city: string | null;
		stateProvince: string | null;
		zipCode: string | null;
		country: string | null;
		shopRegion: ShopRegion | null;
	} | null,
	balance: { balance: Prisma.Decimal } | null
) {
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
		holderName: [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || 'maker',
		eligible: Boolean(user?.yswsEligible),
		/** from their saved shopRegion preference, or their saved country */
		region: user?.shopRegion ?? regionForCountry(user?.country),
		rolls: balance ? Number(balance.balance) : 0,
		address
	};
}

/** everything /shop needs: the items on sale, their rolls, their address and parts budgets */
export async function loadShop(userId: number) {
	const db = getPrisma();
	const [user, balance, items] = await Promise.all([
		db.user.findUnique({ where: { id: userId }, select: shopUserSelect }),
		db.rollBalance.findUnique({ where: { userId }, select: { balance: true } }),
		loadActiveCatalog(db)
	]);
	const hasPartsItem = items.some((i) => i.kind === 'parts');
	const parts = hasPartsItem ? await partsProjects(db, userId) : [];
	return {
		...toShopUserMeta(user, balance),
		items,
		partsProjects: parts
	};
}

/** Loads a single shop item and the current user's shop state without fetching the whole catalog. */
export async function loadShopItem(userId: number, itemId: number) {
	const db = getPrisma();
	const [user, balance, item] = await Promise.all([
		db.user.findUnique({ where: { id: userId }, select: shopUserSelect }),
		db.rollBalance.findUnique({ where: { userId }, select: { balance: true } }),
		(async () => {
			const cached =
				!process.env.VITEST && catalogCache && catalogCache.expiresAt > Date.now()
					? catalogCache.items.find((entry) => entry.id === itemId)
					: undefined;
			if (cached) return cached;
			const row = await db.shopItem.findFirst({
				where: { id: itemId, isActive: true },
				select: {
					id: true,
					name: true,
					description: true,
					imageUrl: true,
					kind: true,
					minItemQty: true,
					maxItemQty: true,
					options: true,
					prices: { select: { region: true, priceRolls: true } }
				}
			});
			if (!row) return null;
			return {
				id: row.id,
				name: row.name,
				description: row.description,
				imageUrl: row.imageUrl,
				kind: itemKind(row.kind),
				minItemQty: row.minItemQty,
				maxItemQty: row.maxItemQty,
				prices: pricesByRegion(row.prices),
				options: optionsOnSale(row)
			} satisfies ShopCatalogItem;
		})()
	]);
	if (!item) return null;
	const parts = item.kind === 'parts' ? await partsProjects(db, userId) : [];
	return {
		shop: {
			...toShopUserMeta(user, balance),
			items: [item],
			partsProjects: parts
		},
		item
	};
}

export type ShopData = Awaited<ReturnType<typeof loadShop>>;

export async function updateUserShopRegion(userId: number, shopRegion: ShopRegion): Promise<void> {
	await getPrisma().user.update({
		where: { id: userId },
		data: { shopRegion }
	});
}

export async function createGrantRequest(input: {
	userId: number;
	projectId: number;
	amountUsd: number;
	cartScreenshotUrls: string[];
	noteToFulfiller?: string | null;
}) {
	return getPrisma().$transaction(async (tx) => {
		const orderId = await nextRandomId(tx, 'shop_orders');
		const locked = await tx.$queryRaw<{ balance: Prisma.Decimal }[]>`
			SELECT balance FROM roll_balances WHERE user_id = ${input.userId} FOR UPDATE`;
		const balance = locked[0]?.balance ?? new Prisma.Decimal(0);

		const user = await tx.user.findUnique({
			where: { id: input.userId },
			select: { yswsEligible: true, country: true, shopRegion: true }
		});
		if (!user?.yswsEligible) throw new ShopProblem('not_eligible');

		const project = await tx.project.findFirst({
			where: {
				id: input.projectId,
				userId: input.userId,
				kind: 'hardware',
				deletedAt: null,
				isHidden: false,
				ships: {
					some: { shipType: 'design', status: { in: APPROVED } },
					none: { shipType: 'build', status: { in: APPROVED } }
				}
			},
			select: { id: true, name: true }
		});
		if (!project) throw new ShopProblem('no_project');

		const [partsProj] = await partsProjects(tx, input.userId, input.projectId);
		if (!partsProj) throw new ShopProblem('no_project');
		if (input.amountUsd > partsProj.left) throw new ShopProblem('over_bom');

		const amountRolls = new Prisma.Decimal(input.amountUsd.toFixed(2));
		if (balance.lessThan(amountRolls)) throw new ShopProblem('not_enough');

		let snapshot = await tx.shopSnapshot.findFirst({
			orderBy: { version: 'desc' },
			select: { id: true }
		});
		if (!snapshot) {
			snapshot = await tx.shopSnapshot.create({
				data: {
					version: 0,
					region: regionForCountry(user.country),
					diff: {},
					updatedBy: 'system'
				},
				select: { id: true }
			});
		}

		const order = await tx.shopOrder.create({
			data: {
				id: orderId,
				userId: input.userId,
				orderKind: 'hw_grant',
				shopItemId: null,
				shopSnapshotId: snapshot.id,
				region: regionForCountry(user.country),
				quantity: 1,
				totalRolls: amountRolls,
				projectId: input.projectId,
				cartScreenshotUrls: input.cartScreenshotUrls,
				noteToFulfiller: input.noteToFulfiller?.trim() || null
			},
			select: { id: true }
		});

		await moveRolls(tx, {
			userId: input.userId,
			amount: amountRolls.negated(),
			type: 'shop_order',
			reason: `hardware grant #${order.id}: ${project.name} ($${input.amountUsd.toFixed(2)})`,
			orderId: order.id,
			referenceType: 'shop_order',
			actorType: 'user',
			actorId: String(input.userId)
		});

		await logEvent(
			{
				actorType: 'user',
				actorId: String(input.userId),
				domain: 'shop',
				action: 'shop.hw_grant_requested',
				targetType: 'shop_order',
				targetId: String(order.id),
				projectId: project.id,
				affectedUserId: input.userId,
				details: {
					project: project.name,
					amountUsd: Number(amountRolls)
				}
			},
			tx
		);

		return order;
	});
}

export async function loadGrantRequests(userId: number) {
	const rows = await getPrisma().grantRequest.findMany({
		where: { userId },
		orderBy: { createdAt: 'desc' },
		select: {
			id: true,
			amountUsd: true,
			cartScreenshotUrl: true,
			noteToFulfiller: true,
			status: true,
			createdAt: true,
			project: { select: { id: true, name: true } }
		}
	});
	return rows.map((row) => ({
		id: row.id,
		amountUsd: Number(row.amountUsd),
		cartScreenshotUrl: row.cartScreenshotUrl,
		noteToFulfiller: row.noteToFulfiller,
		status: row.status,
		createdAt: row.createdAt,
		project: row.project
	}));
}

export async function createShopGrantRequest(input: {
	userId: number;
	type: 'merge' | 'cancel';
	grantLinks: string[];
	noteToFulfiller?: string | null;
}) {
	const prisma = getPrisma();
	const id = await nextRandomId(prisma, 'shop_grant_requests');
	return prisma.shopGrantRequest.create({
		data: {
			id,
			userId: input.userId,
			type: input.type,
			grantLinks: input.grantLinks,
			noteToFulfiller: input.noteToFulfiller?.trim() || null
		},
		select: { id: true }
	});
}

export async function loadShopGrantRequests(userId: number) {
	const rows = await getPrisma().shopGrantRequest.findMany({
		where: { userId },
		orderBy: { createdAt: 'desc' },
		select: {
			id: true,
			type: true,
			grantLinks: true,
			noteToFulfiller: true,
			noteFromFulfiller: true,
			status: true,
			createdAt: true,
			updatedAt: true,
			handledByUser: { select: { slackUsername: true, firstName: true, lastName: true } }
		}
	});
	return rows.map((row) => ({
		id: row.id,
		type: row.type,
		grantLinks: row.grantLinks,
		noteToFulfiller: row.noteToFulfiller,
		noteFromFulfiller: row.noteFromFulfiller,
		handledBy:
			row.handledByUser?.slackUsername ||
			[row.handledByUser?.firstName, row.handledByUser?.lastName]
				.filter(Boolean)
				.join(' ')
				.trim() ||
			null,
		status: row.status,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt
	}));
}

export interface OrderInput {
	userId: number;
	itemId: number;
	quantity: number;
	/** parts money only */
	projectId: number | null;
	/** physical items only */
	address: ShippingAddress | null;
	/** the variant's id. items with variants need one, items without cant have one */
	variant?: string | null;
	/** the ids of the add-ons they ticked */
	addons?: string[];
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
			select: { yswsEligible: true, country: true, shopRegion: true }
		});
		if (!user?.yswsEligible) throw new ShopProblem('not_eligible');

		const item = await tx.shopItem.findUnique({
			where: { id: input.itemId },
			select: {
				id: true,
				name: true,
				kind: true,
				minItemQty: true,
				maxItemQty: true,
				isActive: true,
				options: true,
				prices: { select: { region: true, priceRolls: true } }
			}
		});
		if (!item?.isActive) throw new ShopProblem('gone');
		const kind = itemKind(item.kind);
		// checked against the options the item has now. a pick that isnt there anymore means
		// their shop page is older than the last edit
		const picked = pickOptions(optionsOnSale(item), input.variant ?? null, input.addons ?? []);
		if (!picked) throw new ShopProblem('option_gone');
		const effectiveMaxQty = kind === 'physical' && item.maxItemQty === null ? 1 : item.maxItemQty;
		if (!quantityOk(input.quantity, effectiveMaxQty, item.minItemQty))
			throw new ShopProblem('bad_quantity');

		const address = kind === 'physical' ? input.address : null;
		if (kind === 'physical' && !address) throw new ShopProblem('no_address');
		// physical orders are priced by the destination shipping country, not an arbitrary shopRegion
		const region =
			kind === 'physical' && address
				? regionForCountry(address.country)
				: (user.shopRegion ?? regionForCountry(user.country));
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

		// the region's price plus the extras, times how many. toFixed keeps it exact cents
		const total = new Prisma.Decimal(orderTotal(Number(price), picked, input.quantity).toFixed(2));
		if (balance.lessThan(total)) throw new ShopProblem('not_enough');
		// a copy, so changing the item later doesnt change what this order says it was
		const chosen: ChosenOption[] = picked.map((option) => ({
			kind: option.kind,
			name: option.name,
			extraRolls: option.extraRolls
		}));

		// the catalog version the order was placed against. an item exists, so one does too
		const snapshot = await tx.shopSnapshot.findFirst({
			orderBy: { version: 'desc' },
			select: { id: true }
		});
		if (!snapshot) throw new ShopProblem('gone');

		const orderId = await nextRandomId(tx, 'shop_orders');
		const order = await tx.shopOrder.create({
			data: {
				id: orderId,
				userId: input.userId,
				shopItemId: item.id,
				shopSnapshotId: snapshot.id,
				region,
				quantity: input.quantity,
				totalRolls: total,
				status: 'pending',
				projectId,
				...(address ? { shippingAddress: { ...address } } : {}),
				...(chosen.length > 0 ? { options: chosen } : {})
			},
			select: { id: true }
		});
		await moveRolls(tx, {
			userId: input.userId,
			amount: total.negated(),
			type: 'shop_order',
			reason: `order #${order.id}: ${orderLabel(item.name, input.quantity, kind, chosen)}`,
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
				details: {
					item: item.name,
					quantity: input.quantity,
					totalRolls: Number(total),
					region,
					...(chosen.length > 0 ? { options: chosen } : {})
				}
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
			select: {
				orderKind: true,
				quantity: true,
				projectId: true,
				options: true,
				project: { select: { name: true } },
				shopItem: { select: { name: true, kind: true } }
			}
		});
		const itemName =
			updated.shopItem?.name ??
			(updated.project ? `hardware grant (${updated.project.name})` : 'hardware grant');
		const resolvedKind = updated.shopItem ? itemKind(updated.shopItem.kind) : ('grant' as const);
		await moveRolls(tx, {
			userId,
			amount: order.total_rolls,
			type: 'shop_refund',
			reason: `order #${orderId} cancelled by them: ${orderLabel(itemName, updated.quantity, resolvedKind, chosenOptions(updated.options))}`,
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
				details: { item: itemName, refund: Number(order.total_rolls) }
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
			orderKind: true,
			status: true,
			region: true,
			quantity: true,
			totalRolls: true,
			approvedAmountUsd: true,
			requestedAt: true,
			updatedAt: true,
			shippingAddress: true,
			cartScreenshotUrls: true,
			noteToFulfiller: true,
			trackingUrl: true,
			fulfillmentNotes: true,
			decisionReason: true,
			options: true,
			shopSnapshot: { select: { version: true } },
			shopItem: { select: { name: true, imageUrl: true, kind: true } },
			project: { select: { id: true, name: true } }
		}
	});
	return orders.map((order) => ({
		...order,
		totalRolls: Number(order.totalRolls),
		approvedAmountUsd: order.approvedAmountUsd ? Number(order.approvedAmountUsd) : null,
		shippingAddress: asAddress(order.shippingAddress),
		options: chosenOptions(order.options),
		shopItem: order.shopItem
			? { ...order.shopItem, kind: itemKind(order.shopItem.kind) }
			: {
					name: order.project ? `hardware grant · ${order.project.name}` : 'hardware grant',
					imageUrl: order.cartScreenshotUrls[0] ?? '',
					kind: 'grant' as const
				}
	}));
}

export async function loadMyOrder(userId: number, orderId: number) {
	const order = await getPrisma().shopOrder.findFirst({
		where: { id: orderId, userId },
		select: {
			id: true,
			orderKind: true,
			status: true,
			region: true,
			quantity: true,
			totalRolls: true,
			approvedAmountUsd: true,
			requestedAt: true,
			updatedAt: true,
			shippingAddress: true,
			cartScreenshotUrls: true,
			noteToFulfiller: true,
			trackingUrl: true,
			fulfillmentNotes: true,
			decisionReason: true,
			options: true,
			shopSnapshot: { select: { version: true } },
			shopItem: { select: { id: true, name: true, description: true, imageUrl: true, kind: true } },
			project: { select: { id: true, name: true } },
			handledByUser: { select: { slackUsername: true, firstName: true, lastName: true } }
		}
	});
	if (!order) return null;
	return {
		...order,
		totalRolls: Number(order.totalRolls),
		approvedAmountUsd: order.approvedAmountUsd ? Number(order.approvedAmountUsd) : null,
		shippingAddress: asAddress(order.shippingAddress),
		options: chosenOptions(order.options),
		shopItem: order.shopItem
			? { ...order.shopItem, kind: itemKind(order.shopItem.kind) }
			: {
					id: 0,
					name: order.project ? `hardware grant · ${order.project.name}` : 'hardware grant',
					description: order.noteToFulfiller ?? 'hardware grant request',
					imageUrl: order.cartScreenshotUrls[0] ?? '',
					kind: 'grant' as const
				}
	};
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
	orderKind: true,
	status: true,
	quantity: true,
	totalRolls: true,
	approvedAmountUsd: true,
	region: true,
	requestedAt: true,
	updatedAt: true,
	options: true,
	cartScreenshotUrls: true,
	noteToFulfiller: true,
	shopItem: { select: { id: true, name: true, kind: true, imageUrl: true } },
	user: {
		select: {
			id: true,
			firstName: true,
			lastName: true,
			slackId: true,
			slackUsername: true,
			slackAvatarUrl: true
		}
	},
	project: { select: { id: true, name: true, repoUrl: true } }
} satisfies Prisma.ShopOrderSelect;

type OrderListRow = Prisma.ShopOrderGetPayload<{ select: typeof orderListSelect }>;

function listRow(order: OrderListRow) {
	return {
		...order,
		totalRolls: Number(order.totalRolls),
		approvedAmountUsd: order.approvedAmountUsd ? Number(order.approvedAmountUsd) : null,
		options: chosenOptions(order.options),
		shopItem: order.shopItem
			? { ...order.shopItem, kind: itemKind(order.shopItem.kind) }
			: {
					id: 0,
					name: order.project ? `hardware grant · ${order.project.name}` : 'hardware grant',
					kind: 'grant' as const,
					imageUrl: order.cartScreenshotUrls[0] ?? ''
				}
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
			user: {
				select: {
					id: true,
					firstName: true,
					lastName: true,
					slackId: true,
					slackUsername: true,
					slackAvatarUrl: true,
					email: true,
					country: true
				}
			},
			shopItem: { select: { id: true, name: true, kind: true, imageUrl: true } }
		}
	});
	if (!order) return null;
	return {
		...order,
		totalRolls: Number(order.totalRolls),
		approvedAmountUsd: order.approvedAmountUsd ? Number(order.approvedAmountUsd) : null,
		shippingAddress: asAddress(order.shippingAddress),
		options: chosenOptions(order.options),
		shopItem: order.shopItem
			? { ...order.shopItem, kind: itemKind(order.shopItem.kind) }
			: {
					id: 0,
					name: order.project ? `hardware grant · ${order.project.name}` : 'hardware grant',
					kind: 'grant' as const,
					imageUrl: order.cartScreenshotUrls[0] ?? ''
				}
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
	/** the options they picked, so the dm says which one it was */
	options: ChosenOption[];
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
	input: { trackingUrl: string | null; note: string | null; approvedAmountUsd?: number | null }
): Promise<OrderChange> {
	return getPrisma().$transaction(async (tx) => {
		const locked = await lockForDecision(tx, orderId, staff);
		const requestedRolls = Number(locked.total_rolls);
		const approvedAmt =
			input.approvedAmountUsd !== undefined &&
			input.approvedAmountUsd !== null &&
			Number.isFinite(input.approvedAmountUsd) &&
			input.approvedAmountUsd > 0
				? Math.min(requestedRolls, Number(input.approvedAmountUsd.toFixed(2)))
				: null;

		const order = await tx.shopOrder.update({
			where: { id: orderId },
			data: {
				status: 'fulfilled',
				trackingUrl: input.trackingUrl,
				fulfillmentNotes: input.note,
				handledByUserId: staff.userId,
				...(approvedAmt !== null ? { approvedAmountUsd: new Prisma.Decimal(approvedAmt.toFixed(2)) } : {})
			},
			select: {
				orderKind: true,
				quantity: true,
				projectId: true,
				options: true,
				project: { select: { name: true } },
				shopItem: { select: { name: true, kind: true } },
				user: { select: { slackId: true } }
			}
		});

		let refunded: number | null = null;
		if (order.orderKind === 'hw_grant' && approvedAmt !== null && approvedAmt < requestedRolls) {
			const diff = new Prisma.Decimal((requestedRolls - approvedAmt).toFixed(2));
			refunded = Number(diff);
			await moveRolls(tx, {
				userId: locked.user_id,
				amount: diff,
				type: 'shop_refund',
				reason: `hardware grant #${orderId} approved at $${approvedAmt.toFixed(2)} (refunded $${Number(diff).toFixed(2)})`,
				orderId,
				actorType: 'staff',
				actorId: staff.slackId
			});
		}

		const itemName =
			order.shopItem?.name ??
			(order.project ? `hardware grant (${order.project.name})` : 'hardware grant');
		const resolvedKind = order.shopItem ? itemKind(order.shopItem.kind) : ('grant' as const);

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
					item: itemName,
					quantity: order.quantity,
					tracking: Boolean(input.trackingUrl),
					...(approvedAmt !== null ? { approvedAmountUsd: approvedAmt } : {})
				}
			},
			tx
		);
		return {
			orderId,
			status: 'fulfilled',
			slackId: order.user.slackId,
			itemName,
			kind: resolvedKind,
			quantity: order.quantity,
			options: chosenOptions(order.options),
			refund: refunded,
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
				options: true,
				project: { select: { name: true } },
				shopItem: { select: { name: true, kind: true } },
				user: { select: { slackId: true } }
			}
		});
		const itemName =
			order.shopItem?.name ??
			(order.project ? `hardware grant (${order.project.name})` : 'hardware grant');
		const resolvedKind = order.shopItem ? itemKind(order.shopItem.kind) : ('grant' as const);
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
					item: itemName,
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
			itemName,
			kind: resolvedKind,
			quantity: order.quantity,
			options: chosenOptions(order.options),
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
	minItemQty: true,
	maxItemQty: true,
	isActive: true,
	updatedAt: true,
	options: true,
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
		minItemQty: item.minItemQty,
		maxItemQty: item.maxItemQty,
		isActive: item.isActive,
		updatedAt: item.updatedAt,
		prices: pricesByRegion(item.prices),
		options: itemOptions(item.options),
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
			minItemQty: item.minItemQty,
			maxItemQty: item.maxItemQty,
			isActive: item.isActive,
			prices: pricesByRegion(item.prices),
			options: itemOptions(item.options)
		};
	}
	return {
		name: item.name,
		description: item.description,
		imageUrl: item.imageUrl,
		kind: item.kind,
		...(item.minItemQty !== undefined ? { minItemQty: item.minItemQty } : {}),
		...(item.maxItemQty !== undefined ? { maxItemQty: item.maxItemQty } : {}),
		isActive: item.isActive,
		prices: { ...item.prices },
		options: item.options.map((option) => ({ ...option }))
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
				...(fields.minItemQty !== undefined ? { minItemQty: fields.minItemQty } : {}),
				...(fields.maxItemQty !== undefined ? { maxItemQty: fields.maxItemQty } : {}),
				isActive: fields.isActive,
				options: fields.options,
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
		invalidateShopCatalogCache();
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
				...(after.minItemQty !== undefined ? { minItemQty: after.minItemQty } : {}),
				...(after.maxItemQty !== undefined ? { maxItemQty: after.maxItemQty } : {}),
				isActive: after.isActive,
				options: after.options
			}
		});
		await Promise.all(
			SHOP_REGIONS.map((region) =>
				tx.shopItemPrice.upsert({
					where: { shopItemId_region: { shopItemId: id, region } },
					create: { shopItemId: id, region, priceRolls: after.prices[region] },
					update: { priceRolls: after.prices[region] }
				})
			)
		);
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
	invalidateShopCatalogCache();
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
	invalidateShopCatalogCache();
}

/** removes an item when nobody has ordered it yet; existing orders block deletion */
export async function deleteItem(staff: Staff, id: number): Promise<void> {
	await getPrisma().$transaction(async (tx) => {
		const current = await tx.shopItem.findUnique({
			where: { id },
			select: { ...itemSelect, _count: { select: { orders: true } } }
		});
		if (!current) throw new ShopProblem('gone');
		if (current._count.orders > 0) throw new ShopProblem('has_orders');
		const before = itemState(current);
		await tx.shopItem.delete({ where: { id } });
		await addSnapshot(tx, staff, { change: 'delete', item: id, before });
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'shop',
				action: 'shop.item_delete',
				targetType: 'shop_item',
				targetId: String(id),
				details: { before }
			},
			tx
		);
	});
	invalidateShopCatalogCache();
}
