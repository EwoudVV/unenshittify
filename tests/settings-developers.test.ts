import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	createUserApiKey: vi.fn(),
	revokeUserApiKey: vi.fn(),
	listUserApiKeys: vi.fn(async () => [])
}));

vi.mock('$app/env/private', () => ({
	KAIROS_API_KEY: ''
}));
vi.mock('#lib/server/access.ts', () => ({
	staffAccess: vi.fn(async () => ({
		quickCheck: false,
		review: false,
		fulfillment: false,
		adminPages: false,
		admin: false
	}))
}));
vi.mock('#lib/server/auth/config.ts', () => ({
	getHackatimeConfig: () => null
}));
vi.mock('#lib/server/auth/hca.ts', () => ({
	HCA_SENDS_ADDRESS: false
}));
vi.mock('#lib/server/passkeys.ts', () => ({
	hasPasskeyRegProof: () => false,
	listUserPasskeys: async () => []
}));
vi.mock('#lib/server/prisma.ts', () => ({
	getPrisma: () => ({})
}));
vi.mock('#lib/server/publicApi.ts', () => ({
	MAX_ACTIVE_API_KEYS: 5,
	createUserApiKey: mocks.createUserApiKey,
	revokeUserApiKey: mocks.revokeUserApiKey,
	listUserApiKeys: mocks.listUserApiKeys
}));

import { actions } from '../src/routes/(app)/settings/[[section]]/+page.server.ts';

function formRequest(fields: Record<string, string>) {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) fd.set(k, v);
	return new Request('https://example.com/settings/developers', { method: 'POST', body: fd });
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe('settings developers API key actions', () => {
	it('creates a named API key and returns the one-time raw key', async () => {
		mocks.createUserApiKey.mockResolvedValueOnce({
			ok: true,
			key: { id: 10, name: 'my bot', keyPrefix: 'ue_live_abc123', createdAt: new Date() },
			rawKey: 'ue_live_abc123_secret'
		});
		const res = await actions.createApiKey({
			locals: { user: { id: 42 } },
			request: formRequest({ name: 'my bot' })
		} as never);
		expect(mocks.createUserApiKey).toHaveBeenCalledWith(42, 'my bot');
		expect(res).toEqual({
			createdApiKey: {
				id: 10,
				name: 'my bot',
				keyPrefix: 'ue_live_abc123',
				rawKey: 'ue_live_abc123_secret'
			}
		});
	});

	it('returns 400 when name is empty or limit is reached', async () => {
		mocks.createUserApiKey.mockResolvedValueOnce({ ok: false, reason: 'invalid_name' });
		const empty = await actions.createApiKey({
			locals: { user: { id: 42 } },
			request: formRequest({ name: '   ' })
		} as never);
		expect((empty as { status: number }).status).toBe(400);

		mocks.createUserApiKey.mockResolvedValueOnce({ ok: false, reason: 'limit_reached' });
		const capped = await actions.createApiKey({
			locals: { user: { id: 42 } },
			request: formRequest({ name: 'sixth key' })
		} as never);
		expect((capped as { status: number }).status).toBe(400);
	});

	it('revokes an owned API key and handles missing keys', async () => {
		mocks.revokeUserApiKey.mockResolvedValueOnce(true);
		const ok = await actions.revokeApiKey({
			locals: { user: { id: 42 } },
			request: formRequest({ keyId: '10' })
		} as never);
		expect(mocks.revokeUserApiKey).toHaveBeenCalledWith(42, 10);
		expect(ok).toEqual({ revokedApiKeyId: 10 });

		mocks.revokeUserApiKey.mockResolvedValueOnce(false);
		const missing = await actions.revokeApiKey({
			locals: { user: { id: 42 } },
			request: formRequest({ keyId: '999' })
		} as never);
		expect((missing as { status: number }).status).toBe(404);
	});
});
