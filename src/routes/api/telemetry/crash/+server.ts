import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { recordCrashReport } from '#lib/server/networkMetrics.ts';
import type { RequestHandler } from './$types';

const crashSchema = z.object({
	status: z.coerce.number().int().min(400).max(599).default(500),
	message: z.string().trim().min(1).max(500),
	path: z.string().trim().min(1).max(300),
	previousPath: z.string().trim().max(300).nullable().optional(),
	action: z.string().trim().max(200).nullable().optional(),
	stack: z.string().max(2000).nullable().optional()
});

export const POST: RequestHandler = async ({ locals, request }) => {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'invalid_json' }, { status: 400 });
	}

	const parsed = crashSchema.safeParse(body);
	if (!parsed.success) {
		return json({ error: 'invalid_payload' }, { status: 400 });
	}

	await recordCrashReport({
		status: parsed.data.status,
		message: parsed.data.message,
		path: parsed.data.path,
		previousPath: parsed.data.previousPath ?? request.headers.get('referer'),
		action: parsed.data.action ?? null,
		stack: parsed.data.stack ?? null,
		userId: locals.user?.id ?? null,
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true });
};
