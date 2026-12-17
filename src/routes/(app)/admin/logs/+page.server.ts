import { requireStaff } from '#lib/server/access.ts';
import { readAppLog, type LogEntry } from '#lib/server/appLog.ts';
import type { PageServerLoad } from './$types';

/** at most this many lines on the page, newest first */
const SHOW = 500;

export type LevelFilter = 'all' | 'warn' | 'error';

function levelFrom(raw: string | null): LevelFilter {
	return raw === 'warn' || raw === 'error' ? raw : 'all';
}

function matchesLevel(entry: LogEntry, level: LevelFilter): boolean {
	if (level === 'error') return entry.level === 'error';
	if (level === 'warn') return entry.level === 'error' || entry.level === 'warn';
	return true;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	// the (app) layout already sends cache-control: private, no-store
	await requireStaff(locals, 'admin');

	const level = levelFrom(url.searchParams.get('level'));
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
	const needle = q.toLowerCase();

	const all = await readAppLog();
	const matching = all.filter(
		(entry) => matchesLevel(entry, level) && (!needle || entry.text.toLowerCase().includes(needle))
	);

	return {
		level,
		q,
		entries: matching.slice(-SHOW).reverse(),
		shown: Math.min(matching.length, SHOW),
		matching: matching.length,
		total: all.length,
		errors: all.filter((e) => e.level === 'error').length,
		warnings: all.filter((e) => e.level === 'warn').length,
		since: all[0]?.at ?? null,
		savedToDisk: Boolean(process.env.APP_LOG_DIR?.trim())
	};
};
