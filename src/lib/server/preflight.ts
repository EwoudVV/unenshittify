import { GITHUB_TOKEN } from '$app/env/private';
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import https from 'node:https';
import { isIP } from 'node:net';
import { checkRepo, parseGithubRepo } from './github.ts';

export type PreflightStatus = 'pass' | 'warn' | 'fail';
export type PreflightRule = 'REPO' | 'DOCS' | 'HARDWARE' | 'SOFTWARE' | 'JOURNAL' | 'MEDIA';

export interface PreflightCheck {
	id: string;
	rule: PreflightRule;
	title: string;
	status: PreflightStatus;
	detail: string;
	items?: string[];
}

export interface PreflightReport {
	projectId: number;
	kind: 'software' | 'hardware';
	checks: PreflightCheck[];
	summary: {
		pass: number;
		warn: number;
		fail: number;
		canShip: boolean;
	};
	cached: boolean;
	elapsedMs: number;
}

export interface PreflightProjectInput {
	id: number;
	name: string;
	description: string;
	kind: 'software' | 'hardware';
	repoUrl: string | null;
	demoUrl: string | null;
	coverImageUrl: string | null;
	whatGotWorse: string | null;
}

export interface PreflightJournalInput {
	id: number;
	title: string;
	content: string;
	loggedAt: Date;
}

interface GitTreeEntry {
	path: string;
	type: 'blob' | 'tree';
	size?: number;
}

interface RepoInspection {
	ok: boolean;
	isPublic: boolean;
	fullName: string | null;
	defaultBranch: string;
	headSha: string | null;
	tree: GitTreeEntry[];
}

const API_URL = 'https://api.github.com';

const CODE_EXT_RE =
	/\.(ts|tsx|js|jsx|mjs|cjs|py|rs|go|c|h|cc|cpp|hpp|svelte|vue|astro|java|kt|swift|rb|php|cs|zig|lua|sh|bash|html|css|scss|sql|dart|elm|ex|exs|hs|ml|r)$/i;
const CAD_STEP_RE = /\.(step|stp)$/i;
const CAD_SOURCE_RE = /\.(f3d|fcstd|scad|sldprt|sldasm|ipt|iam|blend|3dm|iges|igs)$/i;
const KICAD_SCH_RE = /\.kicad_sch$/i;
const KICAD_PCB_RE = /\.kicad_pcb$/i;
const KICAD_PRO_RE = /\.kicad_pro$/i;
const EASYEDA_RE = /\.(epro|eprj)$/i;
const EASYEDA_JSON_RE = /(^|\/)(pcb|schematic|sheet|easyeda).*\.json$/i;
const README_RE = /(^|\/)readme(\.[a-z0-9]+)?$/i;
const BOM_CSV_RE = /(^|\/)bom[^/]*\.csv$/i;
const IMAGE_MD_RE = /!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/gi;
const URL_RE = /https?:\/\/[^\s"'<>]+/i;

const reportCache = new Map<string, { report: PreflightReport; expiresAt: number }>();

function getGithubToken(): string | undefined {
	return (GITHUB_TOKEN ?? process.env.GITHUB_TOKEN)?.trim() || undefined;
}

function githubHeaders(token?: string): Record<string, string> {
	const headers: Record<string, string> = {
		accept: 'application/vnd.github+json',
		'user-agent': 'unenshittify'
	};
	if (token) headers.authorization = `Bearer ${token}`;
	return headers;
}

async function fetchRepoInspection(repoUrl: string): Promise<RepoInspection> {
	const parsed = parseGithubRepo(repoUrl);
	if (!parsed) {
		return {
			ok: false,
			isPublic: false,
			fullName: null,
			defaultBranch: 'main',
			headSha: null,
			tree: []
		};
	}

	const token = getGithubToken();
	const repoCheck = await checkRepo(repoUrl, { token });
	if (!repoCheck.ok || !repoCheck.isPublic) {
		return {
			ok: false,
			isPublic: repoCheck.ok ? repoCheck.isPublic : false,
			fullName: repoCheck.ok ? repoCheck.fullName : `${parsed.owner}/${parsed.repo}`,
			defaultBranch: repoCheck.ok ? repoCheck.defaultBranch : 'main',
			headSha: null,
			tree: []
		};
	}

	const headers = githubHeaders(token);
	const base = `${API_URL}/repos/${parsed.owner}/${parsed.repo}`;

	const treeRes = await fetch(
		`${base}/git/trees/${encodeURIComponent(repoCheck.defaultBranch)}?recursive=1`,
		{ headers, signal: AbortSignal.timeout(7000) }
	).catch(() => null);

	let tree: GitTreeEntry[] = [];
	let headSha: string | null = null;
	if (treeRes?.ok) {
		const json = (await treeRes.json().catch(() => null)) as {
			sha?: string;
			tree?: Array<{ path?: string; type?: string; size?: number }>;
		} | null;
		headSha = json?.sha ?? null;
		tree = (json?.tree ?? [])
			.filter((t) => Boolean(t.path && t.type))
			.map((t) => ({
				path: t.path!,
				type: t.type === 'tree' ? 'tree' : 'blob',
				size: typeof t.size === 'number' ? t.size : undefined
			}));
	}

	return {
		ok: true,
		isPublic: true,
		fullName: repoCheck.fullName,
		defaultBranch: repoCheck.defaultBranch,
		headSha,
		tree
	};
}

function parseV4MappedIpv6(normalized: string): string | null {
	if (!normalized.startsWith('::ffff:')) return null;
	const rest = normalized.slice(7);
	if (isIP(rest) === 4) return rest;
	const hexParts = rest.split(':');
	if (hexParts.length === 2 && hexParts.every((p) => /^[0-9a-f]{1,4}$/i.test(p))) {
		const hi = parseInt(hexParts[0], 16);
		const lo = parseInt(hexParts[1], 16);
		return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
	}
	return null;
}

export function isPrivateOrReservedIp(ip: string): boolean {
	const normalized = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
	if (normalized.startsWith('::ffff:')) {
		const v4Mapped = parseV4MappedIpv6(normalized);
		return v4Mapped ? isPrivateOrReservedIp(v4Mapped) : true;
	}

	const kind = isIP(normalized);
	if (kind === 4) {
		const parts = normalized.split('.').map(Number);
		if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
			return true;
		}
		const [a, b] = parts;
		if (a === 0 || a === 10 || a === 127) return true;
		if (a === 169 && b === 254) return true;
		if (a === 172 && b >= 16 && b <= 31) return true;
		if (a === 192 && b === 168) return true;
		if (a === 100 && b >= 64 && b <= 127) return true;
		if (a >= 224) return true;
		return false;
	}
	if (kind === 6) {
		if (normalized === '::' || normalized === '::1') return true;
		if (/^(fc|fd)[0-9a-f]{2}:/i.test(normalized)) return true;
		if (/^fe[89ab][0-9a-f]:/i.test(normalized)) return true;
		if (/^(64:ff9b|100:|2001:db8)/i.test(normalized)) return true;
		return false;
	}
	return true;
}

interface ResolvedHttpsTarget {
	url: URL;
	ip: string;
	family: 4 | 6;
}

async function resolveSafeHttpsTarget(rawUrl: string): Promise<ResolvedHttpsTarget | null> {
	try {
		const parsed = new URL(rawUrl.trim());
		if (parsed.protocol !== 'https:') return null;
		const host = parsed.hostname.trim().toLowerCase();
		if (
			!host ||
			host === 'localhost' ||
			host.endsWith('.localhost') ||
			host.endsWith('.local') ||
			host.endsWith('.internal')
		) {
			return null;
		}
		const stripped = host.replace(/^\[|\]$/g, '');
		const literalKind = isIP(stripped);
		if (literalKind !== 0) {
			if (isPrivateOrReservedIp(stripped)) return null;
			return { url: parsed, ip: stripped, family: literalKind as 4 | 6 };
		}
		const records = await lookup(host, { all: true, verbatim: true }).catch(() => []);
		if (records.length === 0) return null;
		if (records.some((r) => isPrivateOrReservedIp(r.address))) return null;
		const primary = records[0];
		return {
			url: parsed,
			ip: primary.address,
			family: primary.family === 6 ? 6 : 4
		};
	} catch {
		return null;
	}
}

function requestPinnedHttps(
	target: ResolvedHttpsTarget,
	method: 'HEAD' | 'GET',
	timeoutMs: number
): Promise<{ status: number; location?: string } | null> {
	return new Promise((resolve) => {
		const port = target.url.port ? Number(target.url.port) : 443;
		const req = https.request(
			{
				host: target.ip,
				port,
				family: target.family,
				method,
				path: `${target.url.pathname}${target.url.search}`,
				servername: target.url.hostname,
				headers: {
					host: target.url.host,
					'user-agent': 'unenshittify'
				},
				timeout: timeoutMs
			},
			(res) => {
				const status = res.statusCode ?? 0;
				const rawLoc = res.headers.location;
				const location = Array.isArray(rawLoc) ? rawLoc[0] : rawLoc;
				res.destroy();
				resolve({ status, location });
			}
		);
		req.on('timeout', () => {
			req.destroy();
			resolve(null);
		});
		req.on('error', () => {
			resolve(null);
		});
		req.end();
	});
}

const MAX_REDIRECT_HOPS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function checkUrlAccessible(rawUrl: string): Promise<boolean> {
	let currentUrl = rawUrl;
	for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
		const target = await resolveSafeHttpsTarget(currentUrl);
		if (!target) return false;

		let res = await requestPinnedHttps(target, 'HEAD', 4000);
		if (!res || (res.status >= 400 && !REDIRECT_STATUSES.has(res.status))) {
			res = await requestPinnedHttps(target, 'GET', 4500);
		}
		if (!res) return false;
		if (res.status >= 200 && res.status < 300) return true;

		if (REDIRECT_STATUSES.has(res.status) && res.location) {
			if (hop === MAX_REDIRECT_HOPS) return false;
			try {
				currentUrl = new URL(res.location, target.url).toString();
				continue;
			} catch {
				return false;
			}
		}
		return false;
	}
	return false;
}

function parseCsvLine(line: string): string[] {
	const out: string[] = [];
	let cur = '';
	let inQuotes = false;
	for (let i = 0; i < line.length; i++) {
		const ch = line[i];
		if (ch === '"') {
			if (inQuotes && line[i + 1] === '"') {
				cur += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (ch === ',' && !inQuotes) {
			out.push(cur.trim());
			cur = '';
		} else {
			cur += ch;
		}
	}
	out.push(cur.trim());
	return out;
}

async function inspectBomCsv(
	ownerRepo: string,
	branch: string,
	bomPaths: string[]
): Promise<{
	status: PreflightStatus;
	detail: string;
	items?: string[];
}> {
	if (bomPaths.length === 0) {
		return {
			status: 'fail',
			detail:
				'no BOM.csv found in repo (case-insensitive). add a BOM CSV with retailer links and unit costs.'
		};
	}

	const primary = bomPaths[0];
	const rawUrl = `https://raw.githubusercontent.com/${ownerRepo}/${encodeURIComponent(branch)}/${primary}`;
	const res = await fetch(rawUrl, { signal: AbortSignal.timeout(4500) }).catch(() => null);
	if (!res?.ok) {
		return {
			status: bomPaths.length > 1 ? 'warn' : 'fail',
			detail: `found ${primary} but couldn't read its CSV contents.`,
			...(bomPaths.length > 1 ? { items: bomPaths } : {})
		};
	}

	const text = (await res.text().catch(() => '')).trim();
	const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
	if (lines.length < 2) {
		return {
			status: 'fail',
			detail: `${primary} has no component rows.`,
			...(bomPaths.length > 1 ? { items: bomPaths } : {})
		};
	}

	const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
	const urlCol = headers.findIndex((h) => /(url|link|source|retailer|buy|supplier)/i.test(h));
	const costCol = headers.findIndex((h) => /(cost|price|unit|total|\$)/i.test(h));

	const dataRows = lines.slice(1).map(parseCsvLine);
	const missingUrl = dataRows.filter((cols) => {
		if (urlCol >= 0) return !URL_RE.test(cols[urlCol] ?? '');
		return !cols.some((c) => URL_RE.test(c));
	}).length;

	const missingCost = dataRows.filter((cols) => {
		if (costCol >= 0) return !/\d/.test(cols[costCol] ?? '');
		return !cols.some((c) => /^\s*\$?\d+(?:\.\d+)?\s*$/.test(c));
	}).length;

	if (missingUrl > 0 || missingCost > 0) {
		return {
			status: 'fail',
			detail: `${primary}: ${missingUrl > 0 ? `${missingUrl} row(s) missing retailer URL` : ''}${missingUrl > 0 && missingCost > 0 ? ', ' : ''}${missingCost > 0 ? `${missingCost} row(s) missing cost` : ''}.`,
			...(bomPaths.length > 1 ? { items: bomPaths } : {})
		};
	}

	if (bomPaths.length > 1) {
		return {
			status: 'warn',
			detail: `multiple BOM files found (${bomPaths.length}). verified ${primary} (${dataRows.length} components with URLs & costs).`,
			items: bomPaths
		};
	}

	return {
		status: 'pass',
		detail: `${primary} verified (${dataRows.length} components with retailer URLs and costs).`
	};
}

function summarizeReport(
	projectId: number,
	kind: 'software' | 'hardware',
	checks: PreflightCheck[],
	cached: boolean,
	startedAt: number
): PreflightReport {
	const pass = checks.filter((c) => c.status === 'pass').length;
	const warn = checks.filter((c) => c.status === 'warn').length;
	const fail = checks.filter((c) => c.status === 'fail').length;
	return {
		projectId,
		kind,
		checks,
		summary: {
			pass,
			warn,
			fail,
			canShip: fail === 0
		},
		cached,
		elapsedMs: Date.now() - startedAt
	};
}

function preflightCacheKey(project: PreflightProjectInput, journals: PreflightJournalInput[]): string {
	return createHash('sha256')
		.update(
			JSON.stringify({
				id: project.id,
				kind: project.kind,
				name: project.name,
				repo: project.repoUrl,
				demo: project.demoUrl,
				cover: project.coverImageUrl,
				journals: journals.map((j) => `${j.id}:${j.title.length}:${j.content.length}`)
			})
		)
		.digest('hex')
		.slice(0, 20);
}

export function hasValidPreflightCache(
	project: PreflightProjectInput,
	journals: PreflightJournalInput[]
): boolean {
	const key = preflightCacheKey(project, journals);
	const cached = reportCache.get(key);
	return Boolean(cached && cached.expiresAt > Date.now());
}

export async function runPreflightChecks(
	project: PreflightProjectInput,
	journals: PreflightJournalInput[],
	options: { bypassCache?: boolean } = {}
): Promise<PreflightReport> {
	const startedAt = Date.now();
	const contentDigest = preflightCacheKey(project, journals);

	if (!options.bypassCache) {
		const cached = reportCache.get(contentDigest);
		if (cached && cached.expiresAt > Date.now()) {
			return { ...cached.report, cached: true, elapsedMs: Date.now() - startedAt };
		}
	}

	const repoPromise = project.repoUrl
		? fetchRepoInspection(project.repoUrl)
		: Promise.resolve<RepoInspection>({
				ok: false,
				isPublic: false,
				fullName: null,
				defaultBranch: 'main',
				headSha: null,
				tree: []
			});

	const demoUrlPromise =
		project.kind === 'software' && project.demoUrl?.trim()
			? checkUrlAccessible(project.demoUrl)
			: Promise.resolve(null);

	const coverCheckPromise = project.coverImageUrl?.trim()
		? project.coverImageUrl.trim().startsWith('/')
			? Promise.resolve(true)
			: checkUrlAccessible(project.coverImageUrl)
		: Promise.resolve(false);

	const [repo, demoReachable, coverReachable] = await Promise.all([
		repoPromise,
		demoUrlPromise,
		coverCheckPromise
	]);

	const checks: PreflightCheck[] = [];

	// 1. Public Repo
	if (!project.repoUrl?.trim()) {
		checks.push({
			id: 'repo-public',
			rule: 'REPO',
			title: 'GitHub repository is public',
			status: 'fail',
			detail: 'add a public GitHub repository URL to your project.'
		});
	} else if (!repo.ok || !repo.isPublic) {
		checks.push({
			id: 'repo-public',
			rule: 'REPO',
			title: 'GitHub repository is public',
			status: 'fail',
			detail: 'could not find that public repo on GitHub. verify the URL and visibility.'
		});
	} else {
		checks.push({
			id: 'repo-public',
			rule: 'REPO',
			title: 'GitHub repository is public',
			status: 'pass',
			detail: `${repo.fullName} is public (${repo.defaultBranch}).`
		});
	}

	// 2. Demo URL (software)
	if (project.kind === 'software') {
		if (!project.demoUrl?.trim()) {
			checks.push({
				id: 'demo-url',
				rule: 'SOFTWARE',
				title: 'Demo URL is accessible',
				status: 'warn',
				detail: 'no demo URL saved on project yet — make sure to include a live demo link below.'
			});
		} else {
			checks.push({
				id: 'demo-url',
				rule: 'SOFTWARE',
				title: 'Demo URL is accessible',
				status: demoReachable ? 'pass' : 'fail',
				detail: demoReachable
					? `${project.demoUrl} responded cleanly.`
					: `${project.demoUrl} did not respond (4xx/timeout). check the link.`
			});
		}
	}

	// 3. Cover Image
	const coverIsGif = Boolean(project.coverImageUrl && /\.gif(\?|$)/i.test(project.coverImageUrl));
	checks.push({
		id: 'cover-image',
		rule: 'MEDIA',
		title: 'Cover image is a still project image',
		status: !project.coverImageUrl?.trim() || coverIsGif || !coverReachable ? 'fail' : 'pass',
		detail: !project.coverImageUrl?.trim()
			? 'add a cover image on your project page.'
			: coverIsGif
				? 'cover image cannot be a GIF — use a still PNG, JPG, or WebP.'
				: coverReachable
					? 'cover image loads cleanly.'
					: 'cover image URL could not be loaded.'
	});

	// 4. READMEs (case-insensitive, multiples allowed)
	const blobs = repo.tree.filter((t) => t.type === 'blob');
	const readmeFiles = blobs.filter((t) => README_RE.test(t.path));
	if (!repo.ok) {
		checks.push({
			id: 'readme-present',
			rule: 'DOCS',
			title: 'README.md present in repo',
			status: 'fail',
			detail: 'repo must be public before README can be checked.'
		});
	} else if (readmeFiles.length === 0) {
		checks.push({
			id: 'readme-present',
			rule: 'DOCS',
			title: 'README.md present in repo',
			status: 'fail',
			detail: 'no README found in the repository (case-insensitive).'
		});
	} else {
		const nonEmptyReadme = readmeFiles.some((f) => (f.size ?? 1) > 0);
		checks.push({
			id: 'readme-present',
			rule: 'DOCS',
			title: 'README.md present in repo',
			status: nonEmptyReadme ? 'pass' : 'fail',
			detail: nonEmptyReadme
				? readmeFiles.length > 1
					? `found ${readmeFiles.length} README files (${readmeFiles[0].path}, ...).`
					: `found ${readmeFiles[0].path}.`
				: `${readmeFiles[0].path} is empty.`
		});
	}

	// 5. Software code files OR Hardware CAD/PCB + BOM
	if (project.kind === 'software') {
		const codeFiles = blobs.filter((f) => CODE_EXT_RE.test(f.path) && (f.size ?? 1) > 0);
		checks.push({
			id: 'software-code',
			rule: 'SOFTWARE',
			title: 'Source code files in repo',
			status: !repo.ok || codeFiles.length === 0 ? 'fail' : 'pass',
			detail:
				codeFiles.length > 0
					? `found ${codeFiles.length} non-empty source file(s).`
					: 'no non-empty source code files found in the repository.'
		});
	} else {
		const stepFiles = blobs.filter((f) => CAD_STEP_RE.test(f.path));
		const cadSourceFiles = blobs.filter((f) => CAD_SOURCE_RE.test(f.path));
		const kicadComplete =
			blobs.some((f) => KICAD_SCH_RE.test(f.path) && (f.size ?? 1) > 0) &&
			blobs.some((f) => KICAD_PCB_RE.test(f.path) && (f.size ?? 1) > 0) &&
			blobs.some((f) => KICAD_PRO_RE.test(f.path) && (f.size ?? 1) > 0);
		const easyEdaFound = blobs.some(
			(f) => (EASYEDA_RE.test(f.path) || EASYEDA_JSON_RE.test(f.path)) && (f.size ?? 1) > 0
		);
		const emptyDesignFiles = [...stepFiles, ...cadSourceFiles].filter((f) => f.size === 0);

		const hasStep = stepFiles.some((f) => (f.size ?? 1) > 0);
		const hasCadSource = cadSourceFiles.some((f) => (f.size ?? 1) > 0);
		const hasStepAndSource = hasStep && hasCadSource;
		const hasPcb = kicadComplete || easyEdaFound;
		const hasPartialCad = (hasStep || hasCadSource) && !hasStepAndSource;

		let hwStatus: PreflightStatus = 'fail';
		let hwDetail = '';

		if (!repo.ok) {
			hwStatus = 'fail';
			hwDetail = 'repo must be public before CAD/PCB files can be checked.';
		} else if (emptyDesignFiles.length > 0) {
			hwStatus = 'fail';
			hwDetail = `empty design files found: ${emptyDesignFiles.map((f) => f.path).join(', ')}.`;
		} else if (hasStepAndSource && hasPcb) {
			hwStatus = 'pass';
			hwDetail = `verified ${stepFiles.length} .step, ${cadSourceFiles.length} CAD source, and ${kicadComplete ? 'KiCad' : 'EasyEDA'} PCB files.`;
		} else if (hasPcb && !hasStep && !hasCadSource) {
			hwStatus = 'pass';
			hwDetail = `verified ${kicadComplete ? 'KiCad' : 'EasyEDA'} PCB files (bare PCB project).`;
		} else if (hasPcb && hasPartialCad) {
			hwStatus = 'warn';
			hwDetail = `verified ${kicadComplete ? 'KiCad' : 'EasyEDA'} PCB files, but CAD is incomplete (${!hasStep ? 'missing .step' : 'missing editable CAD source'}).`;
		} else if (hasStepAndSource && !hasPcb) {
			hwStatus = 'pass';
			hwDetail = `verified ${stepFiles.length} .step and ${cadSourceFiles.length} CAD source files.`;
		} else {
			hwStatus = 'fail';
			const missingParts: string[] = [];
			if (!hasPcb)
				missingParts.push('PCB files (KiCad .kicad_sch/.kicad_pcb/.kicad_pro or EasyEDA .json/.epro)');
			if (!hasStepAndSource) missingParts.push('CAD (.step + editable source)');
			hwDetail = `provide at least one complete set — missing ${missingParts.join(' or ')}.`;
		}

		checks.push({
			id: 'hardware-files',
			rule: 'HARDWARE',
			title: 'CAD (.step + source) or PCB files present',
			status: hwStatus,
			detail: hwDetail
		});

		const bomPaths = blobs.filter((f) => BOM_CSV_RE.test(f.path)).map((f) => f.path);
		const bomRes =
			repo.ok && repo.fullName
				? await inspectBomCsv(repo.fullName, repo.defaultBranch, bomPaths)
				: { status: 'fail' as const, detail: 'repo must be public before BOM.csv can be checked.' };

		checks.push({
			id: 'hardware-bom',
			rule: 'HARDWARE',
			title: 'BOM.csv with retailer URLs & costs',
			status: bomRes.status,
			detail: bomRes.detail,
			...(bomRes.items ? { items: bomRes.items } : {})
		});
	}

	// 6. Journals & journal images
	const journalImageUrls: string[] = [];
	for (const j of journals) {
		for (const m of j.content.matchAll(IMAGE_MD_RE)) {
			if (m[1]) journalImageUrls.push(m[1]);
		}
	}
	if (journals.length === 0) {
		checks.push({
			id: 'journals-present',
			rule: 'JOURNAL',
			title: 'Build journals & images logged',
			status: 'fail',
			detail: 'no journal entries yet. log your build progress with photos before shipping.'
		});
	} else if (journalImageUrls.length === 0) {
		checks.push({
			id: 'journals-present',
			rule: 'JOURNAL',
			title: 'Build journals & images logged',
			status: 'warn',
			detail: `${journals.length} journal entry(s) found, but no embedded images were detected.`
		});
	} else {
		checks.push({
			id: 'journals-present',
			rule: 'JOURNAL',
			title: 'Build journals & images logged',
			status: 'pass',
			detail: `${journals.length} journal entry(s) with ${journalImageUrls.length} image(s).`
		});
	}

	const report = summarizeReport(project.id, project.kind, checks, false, startedAt);
	reportCache.set(contentDigest, { report, expiresAt: Date.now() + 10 * 60_000 });
	return report;
}
