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

/** physical items are one at a time, grants 1 to 100, parts money is checked against the bom */
export function quantityOk(kind: ItemKind, quantity: number): boolean {
	if (!Number.isInteger(quantity) || quantity < 1) return false;
	if (kind === 'physical') return quantity === 1;
	if (kind === 'grant') return quantity <= MAX_GRANT_QUANTITY;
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
	pending: 'waiting',
	fulfilled: 'sent',
	cancelled: 'cancelled',
	rejected: 'rejected'
};

/** the kit badge variant for an order status, like shipStatusBadge for ships */
export function orderStatusBadge(
	status: ShopOrderStatus
): 'accent' | 'success' | 'danger' | 'neutral' {
	if (status === 'pending') return 'accent';
	if (status === 'fulfilled') return 'success';
	if (status === 'rejected') return 'danger';
	return 'neutral';
}

/** a price the items editor takes: rolls, up to 2 decimals, more than 0 */
export function isPrice(text: string): boolean {
	return /^\d{1,7}(\.\d{1,2})?$/.test(text) && Number(text) > 0;
}

/** "1 roll", "12 rolls", "12.5 rolls", the way the header writes them */
export function formatRolls(value: number): string {
	const rounded = Math.round(value * 100) / 100;
	return `${rounded} ${rounded === 1 ? 'roll' : 'rolls'}`;
}

/** "pinetime", "laptop grant x3", "parts money ($40)": parts money counts dollars, not items */
export function orderLabel(itemName: string, quantity: number, kind: ItemKind): string {
	if (kind === 'parts') return `${itemName} ($${quantity})`;
	return quantity > 1 ? `${itemName} x${quantity}` : itemName;
}

/** why an order or a decision didnt go through */
export type ShopProblemReason =
	| 'not_eligible'
	| 'gone'
	| 'not_sold_here'
	| 'not_enough'
	| 'bad_quantity'
	| 'no_address'
	| 'no_project'
	| 'over_bom'
	| 'not_pending'
	| 'own';

/** what the pages say for each problem */
export const SHOP_PROBLEMS: Record<ShopProblemReason, string> = {
	not_eligible:
		'only ysws eligible people can order. your account page shows what hack club auth says about you',
	gone: 'that isnt in the shop anymore',
	not_sold_here: 'that isnt sold in your region',
	not_enough: 'you dont have enough rolls for that',
	bad_quantity: 'that amount doesnt work for this item',
	no_address: 'add the address it should go to',
	no_project: 'pick one of your hardware projects with an approved design review',
	over_bom: 'thats more than whats left of that projects approved bom',
	not_pending: 'that order isnt waiting anymore',
	own: 'someone else on the team has to handle your own order'
};
