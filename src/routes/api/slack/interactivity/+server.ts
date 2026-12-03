import { json } from '@sveltejs/kit';
import { handleTicketButtonAction, verifySlackSignature } from '#lib/server/tickets/runtime.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const rawBody = await request.text();
	const verified = verifySlackSignature(
		rawBody,
		request.headers.get('x-slack-request-timestamp'),
		request.headers.get('x-slack-signature')
	);
	if (!verified) {
		return json({ error: 'Invalid Slack signature' }, { status: 401 });
	}

	const form = new URLSearchParams(rawBody);
	const rawPayload = form.get('payload');
	if (!rawPayload) {
		return new Response(null, { status: 200 });
	}

	const payload = JSON.parse(rawPayload) as {
		type?: string;
		user?: { id?: string };
		actions?: Array<{ action_id?: string; value?: string }>;
	};

	if (payload.type === 'block_actions') {
		const action = payload.actions?.[0];
		const actorSlackId = payload.user?.id;
		if (action?.action_id && actorSlackId) {
			void handleTicketButtonAction({
				actionId: action.action_id,
				value: action.value,
				actorSlackId
			}).catch((err) => {
				console.error('Slack interactivity handler error:', err);
			});
		}
	}

	return new Response(null, { status: 200 });
};
