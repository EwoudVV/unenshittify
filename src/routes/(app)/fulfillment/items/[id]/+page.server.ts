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

	const dayBuckets = new Map<string, { orders: number; units: number; rolls: number }>();
	for (let i = 0; i < ACTIVITY_DAYS; i++) {
		const d = new Date(startUtc.getTime() + i * 86_400_000);
		dayBuckets.set(d.toISOString().slice(0, 10), { orders: 0, units: 0, rolls: 0 });
	}

	let totalOrders = 0;
	let totalUnits = 0;
	let totalRolls = 0;
	let uniqueBuyers = 0;

	if (prisma.shopOrder) {
		const [totalsRows, dailyRows] = await Promise.all([
			prisma.$queryRaw<
				Array<{
					orders: bigint | number;
					buyers: bigint | number;
					units: bigint | number;
					rolls: number | string;
				}>
			>`
				SELECT
					COUNT(*)::bigint AS orders,
					COUNT(DISTINCT user_id)::bigint AS buyers,
					COALESCE(SUM(quantity), 0)::bigint AS units,
					COALESCE(SUM(total_rolls), 0)::double precision AS rolls
				FROM shop_orders
				WHERE shop_item_id = ${id}
					AND status NOT IN ('cancelled', 'rejected')
			`,
			prisma.$queryRaw<
				Array<{
					day: Date | string;
					orders: bigint | number;
					units: bigint | number;
					rolls: number | string;
				}>
			>`
				SELECT
					date_trunc('day', requested_at AT TIME ZONE 'UTC') AS day,
					COUNT(*)::bigint AS orders,
					COALESCE(SUM(quantity), 0)::bigint AS units,
					COALESCE(SUM(total_rolls), 0)::double precision AS rolls
				FROM shop_orders
				WHERE shop_item_id = ${id}
					AND status NOT IN ('cancelled', 'rejected')
					AND requested_at >= ${startUtc}
				GROUP BY 1
			`
		]);
		const totals = totalsRows[0];
		totalOrders = Number(totals?.orders ?? 0);
		uniqueBuyers = Number(totals?.buyers ?? 0);
		totalUnits = Number(totals?.units ?? 0);
		const rawTotalRolls = Number(totals?.rolls ?? 0);
		totalRolls = Number.isFinite(rawTotalRolls) ? rawTotalRolls : 0;

		for (const row of dailyRows) {
			const iso = row.day instanceof Date ? row.day.toISOString() : String(row.day);
			const bucket = dayBuckets.get(iso.slice(0, 10));
			if (bucket) {
				bucket.orders = Number(row.orders);
				bucket.units = Number(row.units);
				const rolls = Number(row.rolls);
				bucket.rolls = Number.isFinite(rolls) ? rolls : 0;
			}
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
			uniqueBuyers,
			totalOrders,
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
