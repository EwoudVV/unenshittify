import { error } from '@sveltejs/kit';
import { subscribeUserEvents } from '#lib/server/events.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) error(401, 'Unauthorized');

	const encoder = new TextEncoder();
	let cleanup: (() => void) | undefined;

	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (chunk: string) => {
				try {
					controller.enqueue(encoder.encode(chunk));
				} catch {
					cleanup?.();
				}
			};

			send(': connected\n\n');
			const unsubscribe = subscribeUserEvents(user.id, (topic) => {
				send(`event: ${topic}\ndata: {}\n\n`);
			});
			const heartbeat = setInterval(() => {
				send(': ping\n\n');
			}, 25_000);
			heartbeat.unref?.();

			cleanup = () => {
				clearInterval(heartbeat);
				unsubscribe();
				try {
					controller.close();
				} catch {
					// already closed
				}
			};

			request.signal.addEventListener('abort', () => cleanup?.(), { once: true });
		},
		cancel() {
			cleanup?.();
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		}
	});
};
