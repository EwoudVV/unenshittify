import { KAIROS_API_KEY } from '$app/env/private';
import type { ShopRegion } from '@prisma/client';
import { error, fail, redirect } from '@sveltejs/kit';
import { staffAccess } from '#lib/server/access.ts';
import { getHackatimeConfig } from '#lib/server/auth/config.ts';
import { HCA_SENDS_ADDRESS } from '#lib/server/auth/hca.ts';
import { hasPasskeyRegProof, listUserPasskeys } from '#lib/server/passkeys.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import {
	createUserApiKey,
	listUserApiKeys,
	MAX_ACTIVE_API_KEYS,
	revokeUserApiKey
} from '#lib/server/publicApi.ts';
import { SHOP_REGIONS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

const VALID_SECTIONS = new Set([
	'account',
	'shipping',
	'accessibility',
	'appearance',
	'services',
	'developers',
	'security'
]);

const hackatimeNameCache = new Map<string, { name: string | null; expiresAt: number }>();

async function fetchHackatimeUsername(hackatimeId: string): Promise<string | null> {
	const cached = hackatimeNameCache.get(hackatimeId);
	if (cached && cached.expiresAt > Date.now()) {
		return cached.name;
	}
	try {
		const res = await fetch(
			`https://hackatime.hackclub.com/api/v1/users/${encodeURIComponent(hackatimeId)}/stats`,
			{
				headers: { accept: 'application/json' },
				signal: AbortSignal.timeout(2500)
			}
		);
		if (!res.ok) return cached?.name ?? null;
		const json = (await res.json()) as { data?: { username?: string } };
		const uname = json?.data?.username?.trim() || null;
		hackatimeNameCache.set(hackatimeId, { name: uname, expiresAt: Date.now() + 5 * 60_000 });
		return uname;
	} catch {
		return cached?.name ?? null;
	}
}

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = locals.user;
	if (!user) redirect(303, '/account');

	const rawSection = params.section?.trim() || 'account';
	if (!VALID_SECTIONS.has(rawSection)) {
		error(404, 'Not found');
	}

	const db = getPrisma();
	const access = await staffAccess(user);
	if (rawSection === 'security' && !access.admin) {
		error(404, 'Not found');
	}

	const [dbUser, balance, projectCount, orderCount, passkeys, apiKeys, hackatimeUsername] =
		await Promise.all([
			db.user.findUnique({
				where: { id: user.id },
				select: {
					githubUsername: true,
					preferredHoursSource: true,
					birthday: true,
					shopRegion: true,
					addressLine1: true,
					addressLine2: true,
					city: true,
					stateProvince: true,
					zipCode: true,
					country: true
				}
			}),
			db.rollBalance.findUnique({ where: { userId: user.id }, select: { balance: true } }),
			db.project.count({ where: { userId: user.id, deletedAt: null } }),
			db.shopOrder.count({ where: { userId: user.id } }),
			access.admin ? listUserPasskeys(user.id) : Promise.resolve([]),
			listUserApiKeys(user.id),
			user.hackatimeId ? fetchHackatimeUsername(user.hackatimeId) : Promise.resolve(null)
		]);

	return {
		section: rawSection as
			| 'account'
			| 'shipping'
			| 'accessibility'
			| 'appearance'
			| 'services'
			| 'developers'
			| 'security',
		profile: {
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
			slackLinked: Boolean(user.slackId),
			slackUsername: user.slackUsername,
			slackAvatarUrl: user.slackAvatarUrl,
			githubUsername: dbUser?.githubUsername ?? null,
			hackatimeLinked: Boolean(user.hackatimeId),
			hackatimeId: user.hackatimeId ?? null,
			hackatimeUsername,
			verificationStatus: user.verificationStatus,
			yswsEligible: user.yswsEligible,
			// a birthday can also come from the ship page, so it only means hca has the address
			// once the app asks hca for it
			shippingManagedByHca: HCA_SENDS_ADDRESS && Boolean(dbUser?.birthday),
			shopRegion: dbUser?.shopRegion ?? ('row' as const),
			rolls: balance ? Number(balance.balance) : 0,
			projectCount,
			orderCount,
			address: {
				line1: dbUser?.addressLine1 ?? '',
				line2: dbUser?.addressLine2 ?? '',
				city: dbUser?.city ?? '',
				stateProvince: dbUser?.stateProvince ?? '',
				zipCode: dbUser?.zipCode ?? '',
				country: dbUser?.country ?? ''
			}
		},
		hackatimeLinkOpen: getHackatimeConfig() !== null,
		kairosEnabled: Boolean((KAIROS_API_KEY ?? '').trim()),
		preferredHoursSource: (!user.slackId
			? 'hackatime'
			: dbUser?.preferredHoursSource === 'hackatime' && user.hackatimeId
				? 'hackatime'
				: 'kairos') as 'kairos' | 'hackatime',
		isAdmin: access.admin,
		apiRoles: {
			support: access.quickCheck,
			review: access.review,
			fulfillment: access.fulfillment,
			admin: access.admin
		},
		maxActiveApiKeys: MAX_ACTIVE_API_KEYS,
		apiKeys: apiKeys.map((k) => ({
			id: k.id,
			name: k.name,
			keyPrefix: k.keyPrefix,
			createdAt: k.createdAt.toISOString(),
			lastUsedAt: k.lastUsedAt ? k.lastUsedAt.toISOString() : null,
			revokedAt: k.revokedAt ? k.revokedAt.toISOString() : null
		})),
		hasPasskeyReauthProof: access.admin ? hasPasskeyRegProof(user.id) : false,
		passkeyReauthStatus: url.searchParams.get('passkey_reauth'),
		passkeys: passkeys.map((pk) => ({
			id: pk.id,
			name: pk.name,
			createdAt: pk.createdAt.toISOString(),
			lastUsedAt: pk.lastUsedAt ? pk.lastUsedAt.toISOString() : null
		}))
	};
};

export const actions: Actions = {
	save: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/account');
		const form = await request.formData();

		const regionRaw = String(form.get('shopRegion') ?? '').trim();
		if (!(SHOP_REGIONS as readonly string[]).includes(regionRaw)) {
			return fail(400, { error: 'pick a valid shop region.' });
		}

		const prisma = getPrisma();
		const existing = await prisma.user.findUnique({
			where: { id: locals.user.id },
			select: { birthday: true }
		});
		if (HCA_SENDS_ADDRESS && existing?.birthday) {
			await prisma.user.update({
				where: { id: locals.user.id },
				data: { shopRegion: regionRaw as ShopRegion }
			});
			return { saved: true };
		}

		const str = (key: string, max: number) => String(form.get(key) ?? '').trim().slice(0, max);

		const addressLine1 = str('addressLine1', 200) || null;
		const addressLine2 = str('addressLine2', 200) || null;
		const city = str('city', 100) || null;
		const stateProvince = str('stateProvince', 100) || null;
		const zipCode = str('zipCode', 20) || null;
		const country = str('country', 100) || null;

		await prisma.user.update({
			where: { id: locals.user.id },
			data: {
				shopRegion: regionRaw as ShopRegion,
				addressLine1,
				addressLine2,
				city,
				stateProvince,
				zipCode,
				country
			}
		});

		return { saved: true };
	},

	setTracker: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/account');
		const form = await request.formData();
		const source = String(form.get('source') ?? '').trim();
		if (source !== 'kairos' && source !== 'hackatime') {
			return fail(400, { error: 'pick a valid time tracker.' });
		}
		if (source === 'kairos' && !locals.user.slackId) {
			return fail(400, { error: 'link slack on hack club auth first to use kairos.' });
		}
		if (source === 'hackatime' && !locals.user.hackatimeId) {
			return fail(400, { error: 'link hackatime via oauth first.' });
		}
		await getPrisma().user.update({
			where: { id: locals.user.id },
			data: { preferredHoursSource: source }
		});
		return { trackerSaved: source };
	},

	createApiKey: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/account');
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		const res = await createUserApiKey(locals.user.id, name);
		if (!res.ok) {
			return fail(400, {
				apiKeyError:
					res.reason === 'limit_reached'
						? `you can have at most ${MAX_ACTIVE_API_KEYS} active api keys. revoke one first.`
						: 'give your api key a short name first.'
			});
		}
		return {
			createdApiKey: {
				id: res.key.id,
				name: res.key.name,
				keyPrefix: res.key.keyPrefix,
				rawKey: res.rawKey
			}
		};
	},

	revokeApiKey: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/account');
		const form = await request.formData();
		const keyId = Number.parseInt(String(form.get('keyId') ?? ''), 10);
		if (!Number.isFinite(keyId) || keyId <= 0) {
			return fail(400, { apiKeyError: 'invalid api key.' });
		}
		const revoked = await revokeUserApiKey(locals.user.id, keyId);
		if (!revoked) {
			return fail(404, { apiKeyError: 'api key not found or already revoked.' });
		}
		return { revokedApiKeyId: keyId };
	}
};
