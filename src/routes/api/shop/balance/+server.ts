import { json } from '@sveltejs/kit';
import { getPrisma } from '#lib/server/prisma.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	if (!locals.user) {
		return json({ error: 'unauthorized' }, { status: 401 });
	}
	const row = await getPrisma().rollBalance.findUnique({
		where: { userId: locals.user.id },
		select: { balance: true }
	});
	return json({ rolls: row ? Number(row.balance) : 0 });
};
