import type { Prisma, PrismaClient } from '@prisma/client';

type DbClient = PrismaClient | Prisma.TransactionClient;

const FEISTEL_KEYS = [0x9e37, 0x7f4a, 0x517c, 0x3b29] as const;

/**
 * Bijective 30-bit Feistel permutation over [0, 2^30 - 1].
 * Guarantees 1-to-1 uniqueness (zero collisions) when fed a monotonic sequence.
 */
export function permuteId30(seq: number): number {
	let l = (seq >>> 15) & 0x7fff;
	let r = seq & 0x7fff;
	for (const k of FEISTEL_KEYS) {
		const f = (((r * 0x45d9f3b) ^ (r >>> 7) ^ k) >>> 0) & 0x7fff;
		const nextL = r;
		r = l ^ f;
		l = nextL;
	}
	return 100_000_000 + (((l << 15) | r) >>> 0);
}

/**
 * Draws the next value from a table's PostgreSQL serial sequence and permutes it
 * into a non-sequential 9–10 digit integer ID with zero collision risk.
 */
export async function nextRandomId(db: DbClient, table: string): Promise<number> {
	const rows = await db.$queryRawUnsafe<{ seq: number }[]>(
		`SELECT nextval(pg_get_serial_sequence($1, 'id'))::int AS seq`,
		table
	);
	const seq = rows[0]?.seq ?? 1;
	return permuteId30(seq);
}

export const PG_INT4_MAX = 2_147_483_647;

/** Parses a positive PostgreSQL INT4 ID (1..2147483647) from a route/form string. */
export function parsePgIntId(raw: unknown): number | null {
	if (typeof raw !== 'string' || !/^\d{1,10}$/.test(raw)) return null;
	const id = Number(raw);
	return Number.isSafeInteger(id) && id > 0 && id <= PG_INT4_MAX ? id : null;
}
