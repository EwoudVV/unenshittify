import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { requireBackendAuth, serializeTicket } from '#lib/server/apiAuth.ts';
import { getTicketService } from '#lib/server/tickets/runtime.ts';
import type { RequestHandler } from './$types';

const actionBodySchema = z
	.object({
		// a slack user id: it ends up inside a <@...> mention
		actorSlackId: z
			.string()
			.trim()
			.regex(/^[UW][A-Z0-9]+$/, 'actorSlackId must be a Slack user ID')
			.optional(),
		actorName: z.string().trim().min(1).optional()
	})
	.optional()
	.default({});

export const POST: RequestHandler = async ({ request, params }) => {
	const denied = requireBackendAuth(request);
	if (denied) return denied;

	const id = Number.parseInt(params.id, 10);
	if (!Number.isFinite(id)) {
		return json({ error: 'Invalid ticket ID' }, { status: 400 });
	}

	const rawBody = await request.json().catch(() => ({}));
	const parsed = actionBodySchema.safeParse(rawBody);
	if (!parsed.success) {
		return json({ error: parsed.error.issues[0]?.message ?? 'Invalid body' }, { status: 400 });
	}

	const result = await getTicketService().resolveTicket({
		ticketId: id,
		actorSlackId: parsed.data.actorSlackId ?? null,
		actorName: parsed.data.actorName ?? null
	});

	if (!result.ok) {
		return json({ error: 'Ticket not found' }, { status: 404 });
	}

	return json({
		ticket: serializeTicket(result.ticket),
		changed: result.changed
	});
};
