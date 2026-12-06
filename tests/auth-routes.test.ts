import { isHttpError, isRedirect, type Cookies } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';

let config: { baseUrl: string; clientId: string; clientSecret: string } | null = null;

vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));
vi.mock('../src/lib/server/auth/config.ts', () => ({
	getHcaConfig: () => config,
	hasDatabase: () => true
}));

import { GET as login } from '../src/routes/auth/login/+server.ts';

function cookies(): Cookies {
	const jar = new Map<string, string>();
	return {
		get: (name: string) => jar.get(name),
		getAll: () => [],
		set: (name: string, value: string) => void jar.set(name, value),
		delete: (name: string) => void jar.delete(name),
		serialize: () => ''
	} as unknown as Cookies;
}

/** runs a route handler and returns whatever it threw (sveltekit redirects and errors are throws) */
async function thrown(fn: () => unknown): Promise<unknown> {
	try {
		await fn();
	} catch (err) {
		return err;
	}
	throw new Error('expected the handler to throw a redirect or an error');
}

function event(path: string, user: unknown = null) {
	return {
		url: new URL(`https://site.example${path}`),
		cookies: cookies(),
		locals: { user }
	} as never;
}

afterEach(() => {
	config = null;
});

describe('/auth/login', () => {
	it('redirects to hack club auth (sveltekit 3 needs the outside origin named)', async () => {
		config = { baseUrl: 'https://auth.example', clientId: 'c', clientSecret: 's' };
		const err = await thrown(() => login(event('/auth/login?next=/projects')));
		expect(isRedirect(err)).toBe(true);
		if (!isRedirect(err)) return;
		expect(err.status).toBe(303);
		const to = new URL(err.location);
		expect(to.origin + to.pathname).toBe('https://auth.example/oauth/authorize');
		expect(to.searchParams.get('redirect_uri')).toBe('https://site.example/auth/callback');
	});

	it('sends people who are already logged in straight to next', async () => {
		config = { baseUrl: 'https://auth.example', clientId: 'c', clientSecret: 's' };
		const err = await thrown(() => login(event('/auth/login?next=/projects', { id: 1 })));
		expect(isRedirect(err) && err.location).toBe('/projects');
	});

	it('answers 503 until the hca app is set up', async () => {
		const err = await thrown(() => login(event('/auth/login')));
		expect(isHttpError(err) && err.status).toBe(503);
	});
});
