import type { TicketStatus } from '@prisma/client';
import { json } from '@sveltejs/kit';
import { requireBackendAuth, serializeTicket } from '#lib/server/apiAuth.ts';
import { PrismaTicketStore } from '#lib/server/tickets/store.ts';
import type { RequestHandler } from './$types';

const tickets = new PrismaTicketStore();

export const GET: RequestHandler = async ({ request, url }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const rawStatus = url.searchParams.get('status');
	let status: TicketStatus | undefined;
	if (rawStatus !== null && rawStatus !== '') {
		if (rawStatus !== 'open' && rawStatus !== 'resolved') {
			return json({ error: "Invalid status. Expected 'open' or 'resolved'." }, { status: 400 });
		}
		status = rawStatus;
	}

	const limitParam = Number.parseInt(url.searchParams.get('limit') ?? '50', 10);
	const offsetParam = Number.parseInt(url.searchParams.get('offset') ?? '0', 10);
	const limit = Number.isFinite(limitParam) ? limitParam : 50;
	const offset = Number.isFinite(offsetParam) ? offsetParam : 0;

	const [rows, counts, leaderboard] = await Promise.all([
		tickets.list({ status, limit, offset }),
		tickets.counts(),
		tickets.leaderboard()
	]);

	return json({
		tickets: rows.map(serializeTicket),
		counts,
		leaderboard
	});
};
