import { error, fail, redirect } from '@sveltejs/kit';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import { cancelOwnOrder, loadMyOrder, ShopProblem } from '#lib/server/shop.ts';
import { orderLabel, SHOP_PROBLEMS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

function webLink(url: string | null): string | null {
	return url && /^https?:\/\//i.test(url) ? url : null;
}

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(303, '/shop/orders');

	const orderId = Number(params.id);
	if (!Number.isInteger(orderId) || orderId <= 0) {
		error(404, 'order not found');
	}

	const order = await loadMyOrder(locals.user.id, orderId);
	if (!order) {
		error(404, 'order not found');
	}

	const emojis = order.fulfillmentNotes
		? await resolveMarkdownEmojis(order.fulfillmentNotes)
		: {};

	return {
		emojis,
		order: {
			id: order.id,
			status: order.status,
			region: order.region,
			what: orderLabel(order.shopItem.name, order.quantity, order.shopItem.kind, order.options),
			quantity: order.quantity,
			totalRolls: Math.round(order.totalRolls),
			requestedAt: order.requestedAt.toISOString(),
			updatedAt: order.updatedAt.toISOString(),
			snapshotVersion: order.shopSnapshot.version,
			item: order.shopItem,
			options: order.options,
			project: order.project,
			shipsTo: order.shippingAddress,
			trackingUrl: webLink(order.trackingUrl),
			note: order.fulfillmentNotes,
			handledBy:
				order.handledByUser?.slackUsername ||
				[order.handledByUser?.firstName, order.handledByUser?.lastName]
					.filter(Boolean)
					.join(' ')
					.trim() ||
				null,
			reason: order.decisionReason
		}
	};
};

export const actions: Actions = {
	cancel: async ({ locals, params }) => {
		if (!locals.user) redirect(303, '/account');
		const orderId = Number(params.id);
		if (!Number.isInteger(orderId) || orderId <= 0) {
			return fail(400, { problem: SHOP_PROBLEMS.gone });
		}
		try {
			await cancelOwnOrder(locals.user.id, orderId);
		} catch (err) {
			if (err instanceof ShopProblem) {
				return fail(400, { problem: SHOP_PROBLEMS[err.reason] });
			}
			throw err;
		}
		return { cancelled: true };
	}
};
