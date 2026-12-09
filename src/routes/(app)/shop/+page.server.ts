import { fail, redirect } from '@sveltejs/kit';
import { getHcaConfig } from '#lib/server/auth/config.ts';
import { loadShop, parseOrderForm, placeOrder, ShopProblem } from '#lib/server/shop.ts';
import { SHOP_PROBLEMS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) return { shop: null, loginOpen: getHcaConfig() !== null };
	return { shop: await loadShop(locals.user.id), loginOpen: true };
};

// what the order form sends besides the item, so an order that didnt go through comes back
// the way they typed it
const TYPED = [
	'quantity',
	'projectId',
	'variant',
	'addressLine1',
	'addressLine2',
	'city',
	'stateProvince',
	'zipCode',
	'country'
] as const;

type Typed = Record<(typeof TYPED)[number], string>;

function typedValues(form: FormData): Typed {
	return Object.fromEntries(
		TYPED.map((name) => [name, String(form.get(name) ?? '').slice(0, 200)])
	) as Typed;
}

export const actions: Actions = {
	order: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/account');
		const form = await request.formData();
		const order = parseOrderForm(form);
		// the page shows this next to the item. address errors only mean something for physical
		// things, so the page only shows them there
		const failed = (problem: string) =>
			fail(400, {
				itemId: order.itemId,
				problem,
				addressErrors: order.addressErrors,
				values: typedValues(form),
				// they can tick more than one add-on, so those come back as a list
				addons: order.addons
			});

		if (order.itemId === null) return failed(SHOP_PROBLEMS.gone);
		if (order.quantity === null) return failed(SHOP_PROBLEMS.bad_quantity);

		let placed: { orderId: number };
		try {
			placed = await placeOrder({
				userId: locals.user.id,
				itemId: order.itemId,
				quantity: order.quantity,
				projectId: order.projectId,
				address: order.address,
				variant: order.variant,
				addons: order.addons
			});
		} catch (err) {
			if (err instanceof ShopProblem) return failed(SHOP_PROBLEMS[err.reason]);
			throw err;
		}
		redirect(303, `/shop/orders?placed=${placed.orderId}`);
	}
};
