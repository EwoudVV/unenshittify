import { error, fail, redirect } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { idFrom, itemValues, readItemForm, shopkeeper } from '#lib/server/fulfillment.ts';
import { loadItemForStaff, ShopProblem, updateItem } from '#lib/server/shop.ts';
import { SHOP_PROBLEMS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

// changing an item. fulfillment and admins only, everyone else gets a 404
export const load: PageServerLoad = async ({ locals, params }) => {
	await requireStaff(locals, 'fulfillment');
	const item = await loadItemForStaff(idFrom(params.id));
	if (!item) error(404, 'Not found');
	return {
		item: { id: item.id, name: item.name, imageUrl: item.imageUrl, orders: item.orders },
		values: itemValues(item)
	};
};

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const staff = await shopkeeper(locals);
		const id = idFrom(params.id);
		// checked before the picture uploads, so a wrong id leaves nothing on the cdn
		if (!(await loadItemForStaff(id))) error(404, 'Not found');

		// no new picture keeps the old one
		const read = await readItemForm(await request.formData(), 'optional');
		if (!read.ok) return fail(400, { values: read.values, errors: read.errors });
		try {
			await updateItem(staff, id, read.fields);
		} catch (err) {
			if (err instanceof ShopProblem) {
				return fail(409, { values: itemValues(read.fields), problem: SHOP_PROBLEMS[err.reason] });
			}
			throw err;
		}
		redirect(303, '/fulfillment/items?done=saved');
	}
};
