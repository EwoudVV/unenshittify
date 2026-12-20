import { GITHUB_TOKEN } from '$app/env/private';
import { parseGithubRepo } from './github.ts';

const BOM_CACHE_TTL_MS = 10 * 60 * 1000;
const BOM_CACHE_MAX_ENTRIES = 300;
const globalForBom = globalThis as {
	__hwBomRowsCache?: Map<string, { rows: string[][]; expiresAt: number }>;
	__hwBomRowsInflight?: Map<string, Promise<string[][]>>;
};
const bomRowsCache = (globalForBom.__hwBomRowsCache ??= new Map());
const bomInflight = (globalForBom.__hwBomRowsInflight ??= new Map());

function setBomCache(key: string, rows: string[][]): void {
	if (bomRowsCache.size >= BOM_CACHE_MAX_ENTRIES) {
		const now = Date.now();
		for (const [k, v] of bomRowsCache) {
			if (v.expiresAt <= now) bomRowsCache.delete(k);
		}
		while (bomRowsCache.size >= BOM_CACHE_MAX_ENTRIES) {
			const oldest = bomRowsCache.keys().next().value;
			if (oldest === undefined) break;
			bomRowsCache.delete(oldest);
		}
	}
	bomRowsCache.set(key, { rows, expiresAt: Date.now() + BOM_CACHE_TTL_MS });
}

/** a BOM bigger than this isnt a real BOM, so the rest is ignored */
export const BOM_MAX_ROWS = 1000;
const BOM_MAX_BYTES = 512 * 1024;

/** Parses up to maxRows non-empty rows of a CSV string into a 2D array of trimmed cells. */
export function parseCsvRows(csv: string, maxRows = BOM_MAX_ROWS): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let inQuotes = false;
	for (let i = 0; i < csv.length; i++) {
		const ch = csv[i];
		if (ch === '"') {
			if (inQuotes && csv[i + 1] === '"') {
				cell += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (ch === ',' && !inQuotes) {
			row.push(cell.trim());
			cell = '';
		} else if ((ch === '\n' || ch === '\r') && !inQuotes) {
			if (ch === '\r' && csv[i + 1] === '\n') i++;
			row.push(cell.trim());
			if (row.some((c) => c.length > 0)) rows.push(row);
			row = [];
			cell = '';
			if (rows.length >= maxRows) break;
		} else {
			cell += ch;
		}
	}
	if (rows.length < maxRows && (cell.length > 0 || row.length > 0)) {
		row.push(cell.trim());
		if (row.some((c) => c.length > 0)) rows.push(row);
	}
	return rows;
}

/** Fetches and parses BOM.csv from a public GitHub repo (optionally at a point in time), with a 10-minute in-memory cache. */
export async function fetchRepoBomRows(
	repoUrl: string | null | undefined,
	opts: { bypassCache?: boolean; at?: Date } = {}
): Promise<string[][]> {
	const parsed = parseGithubRepo(repoUrl ?? '');
	if (!parsed) return [];
	const atKey = opts.at ? `@${opts.at.getTime()}` : '@HEAD';
	const cacheKey = `${parsed.owner.toLowerCase()}/${parsed.repo.toLowerCase()}${atKey}`;
	const cached = bomRowsCache.get(cacheKey);
	if (!opts.bypassCache && cached && cached.expiresAt > Date.now()) {
		return cached.rows;
	}
	if (!opts.bypassCache) {
		const inflight = bomInflight.get(cacheKey);
		if (inflight) return inflight;
	}

	const token = (GITHUB_TOKEN ?? process.env.GITHUB_TOKEN ?? '').trim();
	const headers: Record<string, string> = {
		Accept: 'application/vnd.github+json',
		'User-Agent': 'unenshittify-bom'
	};
	if (token) headers.Authorization = `Bearer ${token}`;

	const run = async (): Promise<string[][]> => {
		try {
			let ref = 'HEAD';
			if (opts.at) {
				const commitsRes = await fetch(
					`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits?until=${encodeURIComponent(opts.at.toISOString())}&per_page=1`,
					{ headers, signal: AbortSignal.timeout(4000) }
				);
				if (commitsRes.ok) {
					const commits = (await commitsRes.json().catch(() => null)) as Array<{
						sha?: string;
					}> | null;
					if (commits?.[0]?.sha) ref = commits[0].sha;
				}
			}

			const res = await fetch(
				`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
				{ headers, signal: AbortSignal.timeout(4000) }
			);
			if (!res.ok) return cached?.rows ?? [];
			const tree = (await res.json()) as { tree?: Array<{ path?: string; type?: string }> };
			const bomPath = tree.tree?.find(
				(e) => e.type === 'blob' && typeof e.path === 'string' && /(^|\/)bom[^/]*\.csv$/i.test(e.path)
			)?.path;
			if (!bomPath) {
				setBomCache(cacheKey, []);
				return [];
			}
			const rawRes = await fetch(
				`https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${encodeURIComponent(ref)}/${bomPath}`,
				{ signal: AbortSignal.timeout(4000) }
			);
			if (!rawRes.ok) return cached?.rows ?? [];
			const rows = parseCsvRows(await readCapped(rawRes, BOM_MAX_BYTES));
			setBomCache(cacheKey, rows);
			return rows;
		} catch {
			return cached?.rows ?? [];
		}
	};

	if (opts.bypassCache) return run();
	const promise = run().finally(() => {
		bomInflight.delete(cacheKey);
	});
	bomInflight.set(cacheKey, promise);
	return promise;
}

/** the body as text, stopping after maxBytes so a huge file cant fill the server's memory */
async function readCapped(res: Response, maxBytes: number): Promise<string> {
	if (!res.body) return '';
	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	while (size < maxBytes) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value);
		size += value.byteLength;
	}
	await reader.cancel().catch(() => {});
	const all = new Uint8Array(size);
	let at = 0;
	for (const chunk of chunks) {
		all.set(chunk, at);
		at += chunk.byteLength;
	}
	return new TextDecoder().decode(all.subarray(0, maxBytes));
}
