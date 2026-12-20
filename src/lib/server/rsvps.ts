import { existsSync } from 'node:fs';
import { readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import type { Rsvp as PrismaRsvp, RsvpStatus } from '@prisma/client';
import { RSVP_DATA_DIR } from '$app/env/private';
import { getPrisma } from './prisma.ts';

export type Rsvp = PrismaRsvp;

export interface LegacyJsonRsvp {
	email: string;
	createdAt?: string;
	status?: 'waiting' | 'added';
	slackUserId?: string;
	addedAt?: string;
	lastCheckedAt?: string;
	lastError?: string;
}

let legacyImported = false;

/**
 * One-time best-effort import of legacy `RSVP_DATA_DIR/rsvps.json` into Postgres.
 * Afterwards the file is renamed to `rsvps.json.imported`, so rsvps deleted from Postgres
 * later don't come back on the next boot.
 */
export async function importLegacyRsvpsIfPresent(): Promise<number> {
	if (legacyImported) return 0;

	const file = join(RSVP_DATA_DIR, 'rsvps.json');
	if (existsSync(`${file}.imported`)) {
		if (existsSync(file)) console.warn(`Not importing ${file}: rsvps were already imported once`);
		return 0;
	}

	try {
		const raw = await readFile(file, 'utf8');
		const entries = JSON.parse(raw) as LegacyJsonRsvp[];
		if (!Array.isArray(entries) || entries.length === 0) return 0;

		const prisma = getPrisma();
		const result = await prisma.rsvp.createMany({
			data: entries
				.filter((entry) => Boolean(entry?.email))
				.map((entry) => ({
					email: entry.email.trim().toLowerCase(),
					status: (entry.status === 'added' ? 'added' : 'waiting') as RsvpStatus,
					slackUserId: entry.slackUserId ?? null,
					addedAt: entry.addedAt ? new Date(entry.addedAt) : null,
					lastCheckedAt: entry.lastCheckedAt ? new Date(entry.lastCheckedAt) : null,
					lastError: entry.lastError ?? null,
					createdAt: entry.createdAt ? new Date(entry.createdAt) : new Date()
				})),
			skipDuplicates: true
		});
		await rename(file, `${file}.imported`);
		legacyImported = true;
		return result.count;
	} catch (err) {
		const code = (err as NodeJS.ErrnoException)?.code;
		if (code !== 'ENOENT') {
			console.warn('Could not import legacy rsvps.json:', err);
		}
		return 0;
	}
}

/** Saves the email if it's new; returns the saved RSVP either way. */
export async function saveRsvp(email: string): Promise<Rsvp> {
	const prisma = getPrisma();
	return prisma.rsvp.upsert({
		where: { email },
		update: {},
		create: { email, status: 'waiting' }
	});
}

export async function updateRsvp(
	rsvp: Rsvp,
	changes: {
		status?: RsvpStatus;
		slackUserId?: string | null;
		addedAt?: Date | string | null;
		lastCheckedAt?: Date | string | null;
		lastError?: string | null;
	}
): Promise<Rsvp> {
	const prisma = getPrisma();
	const toDate = (v: Date | string | null | undefined) =>
		v === undefined ? undefined : v === null ? null : v instanceof Date ? v : new Date(v);

	const updated = await prisma.rsvp.update({
		where: { id: rsvp.id },
		data: {
			...(changes.status !== undefined ? { status: changes.status } : {}),
			...(changes.slackUserId !== undefined ? { slackUserId: changes.slackUserId } : {}),
			...(changes.addedAt !== undefined ? { addedAt: toDate(changes.addedAt) } : {}),
			...(changes.lastCheckedAt !== undefined
				? { lastCheckedAt: toDate(changes.lastCheckedAt) }
				: {}),
			...('lastError' in changes ? { lastError: changes.lastError ?? null } : {})
		}
	});
	Object.assign(rsvp, updated);
	return updated;
}

/** someone still waiting gets tried again after this long. a new rsvp is tried right away */
export const RETRY_AFTER_MS = 60 * 60 * 1000;

/**
 * People not in the channel yet, ordered by those checked longest ago first. Anyone tried in the
 * last hour is left out, so people who arent on the slack yet get checked hourly, not every round
 */
export async function waitingRsvps(limit: number, now = new Date()): Promise<Rsvp[]> {
	const prisma = getPrisma();
	return prisma.rsvp.findMany({
		where: {
			status: 'waiting',
			OR: [
				{ lastCheckedAt: null },
				{ lastCheckedAt: { lt: new Date(now.getTime() - RETRY_AFTER_MS) } }
			]
		},
		orderBy: [{ lastCheckedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
		take: limit
	});
}

export interface RsvpDayBucket {
	key: string;
	label: string;
	count: number;
}

export interface RsvpStats {
	total: number;
	todayCount: number;
	series: RsvpDayBucket[];
}

const DAY_LABELS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function emptyRsvpStats(now = new Date()): RsvpStats {
	const series: RsvpDayBucket[] = [];
	for (let offset = 6; offset >= 0; offset -= 1) {
		const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
		const key = d.toISOString().slice(0, 10);
		series.push({
			key,
			label: DAY_LABELS[d.getUTCDay()] ?? '',
			count: 0
		});
	}
	return { total: 0, todayCount: 0, series };
}

/** Aggregate RSVP counts and 7-day daily activity without exposing any personal data. */
export async function getRsvpStats(now = new Date()): Promise<RsvpStats> {
	const fallback = emptyRsvpStats(now);
	const prisma = getPrisma();
	const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
	const startOfWindow = new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6)
	);

	const [total, todayCount, dayRows] = await Promise.all([
		prisma.rsvp.count(),
		prisma.rsvp.count({ where: { createdAt: { gte: last24h } } }),
		prisma.$queryRaw<Array<{ day: Date | string; cnt: bigint | number }>>`
			SELECT date_trunc('day', created_at AT TIME ZONE 'UTC') AS day, COUNT(*)::bigint AS cnt
			FROM rsvps
			WHERE created_at >= ${startOfWindow}
			GROUP BY 1
		`
	]);

	const countsByDay = new Map<string, number>();
	for (const row of dayRows) {
		const iso = row.day instanceof Date ? row.day.toISOString() : String(row.day);
		countsByDay.set(iso.slice(0, 10), Number(row.cnt));
	}

	return {
		total,
		todayCount,
		series: fallback.series.map((bucket) => ({
			...bucket,
			count: countsByDay.get(bucket.key) ?? 0
		}))
	};
}
