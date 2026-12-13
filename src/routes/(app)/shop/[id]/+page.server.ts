import { error, fail, redirect } from '@sveltejs/kit';
import { loadShop, parseOrderForm, placeOrder, ShopProblem } from '#lib/server/shop.ts';
import { SHOP_PROBLEMS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(303, '/shop');

	const itemId = Number(params.id);
	if (!Number.isInteger(itemId) || itemId <= 0) {
		error(404, 'item not found');
	}

	const shop = await loadShop(locals.user.id);
	const item = shop.items.find((entry) => entry.id === itemId);
	if (!item) {
		error(404, 'item not found');
	}

	return { shop, item };
};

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
		const failed = (problem: string) =>
			fail(400, {
				itemId: order.itemId,
				problem,
				addressErrors: order.addressErrors,
				values: typedValues(form),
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
