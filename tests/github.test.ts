import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkRepo, parseGithubRepo } from '../src/lib/server/github.ts';

/** a pretend github api that gives the same answer every time and remembers what it was asked */
function fakeGithub(status = 200, body: unknown = repoBody()) {
	const calls: { url: string; init: RequestInit }[] = [];
	const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
		calls.push({ url: String(input), init: init ?? {} });
		const text = typeof body === 'string' ? body : JSON.stringify(body);
		return new Response(text, { status });
	}) as typeof fetch;
	return { fetchFn, calls };
}

/** the parts of a real /repos/{owner}/{repo} answer that matter, plus some that don't */
function repoBody(overrides: Record<string, unknown> = {}) {
	return {
		id: 1296269,
		name: 'notes-app',
		full_name: 'Example/notes-app',
		private: false,
		visibility: 'public',
		default_branch: 'main',
		html_url: 'https://github.com/Example/notes-app',
		license: {
			key: 'mit',
			name: 'MIT License',
			spdx_id: 'MIT',
			url: 'https://api.github.com/licenses/mit',
			node_id: 'MDc6TGljZW5zZW1pdA=='
		},
		...overrides
	};
}

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('parseGithubRepo', () => {
	it('reads owner and repo from the usual kinds of links', () => {
		const repo = { owner: 'example', repo: 'notes-app' };
		for (const url of [
			'https://github.com/example/notes-app',
			'https://www.github.com/example/notes-app',
			'https://github.com/example/notes-app/',
			'https://github.com/example/notes-app.git',
			'https://github.com/example/notes-app.git/',
			'https://github.com/example/notes-app/tree/main/src',
			'https://github.com/example/notes-app/blob/main/README.md#setup',
			'https://github.com/example/notes-app?tab=readme-ov-file',
			'http://github.com/example/notes-app',
			'HTTPS://GitHub.com/example/notes-app',
			'  https://github.com/example/notes-app  '
		]) {
			expect(parseGithubRepo(url), url).toEqual(repo);
		}
		expect(parseGithubRepo('https://github.com/Some-Org/my_repo.v2')).toEqual({
			owner: 'Some-Org',
			repo: 'my_repo.v2'
		});
	});

	it('refuses other sites, missing parts and anything that is not http(s)', () => {
		for (const url of [
			'',
			'not a url',
			'github.com/example/notes-app',
			'git@github.com:example/notes-app.git',
			'ssh://git@github.com/example/notes-app.git',
			'ftp://github.com/example/notes-app',
			'javascript:alert(1)//github.com/example/notes-app',
			'https://gitlab.com/example/notes-app',
			'https://gist.github.com/example/abc123',
			'https://github.com.evil.example/example/notes-app',
			'https://evilgithub.com/example/notes-app',
			'https://github.com',
			'https://github.com/',
			'https://github.com/example',
			'https://github.com/example/',
			'https://github.com/example/.git',
			'https://github.com/example/..git',
			'https://github.com:8443/example/notes-app',
			'https://someone@github.com/example/notes-app',
			'https://github.com/exa%2Fmple/notes-app',
			'https://github.com/example/notes%3Fapp',
			'https://github.com/-example/notes-app'
		]) {
			expect(parseGithubRepo(url), url).toBeNull();
		}
	});
});

describe('checkRepo', () => {
	it('reads the name, visibility and license', async () => {
		const { fetchFn, calls } = fakeGithub();
		expect(await checkRepo('https://github.com/example/notes-app.git', { fetchFn })).toEqual({
			ok: true,
			fullName: 'Example/notes-app',
			isPublic: true,
			license: 'MIT',
			defaultBranch: 'main'
		});
		expect(calls).toHaveLength(1);
		expect(calls[0].url).toBe('https://api.github.com/repos/example/notes-app');
	});

	it('reads the default branch, and guesses main if github leaves it out', async () => {
		const trunk = fakeGithub(200, repoBody({ default_branch: 'trunk' }));
		expect(
			await checkRepo('https://github.com/example/notes-app', { fetchFn: trunk.fetchFn })
		).toMatchObject({ ok: true, defaultBranch: 'trunk' });
		const none = fakeGithub(200, repoBody({ default_branch: undefined }));
		expect(
			await checkRepo('https://github.com/example/notes-app', { fetchFn: none.fetchFn })
		).toMatchObject({ ok: true, defaultBranch: 'main' });
	});

	it('sends the right headers, and the token only when there is one', async () => {
		const without = fakeGithub();
		await checkRepo('https://github.com/example/notes-app', { fetchFn: without.fetchFn });
		const plain = new Headers(without.calls[0].init.headers);
		expect(plain.get('accept')).toBe('application/vnd.github+json');
		expect(plain.get('user-agent')).toBe('unenshittify');
		expect(plain.has('authorization')).toBe(false);
		expect(without.calls[0].init.signal).toBeInstanceOf(AbortSignal);

		const withToken = fakeGithub();
		await checkRepo('https://github.com/example/notes-app', {
			token: 'ghp_test',
			fetchFn: withToken.fetchFn
		});
		expect(new Headers(withToken.calls[0].init.headers).get('authorization')).toBe(
			'Bearer ghp_test'
		);
	});

	it('marks private repos and treats an unknown or missing license as none', async () => {
		const url = 'https://github.com/example/notes-app';
		const cases: [Record<string, unknown>, boolean, string | null][] = [
			[{ private: true, visibility: 'private' }, false, 'MIT'],
			[{ license: null }, true, null],
			[{ license: undefined }, true, null],
			[{ license: { key: 'other', name: 'Other', spdx_id: 'NOASSERTION', url: null } }, true, null],
			[{ license: { key: 'other', name: 'Other', spdx_id: null } }, true, null],
			[{ license: { key: 'apache-2.0', spdx_id: 'Apache-2.0' } }, true, 'Apache-2.0']
		];
		for (const [overrides, isPublic, license] of cases) {
			const { fetchFn } = fakeGithub(200, repoBody(overrides));
			expect(await checkRepo(url, { fetchFn })).toMatchObject({ ok: true, isPublic, license });
		}
	});

	it('refuses links that are not github without asking', async () => {
		const { fetchFn, calls } = fakeGithub();
		expect(await checkRepo('https://gitlab.com/example/notes-app', { fetchFn })).toEqual({
			ok: false,
			reason: 'not_github'
		});
		expect(calls).toHaveLength(0);
	});

	it('says not_found for a 404, which is also how private repos look without a token', async () => {
		const { fetchFn } = fakeGithub(404, { message: 'Not Found', status: '404' });
		expect(await checkRepo('https://github.com/example/secret', { fetchFn })).toEqual({
			ok: false,
			reason: 'not_found'
		});
	});

	it('says unavailable for rate limits, outages, junk and network errors', async () => {
		const url = 'https://github.com/example/notes-app';
		const answers = [
			fakeGithub(403, { message: 'API rate limit exceeded for 203.0.113.7.' }),
			fakeGithub(429, { message: 'You have exceeded a secondary rate limit.' }),
			fakeGithub(500, 'oops'),
			fakeGithub(200, '<html>unicorn</html>'),
			fakeGithub(200, { full_name: 'Example/notes-app' }),
			fakeGithub(200, repoBody({ license: 'MIT' }))
		];
		for (const { fetchFn } of answers) {
			expect(await checkRepo(url, { fetchFn })).toEqual({ ok: false, reason: 'unavailable' });
		}
		expect(console.warn).toHaveBeenCalledWith('github repo check failed:', 403);

		for (const error of [
			new TypeError('fetch failed'),
			new DOMException('The operation timed out.', 'TimeoutError')
		]) {
			const fetchFn = (async () => {
				throw error;
			}) as typeof fetch;
			expect(await checkRepo(url, { fetchFn })).toEqual({ ok: false, reason: 'unavailable' });
		}
	});

	it('gives up after 10 seconds', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');
		await checkRepo('https://github.com/example/notes-app', { fetchFn: fakeGithub().fetchFn });
		expect(timeout).toHaveBeenCalledWith(10_000);
	});
});
