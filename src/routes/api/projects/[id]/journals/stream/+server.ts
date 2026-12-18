import { error } from '@sveltejs/kit';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { parsePgIntId } from '#lib/server/randomId.ts';
import type { RequestHandler } from './$types';

const CHUNK_SIZE = 5;

export const GET: RequestHandler = async ({ locals, params, url, request }) => {
	if (!locals.user) error(401, 'Unauthorized');

	const projectId = parsePgIntId(params.id);
	if (projectId === null) error(404, 'Not found');

	const prisma = getPrisma();
	const project = await prisma.project.findFirst({
		where: { id: projectId, userId: locals.user.id, deletedAt: null },
		select: { id: true }
	});
	if (!project) error(404, 'Not found');

	const beforeRaw = url.searchParams.get('before');
	const beforeIdRaw = url.searchParams.get('beforeId');
	const beforeDate = beforeRaw ? new Date(beforeRaw) : null;
	const beforeId = beforeIdRaw ? parsePgIntId(beforeIdRaw) : null;

	const encoder = new TextEncoder();
	const userId = locals.user.id;

	const stream = new ReadableStream<Uint8Array>({
		async start(controller) {
			let cursorDate =
				beforeDate && !Number.isNaN(beforeDate.getTime()) ? beforeDate : null;
			let cursorId = beforeId;

			try {
				while (!request.signal.aborted) {
					const rows = await prisma.journalEntry.findMany({
						where: {
							projectId,
							userId,
							...(cursorDate && cursorId !== null
								? {
										OR: [
											{ loggedAt: { lt: cursorDate } },
											{ loggedAt: cursorDate, id: { lt: cursorId } }
										]
									}
								: cursorDate
									? { loggedAt: { lt: cursorDate } }
									: {})
						},
						orderBy: [{ loggedAt: 'desc' }, { id: 'desc' }],
						take: CHUNK_SIZE,
						select: {
							id: true,
							title: true,
							content: true,
							timeLogged: true,
							lapseUrl: true,
							loggedAt: true
						}
					});

					if (rows.length === 0 || request.signal.aborted) break;

					const emojiSource = rows.flatMap((e) => [e.title, e.content]).join('\n');
					const emojis = await resolveMarkdownEmojis(emojiSource).catch(() => ({}));

					const payload = {
						entries: rows.map((entry) => ({
							id: entry.id,
							title: entry.title,
							content: entry.content,
							timeLogged: Number(entry.timeLogged),
							lapseUrl: entry.lapseUrl,
							loggedAt: entry.loggedAt.toISOString()
						})),
						emojis
					};

					controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));

					if (rows.length < CHUNK_SIZE) break;
					const last = rows[rows.length - 1];
					cursorDate = last.loggedAt;
					cursorId = last.id;
				}
			} catch {
				// client aborted or transient read error; close stream cleanly
			} finally {
				try {
					controller.close();
				} catch {
					// already closed
				}
			}
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'application/x-ndjson; charset=utf-8',
			'cache-control': 'private, no-store',
			'x-accel-buffering': 'no'
		}
	});
};
