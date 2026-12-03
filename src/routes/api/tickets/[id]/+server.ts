import { json } from '@sveltejs/kit';
import { requireBackendAuth, serializeTicket } from '#lib/server/apiAuth.ts';
import { getTicketService } from '#lib/server/tickets/runtime.ts';
import { PrismaTicketStore } from '#lib/server/tickets/store.ts';
import type { RequestHandler } from './$types';

const tickets = new PrismaTicketStore();

export const GET: RequestHandler = async ({ request, params }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const id = Number.parseInt(params.id, 10);
	if (!Number.isFinite(id)) {
		return json({ error: 'Invalid ticket ID' }, { status: 400 });
	}

	const ticket = await tickets.findById(id);
	if (!ticket) {
		return json({ error: 'Ticket not found' }, { status: 404 });
	}

	const messages = await getTicketService().fetchThreadMessages(ticket);
	return json({
		ticket: serializeTicket(ticket),
		messages
	});
};

export const DELETE: RequestHandler = async ({ request, params }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const id = Number.parseInt(params.id, 10);
	if (!Number.isFinite(id)) {
		return json({ error: 'Invalid ticket ID' }, { status: 400 });
	}

	const deleted = await tickets.deleteById(id);
	if (!deleted) {
		return json({ error: 'Ticket not found' }, { status: 404 });
	}

	return json({ ok: true });
};
