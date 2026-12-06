import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { touchClaim } from '#lib/server/review.ts';
import type { RequestHandler } from './$types';

// the review page pings this every minute while its open, to keep the ship claimed
export const POST: RequestHandler = async ({ locals, params }) => {
	const { user } = await requireStaff(locals, 'quickCheck');
	const shipId = Number(params.ship);
	if (!Number.isSafeInteger(shipId) || shipId <= 0) return json({ ok: false }, { status: 404 });
	const kept = await touchClaim(shipId, user.id);
	return json({ ok: kept }, { status: kept ? 200 : 409 });
};
