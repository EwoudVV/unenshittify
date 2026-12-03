import crypto from 'node:crypto';
import type { Ticket } from '@prisma/client';
import { json } from '@sveltejs/kit';
import { BACKEND_API_KEY, SLACK_WORKSPACE_URL } from '$app/env/private';
import { buildSlackThreadUrl } from './tickets/blocks.ts';

const MIN_API_KEY_LENGTH = 32;
// the placeholder in .env.example
const EXAMPLE_API_KEY = 'change-me-to-a-long-random-secret';

function sha256(value: string): Buffer {
	return crypto.createHash('sha256').update(value, 'utf8').digest();
}

// both digests are 32 bytes, so the comparison doesn't leak the key's length
function timingSafeMatch(provided: string, expected: string): boolean {
	return crypto.timingSafeEqual(sha256(provided), sha256(expected));
}

/**
 * Verifies BACKEND_API_KEY (fail-closed if unset, shorter than 32 characters,
 * or still the .env.example placeholder).
 * Returns a 503/401 Response if invalid, or null if authorized.
 */
export function requireBackendAuth(request: Request): Response | null {
	if (!BACKEND_API_KEY) {
		return json({ error: 'BACKEND_API_KEY is not configured' }, { status: 503 });
	}
	if (BACKEND_API_KEY.length < MIN_API_KEY_LENGTH || BACKEND_API_KEY === EXAMPLE_API_KEY) {
		return json(
			{ error: 'BACKEND_API_KEY must be at least 32 characters and not the example value' },
			{ status: 503 }
		);
	}

	const authHeader = request.headers.get('authorization') ?? '';
	const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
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
