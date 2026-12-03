import { json } from '@sveltejs/kit';
import {
	handleSlackMessageEvent,
	verifySlackSignature,
	type SlackMessageEventPayload
} from '#lib/server/tickets/runtime.ts';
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

	const payload = JSON.parse(rawBody) as {
		type?: string;
		challenge?: string;
		event_id?: string;
		event?: SlackMessageEventPayload;
	};

	if (payload.type === 'url_verification') {
		return json({ challenge: payload.challenge });
	}

	if (payload.type === 'event_callback' && payload.event) {
		void handleSlackMessageEvent(payload.event, payload.event_id).catch((err) => {
			console.error('Slack event handler error:', err);
		});
	}

	return new Response(null, { status: 200 });
};
