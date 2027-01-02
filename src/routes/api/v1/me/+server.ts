import { json } from '@sveltejs/kit';
import { getPrisma } from '#lib/server/prisma.ts';
import { requireApiUser } from '#lib/server/publicApi.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, setHeaders }) => {
	const auth = await requireApiUser(request);
	if (!auth.ok) return auth.response;

	const prisma = getPrisma();
	const [balance, projectCount, shipCount, orderCount] = await Promise.all([
		prisma.rollBalance.findUnique({ where: { userId: auth.user.id }, select: { balance: true } }),
		prisma.project.count({ where: { userId: auth.user.id, deletedAt: null } }),
		prisma.ship.count({ where: { project: { userId: auth.user.id, deletedAt: null } } }),
		prisma.shopOrder.count({ where: { userId: auth.user.id } })
	]);

	setHeaders({ 'cache-control': 'private, no-store' });
	return json({
		id: auth.user.id,
		firstName: auth.user.firstName,
		lastName: auth.user.lastName,
		slackUsername: auth.user.slackUsername,
		rolls: balance ? Number(balance.balance) : 0,
		counts: {
			projects: projectCount,
			ships: shipCount,
			orders: orderCount
		},
		roles: {
			support: auth.access.quickCheck,
			review: auth.access.review,
			fulfillment: auth.access.fulfillment,
			admin: auth.access.admin
		}
	});
};
