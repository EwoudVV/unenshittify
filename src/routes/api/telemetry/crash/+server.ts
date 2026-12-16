import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { recordCrashReport } from '#lib/server/networkMetrics.ts';
import type { RequestHandler } from './$types';

const crashSchema = z.object({
	status: z.coerce.number().int().min(400).max(599).default(500),
	message: z.string().trim().min(1).max(500),
	path: z.string().trim().min(1).max(300),
	previousPath: z.string().trim().max(300).nullable().optional(),
	stack: z.string().max(2000).nullable().optional()
});

const CRASH_WINDOW_MS = 60_000;
const CRASH_MAX_PER_WINDOW = 5;
const crashRate = ((
	globalThis as { __ueCrashRate?: Map<number, { count: number; resetAt: number }> }
).__ueCrashRate ??= new Map());

function stripQuery(raw: string | null | undefined): string | null {
	if (!raw) return null;
	const trimmed = raw.trim();
	if (!trimmed) return null;
	try {
		if (/^https?:\/\//i.test(trimmed)) {
			const u = new URL(trimmed);
			return u.pathname;
		}
	} catch {
		// fall through
	}
	return trimmed.split(/[?#]/)[0] || '/';
}

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) {
		return json({ error: 'unauthorized' }, { status: 401 });
	}

	const now = Date.now();
	const entry = crashRate.get(user.id);
	if (entry && entry.resetAt > now) {
		if (entry.count >= CRASH_MAX_PER_WINDOW) {
			return json({ error: 'rate_limited' }, { status: 429 });
		}
		entry.count++;
	} else {
		crashRate.set(user.id, { count: 1, resetAt: now + CRASH_WINDOW_MS });
	}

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
		path: stripQuery(parsed.data.path) ?? '/',
		previousPath: stripQuery(parsed.data.previousPath ?? request.headers.get('referer')),
		action: null,
		stack: parsed.data.stack ?? null,
		userId: user.id,
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true });
};
