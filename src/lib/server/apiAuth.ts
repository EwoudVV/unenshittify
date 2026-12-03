import crypto from 'node:crypto';
import type { Ticket } from '@prisma/client';
import { json } from '@sveltejs/kit';
import { BACKEND_API_KEY, SLACK_WORKSPACE_URL } from '$app/env/private';
import { buildSlackThreadUrl } from './tickets/blocks.ts';

function timingSafeMatch(provided: string, expected: string): boolean {
	const a = Buffer.from(provided, 'utf8');
	const b = Buffer.from(expected, 'utf8');
	if (a.length !== b.length) return false;
	return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies BACKEND_API_KEY (fail-closed if unset).
 * Returns a 503/401 Response if invalid, or null if authorized.
 */
export function requireBackendAuth(request: Request): Response | null {
	if (!BACKEND_API_KEY) {
		return json({ error: 'BACKEND_API_KEY is not configured' }, { status: 503 });
	}

	const authHeader = request.headers.get('authorization') ?? '';
	const bearer = authHeader.startsWith('Bearer ')
		? authHeader.slice('Bearer '.length).trim()
		: '';
	const apiKey = (request.headers.get('x-api-key') ?? '').trim();
	const provided = bearer || apiKey;

	if (!provided || !timingSafeMatch(provided, BACKEND_API_KEY)) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}
	return null;
}

export function serializeTicket(ticket: Ticket) {
	return {
		...ticket,
		slackThreadUrl: buildSlackThreadUrl(SLACK_WORKSPACE_URL, ticket.channelId, ticket.threadTs),
		ticketsChannelUrl: buildSlackThreadUrl(
			SLACK_WORKSPACE_URL,
			ticket.ticketsChannelId,
			ticket.ticketsMessageTs
		)
	};
}
