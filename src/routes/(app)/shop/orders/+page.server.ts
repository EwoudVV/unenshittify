import { fail, redirect } from '@sveltejs/kit';
import { getHcaConfig } from '#lib/server/auth/config.ts';
import { parsePgIntId } from '#lib/server/randomId.ts';
import { cancelOwnOrder, loadMyOrders, ShopProblem } from '#lib/server/shop.ts';
import { orderLabel, SHOP_PROBLEMS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

/** a tracking link only becomes a link if it is a web address */
function webLink(url: string | null): string | null {
	return url && /^https?:\/\//i.test(url) ? url : null;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) return { orders: null, loginOpen: getHcaConfig() !== null };

	const orders = await loadMyOrders(locals.user.id);
	return {
		orders: orders.map((order) => ({
			id: order.id,
			status: order.status,
			// "pinetime + charging dock", the same label the shopkeeper and wipey use
			what: orderLabel(order.shopItem.name, order.quantity, order.shopItem.kind, order.options),
			quantity: order.quantity,
			totalRolls: order.totalRolls,
			requestedAt: order.requestedAt.toISOString(),
			item: order.shopItem,
			// parts money only
			project: order.project,
			// physical things only. the city and country are enough here, the street stays off the page
			shipsTo: order.shippingAddress
				? { city: order.shippingAddress.city, country: order.shippingAddress.country }
				: null,
			trackingUrl: webLink(order.trackingUrl),
			note: order.fulfillmentNotes,
			reason: order.decisionReason,
			...('shopSnapshot' in order && order.shopSnapshot
				? {
						snapshotVersion: order.shopSnapshot.version,
						region: order.region,
						updatedAt: order.updatedAt.toISOString()
					}
				: {})
		})),
		loginOpen: true,
		// the shop sends people here right after they order
		placed: url.searchParams.has('placed')
	};
};

export const actions: Actions = {
	cancel: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/account');
		const raw = String((await request.formData()).get('orderId') ?? '');
		const orderId = parsePgIntId(raw);
		if (orderId === null) return fail(400, { orderId, problem: SHOP_PROBLEMS.gone });
		try {
			await cancelOwnOrder(locals.user.id, orderId);
		} catch (err) {
			if (err instanceof ShopProblem) {
				return fail(400, { orderId, problem: SHOP_PROBLEMS[err.reason] });
			}
			throw err;
		}
		return { orderId, cancelled: true };
	}
};
