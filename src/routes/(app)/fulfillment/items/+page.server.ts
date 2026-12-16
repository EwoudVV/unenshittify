import { fail, redirect } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { idFrom, shopkeeper } from '#lib/server/fulfillment.ts';
import { deleteItem, loadItemsForStaff, setItemActive, ShopProblem } from '#lib/server/shop.ts';
import { SHOP_PROBLEMS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

// every item in the shop, on ones first. fulfillment and admins only, everyone else gets a 404
export const load: PageServerLoad = async ({ locals, url }) => {
	await requireStaff(locals, 'fulfillment');
	return {
		items: await loadItemsForStaff(),
		// what the item form sends people back here with
		done: url.searchParams.get('done')
	};
};

export const actions: Actions = {
	// turning items on and off is how the weekly drops work
	toggle: async ({ locals, request }) => {
		const staff = await shopkeeper(locals);
		const form = await request.formData();
		const id = idFrom(form.get('id'));
		const turn = form.get('turn');
		if (turn !== 'on' && turn !== 'off') return fail(400, { id, problem: 'pick on or off' });
		try {
			await setItemActive(staff, id, turn === 'on');
		} catch (err) {
			if (err instanceof ShopProblem) return fail(409, { id, problem: SHOP_PROBLEMS[err.reason] });
			throw err;
		}
		return { id, turned: turn };
	},
	delete: async ({ locals, request }) => {
		const staff = await shopkeeper(locals);
		const form = await request.formData();
		const id = idFrom(form.get('id'));
		try {
			await deleteItem(staff, id);
		} catch (err) {
			if (err instanceof ShopProblem) return fail(409, { id, problem: SHOP_PROBLEMS[err.reason] });
			throw err;
		}
		redirect(303, '/fulfillment/items?done=deleted');
	}
};
