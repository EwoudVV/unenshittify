import { requireStaff } from '#lib/server/access.ts';
import { describeOrder } from '#lib/server/fulfillment.ts';
import { loadFulfillmentQueue } from '#lib/server/shop.ts';
import type { PageServerLoad } from './$types';

type QueueOrder = Awaited<ReturnType<typeof loadFulfillmentQueue>>['waiting'][number];

// the shopkeeper's queue (fulfillment and admins). everyone else gets a 404, like it isnt there
export const load: PageServerLoad = async ({ locals, url }) => {
	const { access } = await requireStaff(locals, 'fulfillment');
	const { waiting, done } = await loadFulfillmentQueue();

	const row = (order: QueueOrder) => ({
		id: order.id,
		status: order.status,
		requestedAt: order.requestedAt.toISOString(),
		who: `${order.user.firstName} ${order.user.lastName}`.trim(),
		what: describeOrder(order.shopItem.name, order.shopItem.kind, order.quantity),
		rolls: order.totalRolls,
		region: order.region,
		project: order.project
	});

	return {
		waiting: waiting.map(row),
		done: done.map(row),
		// the staff project page needs the quick check, so people with only fulfillment get the name
		projectLinks: access.quickCheck,
		decided: url.searchParams.get('done')
	};
};
