import { CDN_API_KEY, CDN_URL } from '$app/env/private';
import { error } from '@sveltejs/kit';
import { OPTION_KINDS, optionField, SHOP_REGIONS } from '../shop.ts';
import { requireStaff } from './access.ts';
import { uploadScreenshot } from './cdn.ts';
import { parsePgIntId } from './randomId.ts';
import { type ItemFields, parseItemForm, type Staff } from './shop.ts';

/**
 * what the shopkeeper pages (/fulfillment) share: who is deciding, ids from the url, and the
 * items editor form with its picture. shop.ts does the rest
 */

/** the shopkeeper as shop.ts wants them. anyone without fulfillment or admin gets a 404 */
export async function shopkeeper(locals: App.Locals): Promise<Staff> {
	const { user } = await requireStaff(locals, 'fulfillment');
	// roles are looked up by slack id, so staff always have one. this is only in case
	if (!user.slackId) error(404, 'Not found');
	return { userId: user.id, slackId: user.slackId };
}

/** an order or item id from the url or a form. anything else is a 404 */
export function idFrom(raw: FormDataEntryValue | string | null): number {
	const id = parsePgIntId(raw);
	if (id === null) error(404, 'Not found');
	return id;
}

const cdnKey = () => CDN_API_KEY ?? process.env.CDN_API_KEY;

/** pictures go to the hack club cdn, so without its key no item can get one */
export function uploadsOpen(): boolean {
	return Boolean(cdnKey());
}

/** an item as the editor form shows it, so the form can start from it or come back with it */
export function itemValues(item: ItemFields): Record<string, string> {
	const values: Record<string, string> = {
		name: item.name,
		description: item.description,
		kind: item.kind,
		isActive: item.isActive ? 'on' : ''
	};
	if (item.minItemQty != null && item.minItemQty !== 1) values.minItemQty = String(item.minItemQty);
	if (item.maxItemQty != null) values.maxItemQty = String(item.maxItemQty);
	for (const region of SHOP_REGIONS) {
		const price = item.prices[region];
		values[`price_${region}`] = price === null ? '' : String(price);
	}
	// one row per option, numbered within its list. the id goes back in a hidden field
	for (const kind of OPTION_KINDS) {
		item.options
			.filter((option) => option.kind === kind)
			.forEach((option, index) => {
				values[optionField(kind, index, 'id')] = option.id;
				values[optionField(kind, index, 'name')] = option.name;
				values[optionField(kind, index, 'extra')] = option.extraRolls;
			});
	}
	return values;
}

const PICTURE_PROBLEMS = {
	not_image: 'the picture has to be a png, jpg or webp, and not animated',
	too_big: 'the picture has to be under 8 mb',
	not_set_up: 'picture uploads arent set up yet. ask an admin',
	quota: 'the picture upload is full right now. tell an admin',
	failed: 'the picture upload didnt work. try again in a bit'
} as const;

export type ItemFormRead<ImageUrl> =
	| { ok: true; fields: ItemFields & { imageUrl: ImageUrl } }
	| { ok: false; values: Record<string, string>; errors: Record<string, string> };

/**
 * the items editor form and its picture (a file field named "picture"). a new item needs a
 * picture, an edit without one keeps the old picture (imageUrl null). the picture only uploads
 * once everything else is fine, so a typo doesnt leave files on the cdn
 */
export async function readItemForm(
	form: FormData,
	picture: 'required'
): Promise<ItemFormRead<string>>;
export async function readItemForm(
	form: FormData,
	picture: 'optional'
): Promise<ItemFormRead<string | null>>;
export async function readItemForm(
	form: FormData,
	picture: 'required' | 'optional'
): Promise<ItemFormRead<string | null>> {
	const parsed = parseItemForm(form);
	const raw = form.get('picture');
	const file = raw instanceof File && raw.size > 0 ? raw : null;

	const values = parsed.ok ? itemValues(parsed.data) : parsed.values;
	const errors: Record<string, string> = parsed.ok ? {} : { ...parsed.errors };
	if (!file && picture === 'required') errors.picture = 'add a picture';
	if (!parsed.ok || Object.keys(errors).length > 0) return { ok: false, values, errors };

	if (!file) return { ok: true, fields: { ...parsed.data, imageUrl: null } };
	const uploaded = await uploadScreenshot(file, {
		apiKey: cdnKey(),
		baseUrl: CDN_URL ?? process.env.CDN_URL
	});
	if (!uploaded.ok) {
		return { ok: false, values, errors: { picture: PICTURE_PROBLEMS[uploaded.reason] } };
	}
	return { ok: true, fields: { ...parsed.data, imageUrl: uploaded.url } };
}
