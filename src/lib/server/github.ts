import { z } from 'zod';

/** checks a project's github repo: that it exists, whether it's public, and which license it has */

const API_URL = 'https://api.github.com';
const TIMEOUT_MS = 10_000;

// github's rules: owners are letters, digits and dashes (39 max), repos also allow . and _ (100 max).
// checking keeps anything odd, like an encoded slash, out of the api url
const OWNER_RE = /^[a-z\d][a-z\d-]{0,38}$/i;
const REPO_RE = /^[\w.-]{1,100}$/;

export type RepoCheck =
	| {
			ok: true;
			fullName: string;
			isPublic: boolean;
			license: string | null;
			defaultBranch: string;
	  }
	| { ok: false; reason: 'not_github' | 'not_found' | 'unavailable' };

/** owner and repo from a github link. www., a trailing slash, .git and deeper links like /tree/main are fine */
export function parseGithubRepo(url: string): { owner: string; repo: string } | null {
	let parsed: URL;
	try {
		parsed = new URL(url.trim());
	} catch {
		return null;
	}
	if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
	if (parsed.hostname !== 'github.com' && parsed.hostname !== 'www.github.com') return null;
	if (parsed.port || parsed.username || parsed.password) return null;

	const [owner = '', name = ''] = parsed.pathname.split('/').filter(Boolean);
	const repo = name.replace(/\.git$/, '');
	if (!OWNER_RE.test(owner) || !REPO_RE.test(repo) || repo === '.' || repo === '..') return null;
	return { owner, repo };
}

const repoSchema = z.object({
	full_name: z.string().min(1),
	private: z.boolean(),
	default_branch: z.string().nullish(),
	license: z.object({ spdx_id: z.string().nullish() }).nullish()
});

/** looks a repo up on github. without a token, private repos look just like missing ones. never throws */
export async function checkRepo(
	url: string,
	opts: { token?: string; fetchFn?: typeof fetch } = {}
): Promise<RepoCheck> {
	const { token, fetchFn = fetch } = opts;
	const repo = parseGithubRepo(url);
	if (!repo) return { ok: false, reason: 'not_github' };

	try {
		const headers: Record<string, string> = {
			accept: 'application/vnd.github+json',
			'user-agent': 'unenshittify'
		};
		if (token) headers.authorization = `Bearer ${token}`;
		const res = await fetchFn(`${API_URL}/repos/${repo.owner}/${repo.repo}`, {
			headers,
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (res.status === 404) return { ok: false, reason: 'not_found' };
		if (!res.ok) {
			// 403 and 429 are usually the rate limit: 60 an hour without a token
			console.warn('github repo check failed:', res.status);
			return { ok: false, reason: 'unavailable' };
		}
		const parsed = repoSchema.safeParse(await res.json().catch(() => null));
		if (!parsed.success) {
			console.warn('github sent unexpected json');
			return { ok: false, reason: 'unavailable' };
		}
		const spdx = parsed.data.license?.spdx_id;
		return {
			ok: true,
			fullName: parsed.data.full_name,
			isPublic: !parsed.data.private,
			// NOASSERTION means github found a license file but couldn't tell which license it is
			license: spdx && spdx !== 'NOASSERTION' ? spdx : null,
			defaultBranch: parsed.data.default_branch || 'main'
		};
	} catch (err) {
		console.warn('github repo check failed:', err instanceof Error ? err.message : err);
		return { ok: false, reason: 'unavailable' };
	}
}
