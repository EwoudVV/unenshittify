import type { ShopOrderStatus, ShopRegion } from '@prisma/client';

/**
 * the shop bits that pages and the server share (docs/submissions.md, the shop section).
 * 1 roll is about $1. every item has a price per region, and no price for a region means it
 * cant be bought there. someone's region comes from the country in their address
 */

export const REGION_LABELS: Record<ShopRegion, string> = {
	us: 'united states',
	eu: 'eu',
	uk: 'uk',
	in: 'india',
	ca: 'canada',
	au: 'australia',
	row: 'everywhere else'
};

/** every region, in the order the editor and price lists show them */
export const SHOP_REGIONS = Object.keys(REGION_LABELS) as ShopRegion[];

// the country field is free text (the ship form asks "country"), so this knows the usual ways
// people write each one: english names, iso codes and the names in their own language
const COUNTRY_NAMES: Record<Exclude<ShopRegion, 'row'>, string[]> = {
	us: ['united states', 'united states of america', 'usa', 'us', 'america'],
	uk: [
		'united kingdom',
		'united kingdom of great britain and northern ireland',
		'uk',
		'gb',
		'great britain',
		'britain',
		'england',
		'scotland',
		'wales',
		'northern ireland'
	],
	ca: ['canada', 'ca'],
	au: ['australia', 'au'],
	in: ['india', 'in', 'bharat'],
	eu: [
		'austria',
		'at',
		'osterreich',
		'belgium',
		'be',
		'belgie',
		'belgique',
		'belgien',
		'bulgaria',
		'bg',
		'българия',
		'croatia',
		'hr',
		'hrvatska',
		'cyprus',
		'cy',
		'kypros',
		'czechia',
		'czech republic',
		'cz',
		'cesko',
		'ceska republika',
		'denmark',
		'dk',
		'danmark',
		'estonia',
		'ee',
		'eesti',
		'finland',
		'fi',
		'suomi',
		'france',
		'fr',
		'germany',
		'de',
		'deutschland',
		'greece',
		'gr',
		'el',
		'hellas',
		'ελλαδα',
		'hungary',
		'hu',
		'magyarorszag',
		'ireland',
		'republic of ireland',
		'ie',
		'eire',
		'italy',
		'it',
		'italia',
		'latvia',
		'lv',
		'latvija',
		'lithuania',
		'lt',
		'lietuva',
		'luxembourg',
		'lu',
		'luxemburg',
		'letzebuerg',
		'malta',
		'mt',
		'netherlands',
		'nl',
		'holland',
		'nederland',
		'poland',
		'pl',
		'polska',
		'portugal',
		'pt',
		'romania',
		'ro',
		'slovakia',
		'sk',
		'slovensko',
		'slovenia',
		'si',
		'slovenija',
		'spain',
		'es',
		'espana',
		'sweden',
		'se',
		'sverige'
	]
};

const COUNTRY_REGIONS = new Map<string, ShopRegion>(
	Object.entries(COUNTRY_NAMES).flatMap(([region, names]) =>
		names.map((name) => [name, region as ShopRegion] as const)
	)
);

/** "U.S.A." → "usa", "Österreich" → "osterreich", "The Netherlands" → "netherlands" */
function normalizeCountry(country: string): string {
	return country
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[.'’]/g, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
		.replace(/^the /, '');
}

/** which price region a country is in. anything not listed is "everywhere else" */
export function regionForCountry(country: string | null | undefined): ShopRegion {
	if (!country) return 'row';
	return COUNTRY_REGIONS.get(normalizeCountry(country)) ?? 'row';
}

// items

export const ITEM_KINDS = ['physical', 'grant', 'parts'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const KIND_LABELS: Record<ItemKind, string> = {
	physical: 'physical: bought and shipped by the shopkeeper, so it needs an address',
	grant: 'grant: sent on hcb, people pick how many',
	parts: 'parts money: 1 per $1, up to the approved bom of a hardware project'
};

/** what kind an item is. a row without one counts as physical */
export function itemKind(kind: string | null | undefined): ItemKind {
	return (ITEM_KINDS as readonly string[]).includes(kind ?? '') ? (kind as ItemKind) : 'physical';
}

/** the most of one grant in a single order. people can always order again */
export const MAX_GRANT_QUANTITY = 100;

/** whole numbers >= minItemQty (default 1), up to maxItemQty when set (null/undefined = unlimited) */
export function quantityOk(
	quantity: number,
	maxItemQty?: number | null,
	minItemQty?: number | null
): boolean {
	const min = Math.max(1, minItemQty ?? 1);
	if (!Number.isInteger(quantity) || quantity < min) return false;
	if (maxItemQty != null && quantity > maxItemQty) return false;
	return true;
}

/**
 * parts money left for a hardware project, in whole dollars: the approved bom total minus what
 * it already got (docs: "only turn what your bom needs")
 */
export function partsLeft(bomTotal: number | null, given: number): number {
	if (bomTotal === null || !(bomTotal > 0)) return 0;
	return Math.max(0, Math.floor(bomTotal - given));
}

// orders

/** where a physical order goes. the same fields the ship form asks for */
export type ShippingAddress = {
	line1: string;
	line2: string | null;
	city: string;
	stateProvince: string | null;
	zipCode: string | null;
	country: string;
};

export const ORDER_STATUS_LABELS: Record<ShopOrderStatus, string> = {
	pending: 'pending',
	approved: 'approved',
	fulfilled: 'fulfilled',
	cancelled: 'cancelled',
	rejected: 'rejected'
};

/** the kit badge variant for an order status, like shipStatusBadge for ships */
export function orderStatusBadge(
	status: ShopOrderStatus
): 'accent' | 'success' | 'danger' | 'neutral' {
	if (status === 'pending') return 'accent';
	if (status === 'approved' || status === 'fulfilled') return 'success';
	if (status === 'rejected') return 'danger';
	return 'neutral';
}

// rolls as the items editor takes them: up to 7 digits and 2 decimals
const ROLLS_TEXT = /^\d{1,7}(\.\d{1,2})?$/;

/** a price the items editor takes: rolls, up to 2 decimals, more than 0 */
export function isPrice(text: string): boolean {
	return ROLLS_TEXT.test(text) && Number(text) > 0;
}

/** what an option adds to the price. like a price, but 0 works too: a paperback costs no extra */
export function isExtraRolls(text: string): boolean {
	return ROLLS_TEXT.test(text);
}

/** "1 roll", "12 rolls", "12.5 rolls", the way the header writes them */
export function formatRolls(value: number): string {
	const rounded = Math.round(value * 100) / 100;
	return `${rounded} ${rounded === 1 ? 'roll' : 'rolls'}`;
}

// options

/**
 * a variant is one of a few they have to pick from (paperback or hardcover), an add-on is an
 * extra they can tick (a charging dock)
 */
export const OPTION_KINDS = ['variant', 'addon'] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];

/** the most variants an item can have, and the most add-ons */
export const MAX_OPTIONS = 10;
export const OPTION_NAME_MAX = 60;

/** 8 url-safe characters. the server makes one when an option is added and keeps it after that */
export const OPTION_ID = /^[A-Za-z0-9_-]{8}$/;

/**
 * one choice an item comes with. extraRolls goes on top of the price and is the same in every
 * region, since the region prices already cover shipping. a type, not an interface, so it can go
 * straight into json
 */
export type ItemOption = { id: string; kind: OptionKind; name: string; extraRolls: string };

/** what an order keeps of an option: a copy, so changing the item later doesnt change the order */
export type ChosenOption = { kind: OptionKind; name: string; extraRolls: string };

/** the items editor's field for one option row, like variant_0_name or addon_2_extra */
export function optionField(
	kind: OptionKind,
	index: number,
	part: 'id' | 'name' | 'extra'
): string {
	return `${kind}_${index}_${part}`;
}

/** one saved option without its id, or null when it doesnt look like one */
function chosenOption(value: unknown): ChosenOption | null {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
	const { kind, name, extraRolls } = value as Record<string, unknown>;
	if (!(OPTION_KINDS as readonly unknown[]).includes(kind)) return null;
	if (typeof name !== 'string' || !name.trim()) return null;
	if (typeof extraRolls !== 'string' || !isExtraRolls(extraRolls)) return null;
	return { kind: kind as OptionKind, name, extraRolls };
}

/**
 * the options saved on an item. the column is json, so anything that doesnt look like an option
 * (or has an id another one already has) gets left out instead of breaking the shop
 */
export function itemOptions(value: unknown): ItemOption[] {
	if (!Array.isArray(value)) return [];
	const options: ItemOption[] = [];
	for (const entry of value) {
		const option = chosenOption(entry);
		const id: unknown = option ? (entry as Record<string, unknown>).id : null;
		if (!option || typeof id !== 'string' || !OPTION_ID.test(id)) continue;
		if (options.some((other) => other.id === id)) continue;
		options.push({ id, ...option });
	}
	return options;
}

/** the options saved on an order, the same way. an order without any has null there */
export function chosenOptions(value: unknown): ChosenOption[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((entry) => chosenOption(entry) ?? []);
}

/**
 * the options an order picked, checked against what the item has now: one of its variants when
 * it has any (and none when it doesnt), and add-ons it has, each at most once. null when
 * something doesnt match, like an option that was removed after the shop page loaded
 */
export function pickOptions(
	options: readonly ItemOption[],
	variant: string | null,
	addons: readonly string[]
): ItemOption[] | null {
	const variants = options.filter((option) => option.kind === 'variant');
	const picked = variants.find((option) => option.id === variant);
	if (variants.length > 0 ? !picked : variant !== null) return null;
	// each add-on is found once at most, so an unknown or repeated id leaves this short
	const ticked = options.filter((option) => option.kind === 'addon' && addons.includes(option.id));
	if (ticked.length !== addons.length) return null;
	// the variant first, then the add-ons in the items order, so labels always read the same
	return [...(picked ? [picked] : []), ...ticked];
}

/** rolls in whole cents, so adding extras up never makes 0.1 + 0.2 into 0.30000000000000004 */
const cents = (rolls: number | string) => Math.round(Number(rolls) * 100);

/** one of it with the options picked: the region's price plus each option's extra rolls */
export function unitPrice(price: number, picked: readonly { extraRolls: string }[]): number {
	return (cents(price) + picked.reduce((sum, option) => sum + cents(option.extraRolls), 0)) / 100;
}

/** what an order costs: one with its options, times how many */
export function orderTotal(
	price: number,
	picked: readonly { extraRolls: string }[],
	quantity: number
): number {
	return (cents(unitPrice(price, picked)) * quantity) / 100;
}

/**
 * "pinetime", "laptop grant x3", "parts money ($40)": parts money counts dollars, not items.
 * a variant goes in brackets and add-ons after a plus: "a1 mini (combo) + spare nozzle"
 */
export function orderLabel(
	itemName: string,
	quantity: number,
	kind: ItemKind,
	options: readonly { kind: OptionKind; name: string }[] = []
): string {
	const variants = options.filter((option) => option.kind === 'variant');
	const name = [
		itemName,
		...(variants.length > 0 ? [`(${variants.map((option) => option.name).join(', ')})`] : []),
		...options.filter((option) => option.kind === 'addon').map((option) => `+ ${option.name}`)
	].join(' ');
	if (kind === 'parts') return `${name} ($${quantity})`;
	return quantity > 1 ? `${name} x${quantity}` : name;
}

/** why an order or a decision didnt go through */
export type ShopProblemReason =
	| 'not_eligible'
	| 'gone'
	| 'option_gone'
	| 'not_sold_here'
	| 'not_enough'
	| 'bad_quantity'
	| 'no_address'
	| 'no_project'
	| 'over_bom'
	| 'not_pending'
	| 'own'
	| 'shop_locked'
	| 'has_orders';

/** what the pages say for each problem */
export const SHOP_PROBLEMS: Record<ShopProblemReason, string> = {
	not_eligible:
		'only ysws eligible people can order. your account page shows what hack club auth says about you',
	gone: 'that isnt in the shop anymore',
	option_gone: 'that option changed, reload the shop and pick again',
	not_sold_here: 'that isnt sold in your region',
	not_enough: 'you dont have enough rolls for that',
	bad_quantity: 'that amount doesnt work for this item',
	no_address: 'add the address it should go to',
	no_project: 'pick one of your hardware projects with an approved design review',
	over_bom: 'thats more than whats left of that projects approved bom',
	not_pending: 'that order isnt waiting anymore',
	own: 'someone else on the team has to handle your own order',
	shop_locked:
		'ask in #unenshittify-help to unlock the shop after completing a build review along with your project url',
	has_orders: 'this item already has orders, so it cant be deleted. turn it off instead'
};
