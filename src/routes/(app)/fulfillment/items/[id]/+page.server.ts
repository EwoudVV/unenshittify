import { error, fail, redirect } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { idFrom, itemValues, readItemForm, shopkeeper } from '#lib/server/fulfillment.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { loadItemForStaff, ShopProblem, updateItem } from '#lib/server/shop.ts';
import { SHOP_PROBLEMS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

const ACTIVITY_DAYS = 14;

// changing an item. fulfillment and admins only, everyone else gets a 404
export const load: PageServerLoad = async ({ locals, params }) => {
	await requireStaff(locals, 'fulfillment');
	const id = idFrom(params.id);
	const item = await loadItemForStaff(id);
	if (!item) error(404, 'Not found');

	const prisma = getPrisma();
	const now = new Date();
	const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
	const startUtc = new Date(todayUtc.getTime() - (ACTIVITY_DAYS - 1) * 86_400_000);

	const orders = prisma.shopOrder
		? await prisma.shopOrder.findMany({
				where: {
					shopItemId: id,
					status: { notIn: ['cancelled', 'rejected'] }
				},
				select: {
					userId: true,
					quantity: true,
					totalRolls: true,
					requestedAt: true
				}
			})
		: [];

	const dayBuckets = new Map<string, { orders: number; units: number; rolls: number }>();
	for (let i = 0; i < ACTIVITY_DAYS; i++) {
		const d = new Date(startUtc.getTime() + i * 86_400_000);
		dayBuckets.set(d.toISOString().slice(0, 10), { orders: 0, units: 0, rolls: 0 });
	}

	const buyers = new Set<number>();
	let totalUnits = 0;
	let totalRolls = 0;

	for (const order of orders) {
		buyers.add(order.userId);
		totalUnits += order.quantity;
		const rolls = Number(order.totalRolls);
		totalRolls += Number.isFinite(rolls) ? rolls : 0;

		const key = order.requestedAt.toISOString().slice(0, 10);
		const bucket = dayBuckets.get(key);
		if (bucket) {
			bucket.orders += 1;
			bucket.units += order.quantity;
			bucket.rolls += Number.isFinite(rolls) ? rolls : 0;
		}
	}

	const days = Array.from(dayBuckets.entries()).map(([date, stats]) => {
		const d = new Date(`${date}T00:00:00Z`);
		return {
			date,
			label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
			...stats
		};
	});

	return {
		item: {
			id: item.id,
			name: item.name,
			imageUrl: item.imageUrl,
			orders: item.orders,
			minItemQty: item.minItemQty ?? 1,
			maxItemQty: item.maxItemQty ?? null
		},
		values: itemValues(item),
		activity: {
			uniqueBuyers: buyers.size,
			totalOrders: orders.length,
			totalUnits,
			totalRolls,
			days
		}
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
