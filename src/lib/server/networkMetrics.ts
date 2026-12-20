import { createHmac, randomBytes } from 'node:crypto';
import { hasDatabase } from '#lib/server/auth/config.ts';
import { getPrisma } from '#lib/server/prisma.ts';

export type NetworkRange = '24h' | '7d' | '30d' | 'all';

export interface NetworkSample {
	ts: number;
	path: string;
	method: string;
	status: number;
	durationMs: number;
	source: string;
	country: string;
	visitorHash: string;
}

export interface NetworkSeriesPoint {
	ts: number;
	requests: number;
	errors: number;
	avgMs: number;
	bySource: Record<string, number>;
	byCountry: Record<string, number>;
}

export interface NetworkSourceRow {
	source: string;
	requests: number;
	share: number;
}

export interface NetworkCountryRow {
	code: string;
	name: string;
	requests: number;
	share: number;
}

export interface NetworkRouteRow {
	path: string;
	requests: number;
	avgMs: number;
}

export interface CrashReportRow {
	id: number;
	ts: number;
	status: number;
	message: string;
	path: string;
	previousPath: string | null;
	action: string | null;
	userId: number | null;
}

export interface NetworkStatsSnapshot {
	range: NetworkRange;
	series: NetworkSeriesPoint[];
	topSourceKeys: string[];
	topCountryKeys: string[];
	totals: {
		requests: number;
		uniqueVisitors: number;
		avgLatencyMs: number;
		p95LatencyMs: number;
		errorRate: number;
		errors4xx: number;
		errors5xx: number;
	};
	topSources: NetworkSourceRow[];
	countries: NetworkCountryRow[];
	statusGroups: {
		s2xx: number;
		s3xx: number;
		s4xx: number;
		s5xx: number;
	};
	topRoutes: NetworkRouteRow[];
	methods: {
		get: number;
		post: number;
		other: number;
	};
	recentEvents: NetworkSample[];
	uptimeSeconds: number;
}

const MAX_SAMPLES = 25_000;
const MAX_CRASHES = 200;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

const globalStore = globalThis as {
	__unenshittifyNetworkSamples?: NetworkSample[];
	__unenshittifyCrashReports?: CrashReportRow[];
	__unenshittifyNetworkCache?: {
		expiresAt: number;
		data: {
			ranges: Record<NetworkRange, NetworkStatsSnapshot>;
			crashReports: CrashReportRow[];
		};
	};
};

function getSamples(): NetworkSample[] {
	if (!globalStore.__unenshittifyNetworkSamples) {
		globalStore.__unenshittifyNetworkSamples = [];
	}
	return globalStore.__unenshittifyNetworkSamples;
}

function getMemoryCrashes(): CrashReportRow[] {
	if (!globalStore.__unenshittifyCrashReports) {
		globalStore.__unenshittifyCrashReports = [];
	}
	return globalStore.__unenshittifyCrashReports;
}

let visitorKey: string | Buffer | null = null;

/**
 * the key for visitor hashes. TELEMETRY_SECRET when it's set (so the same visitor gets the same
 * hash after a restart), else a random key for this run, so nobody can work an ip back out of a
 * hash with a key that's in the repo
 */
function getVisitorKey(): string | Buffer {
	if (visitorKey) return visitorKey;
	const secret = process.env.TELEMETRY_SECRET?.trim();
	if (secret && secret.length >= 32) {
		visitorKey = secret;
	} else {
		visitorKey = randomBytes(32);
		console.warn(
			'TELEMETRY_SECRET is not set (32+ characters), so visitor counts start over on every restart'
		);
	}
	return visitorKey;
}

/** a keyed hash of ip + browser, so unique visitors can be counted without keeping either */
export function visitorHashFor(clientIp: string, userAgent: string): string {
	return createHmac('sha256', getVisitorKey())
		.update(`${clientIp}|${userAgent}`)
		.digest('base64url')
		.slice(0, 22);
}

function normalizePath(rawPath: string): string {
	const clean = (rawPath || '/').split(/[?#]/)[0] || '/';
	if (clean === '/') return '/';
	return clean.replace(/\/\d+(?=\/|$)/g, '/:id');
}

const RETENTION_DAYS = 30;
let lastPruneAt = 0;

function maybePruneOldTelemetry(now: number): void {
	if (!hasDatabase() || now - lastPruneAt < HOUR_MS) return;
	lastPruneAt = now;
	const cutoff = new Date(now - RETENTION_DAYS * DAY_MS);
	const prisma = getPrisma();
	void prisma.networkEvent.deleteMany({ where: { createdAt: { lt: cutoff } } }).catch(() => {});
	void prisma.crashReport.deleteMany({ where: { createdAt: { lt: cutoff } } }).catch(() => {});
}

function shouldSkipPath(path: string): boolean {
	const lower = path.toLowerCase();
	return (
		lower.startsWith('/_app/') ||
		lower.startsWith('/@') ||
		lower.startsWith('/node_modules/') ||
		lower.startsWith('/fonts/') ||
		lower.startsWith('/api/telemetry/') ||
		lower === '/api/events' ||
		lower === '/api/emojis' ||
		lower === '/api/health' ||
		lower === '/api/shop/balance' ||
		lower === '/favicon.svg' ||
		lower === '/favicon.ico' ||
		lower === '/robots.txt' ||
		lower.startsWith('/.git') ||
		lower.startsWith('/.env') ||
		lower.startsWith('/wp-') ||
		lower.startsWith('/administrator/') ||
		lower.startsWith('/media/vendor/') ||
		lower.startsWith('/media/jui/') ||
		lower.startsWith('/media/system/') ||
		lower.startsWith('/plugins/editors/')
	);
}

function parseSource(referer: string | null, siteOrigin: string, utmSource?: string | null): string {
	const cleanUtm = utmSource?.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
	if (cleanUtm) return cleanUtm.slice(0, 64);
	if (!referer) return 'direct';
	try {
		const ref = new URL(referer);
		if (ref.origin === siteOrigin) return 'internal';
		return ref.hostname.replace(/^www\./, '').toLowerCase() || 'direct';
	} catch {
		return 'direct';
	}
}

function isLocalIp(ip: string): boolean {
	const clean = ip.trim().toLowerCase();
	return (
		clean === '127.0.0.1' ||
		clean === '::1' ||
		clean === '::ffff:127.0.0.1' ||
		clean.startsWith('10.') ||
		clean.startsWith('192.168.') ||
		/^172\.(1[6-9]|2\d|3[01])\./.test(clean)
	);
}

type GeoIpModule = { lookup: (ip: string) => { country?: string } | null };
let geoipMod: GeoIpModule | null | undefined;
let geoipLoading = false;

function ensureGeoIpLoaded(): GeoIpModule | null {
	if (geoipMod !== undefined) return geoipMod;
	if (!geoipLoading && !process.env.VITEST) {
		geoipLoading = true;
		void import('geoip-lite')
			.then((mod) => {
				geoipMod = ((mod as { default?: GeoIpModule }).default ?? mod) as GeoIpModule;
			})
			.catch(() => {
				geoipMod = null;
			});
	}
	return null;
}

function parseCountry(headers: Headers, clientIp: string): string {
	const raw =
		headers.get('cf-ipcountry') ??
		headers.get('x-vercel-ip-country') ??
		headers.get('fly-client-country') ??
		headers.get('x-country-code') ??
		headers.get('x-country');
	if (raw) {
		const code = raw.trim().toUpperCase();
		if (/^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'T1') {
			return code;
		}
	}
	const cleanIp = clientIp.trim().replace(/^::ffff:/i, '');
	if (!cleanIp) return 'UNKNOWN';
	if (isLocalIp(cleanIp)) return 'LOCAL';
	const geoip = ensureGeoIpLoaded();
	if (geoip) {
		try {
			const hit = geoip.lookup(cleanIp)?.country?.trim().toUpperCase();
			if (hit && /^[A-Z]{2}$/.test(hit)) return hit;
		} catch {
			// ignore invalid IP format
		}
	}
	return 'UNKNOWN';
}

const regionNames =
	typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
		? new Intl.DisplayNames(['en'], { type: 'region' })
		: null;

export function countryName(code: string): string {
	if (code === 'LOCAL') return 'Local Network';
	if (code === 'UNKNOWN') return 'Unknown Region';
	try {
		return regionNames?.of(code) ?? code;
	} catch {
		return code;
	}
}

const NETWORK_BATCH_SIZE = 40;
const NETWORK_FLUSH_MS = 5000;
const pendingDbEvents: Array<{
	createdAt: Date;
	path: string;
	method: string;
	status: number;
	durationMs: number;
	source: string;
	country: string;
	visitorHash: string;
}> = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flushPendingDbEvents(): void {
	if (flushTimer) {
		clearTimeout(flushTimer);
		flushTimer = null;
	}
	if (pendingDbEvents.length === 0 || !hasDatabase()) return;
	const batch = pendingDbEvents.splice(0, pendingDbEvents.length);
	void getPrisma()
		.networkEvent.createMany({ data: batch })
		.catch(() => {
			// never break requests if telemetry insert fails
		});
}

export function recordNetworkRequest(input: {
	path: string;
	method: string;
	status: number;
	durationMs: number;
	referer: string | null;
	siteOrigin: string;
	headers: Headers;
	clientIp: string;
	utmSource?: string | null;
}): void {
	if (shouldSkipPath(input.path)) return;

	const ua = input.headers.get('user-agent') ?? '';
	const sample: NetworkSample = {
		ts: Date.now(),
		path: normalizePath(input.path),
		method: input.method.toUpperCase(),
		status: input.status,
		durationMs: Math.max(0, Math.round(input.durationMs)),
		source: parseSource(input.referer, input.siteOrigin, input.utmSource),
		country: parseCountry(input.headers, input.clientIp),
		visitorHash: visitorHashFor(input.clientIp, ua)
	};

	const samples = getSamples();
	samples.push(sample);
	if (samples.length > MAX_SAMPLES) {
		samples.splice(0, samples.length - MAX_SAMPLES);
	}

	if (hasDatabase()) {
		maybePruneOldTelemetry(sample.ts);
		pendingDbEvents.push({
			createdAt: new Date(sample.ts),
			path: sample.path,
			method: sample.method,
			status: sample.status,
			durationMs: sample.durationMs,
			source: sample.source,
			country: sample.country,
			visitorHash: sample.visitorHash
		});
		if (pendingDbEvents.length >= NETWORK_BATCH_SIZE) {
			flushPendingDbEvents();
		} else if (!flushTimer) {
			flushTimer = setTimeout(flushPendingDbEvents, NETWORK_FLUSH_MS);
			flushTimer.unref?.();
		}
	}
}

export async function recordCrashReport(input: {
	status: number;
	message: string;
	path: string;
	previousPath?: string | null;
	action?: string | null;
	stack?: string | null;
	userId?: number | null;
	userAgent?: string | null;
}): Promise<void> {
	const ts = Date.now();
	maybePruneOldTelemetry(ts);
	const cleanPath = (input.path || '/').split(/[?#]/)[0].slice(0, 300) || '/';
	if (shouldSkipPath(cleanPath)) return;
	const cleanPrev = input.previousPath
		? input.previousPath.split(/[?#]/)[0].slice(0, 300) || null
		: null;
	const clean = {
		status: Math.max(400, Math.min(599, Math.round(input.status || 500))),
		message: input.message.slice(0, 500),
		path: cleanPath,
		previousPath: cleanPrev,
		action: null as string | null,
		stack: input.stack ? input.stack.slice(0, 2000) : null,
		userId: input.userId ?? null,
		userAgent: input.userAgent ? input.userAgent.slice(0, 300) : null
	};

	const mem = getMemoryCrashes();
	mem.unshift({
		id: mem.length + 1,
		ts,
		status: clean.status,
		message: clean.message,
		path: clean.path,
		previousPath: clean.previousPath,
		action: clean.action,
		userId: clean.userId
	});
	if (mem.length > MAX_CRASHES) mem.length = MAX_CRASHES;

	if (hasDatabase()) {
		await getPrisma()
			.crashReport.create({
				data: {
					createdAt: new Date(ts),
					...clean
				}
			})
			.catch(() => {
				// ignore telemetry DB errors
			});
	}
	globalStore.__unenshittifyNetworkCache = undefined;
}

export async function getRecentCrashReports(limit = 30): Promise<CrashReportRow[]> {
	if (hasDatabase()) {
		try {
			const rows = await getPrisma().crashReport.findMany({
				orderBy: { createdAt: 'desc' },
				take: limit,
				select: {
					id: true,
					createdAt: true,
					status: true,
					message: true,
					path: true,
					previousPath: true,
					action: true,
					userId: true
				}
			});
			return rows.map((r) => ({
				id: r.id,
				ts: r.createdAt.getTime(),
				status: r.status,
				message: r.message,
				path: r.path,
				previousPath: r.previousPath,
				action: r.action,
				userId: r.userId
			}));
		} catch {
			// fall back to memory
		}
	}
	return getMemoryCrashes().slice(0, limit);
}

function buildSeries(
	samples: NetworkSample[],
	range: NetworkRange,
	now: number,
	topSourceKeys: string[],
	topCountryKeys: string[]
): NetworkSeriesPoint[] {
	const srcSet = new Set(topSourceKeys);
	const ctrySet = new Set(topCountryKeys);

	const initBucket = (ts: number): NetworkSeriesPoint => ({
		ts,
		requests: 0,
		errors: 0,
		avgMs: 0,
		bySource: Object.fromEntries(topSourceKeys.map((k) => [k, 0])),
		byCountry: Object.fromEntries(topCountryKeys.map((k) => [k, 0]))
	});

	const stepMs = range === '24h' ? HOUR_MS : DAY_MS;
	const currentStart = Math.floor(now / stepMs) * stepMs;

	let count = range === '24h' ? 24 : range === '7d' ? 7 : range === '30d' ? 30 : 7;
	if (range === 'all' && samples.length > 0) {
		const earliest = Math.floor(samples[0].ts / DAY_MS) * DAY_MS;
		count = Math.max(7, Math.min(90, Math.round((currentStart - earliest) / DAY_MS) + 1));
	}

	const buckets: NetworkSeriesPoint[] = [];
	const bucketMap = new Map<number, { pt: NetworkSeriesPoint; msSum: number }>();

	for (let i = count - 1; i >= 0; i--) {
		const ts = currentStart - i * stepMs;
		const pt = initBucket(ts);
		buckets.push(pt);
		bucketMap.set(ts, { pt, msSum: 0 });
	}

	for (const s of samples) {
		const key = Math.floor(s.ts / stepMs) * stepMs;
		const entry = bucketMap.get(key);
		if (!entry) continue;
		entry.pt.requests += 1;
		if (s.status >= 400) entry.pt.errors += 1;
		entry.msSum += s.durationMs;
		if (srcSet.has(s.source)) {
			entry.pt.bySource[s.source] = (entry.pt.bySource[s.source] ?? 0) + 1;
		}
		if (ctrySet.has(s.country)) {
			entry.pt.byCountry[s.country] = (entry.pt.byCountry[s.country] ?? 0) + 1;
		}
	}

	for (const entry of bucketMap.values()) {
		entry.pt.avgMs = entry.pt.requests > 0 ? Math.round(entry.msSum / entry.pt.requests) : 0;
	}

	return buckets;
}

export function computeNetworkStatsFromSamples(
	allSamples: NetworkSample[],
	range: NetworkRange,
	now = Date.now()
): NetworkStatsSnapshot {
	const cutoff =
		range === '24h'
			? now - 24 * HOUR_MS
			: range === '7d'
				? now - 7 * DAY_MS
				: range === '30d'
					? now - 30 * DAY_MS
					: 0;

	const filtered = cutoff > 0 ? allSamples.filter((s) => s.ts >= cutoff) : allSamples;
	const total = filtered.length;

	const visitors = new Set<string>();
	const sourceCounts = new Map<string, number>();
	const countryCounts = new Map<string, number>();
	const routeStats = new Map<string, { requests: number; msSum: number }>();
	const latencies: number[] = [];

	let msSum = 0;
	let s2xx = 0;
	let s3xx = 0;
	let s4xx = 0;
	let s5xx = 0;
	let getCount = 0;
	let postCount = 0;
	let otherCount = 0;

	for (const s of filtered) {
		visitors.add(s.visitorHash);
		msSum += s.durationMs;
		latencies.push(s.durationMs);

		sourceCounts.set(s.source, (sourceCounts.get(s.source) ?? 0) + 1);
		countryCounts.set(s.country, (countryCounts.get(s.country) ?? 0) + 1);

		const r = routeStats.get(s.path) ?? { requests: 0, msSum: 0 };
		r.requests += 1;
		r.msSum += s.durationMs;
		routeStats.set(s.path, r);

		if (s.status >= 500) s5xx++;
		else if (s.status >= 400) s4xx++;
		else if (s.status >= 300) s3xx++;
		else s2xx++;

		if (s.method === 'GET') getCount++;
		else if (s.method === 'POST') postCount++;
		else otherCount++;
	}

	latencies.sort((a, b) => a - b);
	const p95LatencyMs =
		latencies.length > 0
			? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))]
			: 0;

	const externalSourceEntries = Array.from(sourceCounts.entries()).filter(
		([source]) => source !== 'internal'
	);
	const externalSourceTotal = externalSourceEntries.reduce((sum, [, count]) => sum + count, 0);
	const topSources: NetworkSourceRow[] = externalSourceEntries
		.sort((a, b) => b[1] - a[1])
		.slice(0, 5)
		.map(([source, requests]) => ({
			source,
			requests,
			share: externalSourceTotal > 0 ? Math.round((requests / externalSourceTotal) * 100) : 0
		}));

	const countries: NetworkCountryRow[] = Array.from(countryCounts.entries())
		.sort((a, b) => b[1] - a[1])
		.slice(0, 8)
		.map(([code, requests]) => ({
			code,
			name: countryName(code),
			requests,
			share: total > 0 ? Math.round((requests / total) * 100) : 0
		}));

	const topSourceKeys = topSources.map((s) => s.source);
	const topCountryKeys = countries.slice(0, 5).map((c) => c.code);

	const topRoutes: NetworkRouteRow[] = Array.from(routeStats.entries())
		.sort((a, b) => b[1].requests - a[1].requests)
		.slice(0, 6)
		.map(([path, st]) => ({
			path,
			requests: st.requests,
			avgMs: st.requests > 0 ? Math.round(st.msSum / st.requests) : 0
		}));

	const errors = s4xx + s5xx;

	return {
		range,
		series: buildSeries(filtered, range, now, topSourceKeys, topCountryKeys),
		topSourceKeys,
		topCountryKeys,
		totals: {
			requests: total,
			uniqueVisitors: visitors.size,
			avgLatencyMs: total > 0 ? Math.round(msSum / total) : 0,
			p95LatencyMs,
			errorRate: total > 0 ? Math.round((errors / total) * 1000) / 10 : 0,
			errors4xx: s4xx,
			errors5xx: s5xx
		},
		topSources,
		countries,
		statusGroups: { s2xx, s3xx, s4xx, s5xx },
		topRoutes,
		methods: { get: getCount, post: postCount, other: otherCount },
		recentEvents: filtered.slice(-30).reverse(),
		uptimeSeconds: Math.round(process.uptime())
	};
}

export async function getAllNetworkStats(now = Date.now()): Promise<{
	ranges: Record<NetworkRange, NetworkStatsSnapshot>;
	crashReports: CrashReportRow[];
}> {
	const cached = globalStore.__unenshittifyNetworkCache;
	if (cached && cached.expiresAt > now) {
		return cached.data;
	}

	let samples = getSamples();
	if (hasDatabase()) {
		try {
			const rows = await getPrisma().networkEvent.findMany({
				select: {
					createdAt: true,
					path: true,
					method: true,
					status: true,
					durationMs: true,
					source: true,
					country: true,
					visitorHash: true
				},
				orderBy: { createdAt: 'desc' },
				take: 5000
			});
			samples = rows
				.map((r) => ({
					ts: r.createdAt.getTime(),
					path: r.path,
					method: r.method,
					status: r.status,
					durationMs: r.durationMs,
					source: r.source,
					country: r.country,
					visitorHash: r.visitorHash
				}))
				.reverse();
		} catch {
			// fall back to in-memory samples
		}
	}

	const crashReports = await getRecentCrashReports(30);

	const result = {
		ranges: {
			'24h': computeNetworkStatsFromSamples(samples, '24h', now),
			'7d': computeNetworkStatsFromSamples(samples, '7d', now),
			'30d': computeNetworkStatsFromSamples(samples, '30d', now),
			all: computeNetworkStatsFromSamples(samples, 'all', now)
		},
		crashReports
	};

	globalStore.__unenshittifyNetworkCache = {
		expiresAt: now + 10_000,
		data: result
	};

	return result;
}

export function getNetworkStats(range: NetworkRange, now = Date.now()): NetworkStatsSnapshot {
	return computeNetworkStatsFromSamples(getSamples(), range, now);
}
