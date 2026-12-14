import type { ShopRegion } from '@prisma/client';
import { fail, redirect } from '@sveltejs/kit';
import { staffAccess } from '#lib/server/access.ts';
import { getHackatimeConfig } from '#lib/server/auth/config.ts';
import { listUserPasskeys } from '#lib/server/passkeys.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { SHOP_REGIONS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.user;
	if (!user) redirect(303, '/account');

	const db = getPrisma();
	const access = await staffAccess(user);
	const [dbUser, balance, projectCount, orderCount, passkeys] = await Promise.all([
		db.user.findUnique({
			where: { id: user.id },
			select: {
				githubUsername: true,
				shopUnlocked: true,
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
		access.admin ? listUserPasskeys(user.id) : Promise.resolve([])
	]);

	return {
		profile: {
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
			slackLinked: Boolean(user.slackId),
			slackUsername: user.slackUsername,
			slackAvatarUrl: user.slackAvatarUrl,
			githubUsername: dbUser?.githubUsername ?? null,
			hackatimeLinked: Boolean(user.hackatimeId),
			verificationStatus: user.verificationStatus,
			yswsEligible: user.yswsEligible,
			shopUnlocked: dbUser?.shopUnlocked ?? false,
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
		isAdmin: access.admin,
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

		const str = (key: string, max: number) => String(form.get(key) ?? '').trim().slice(0, max);

		const addressLine1 = str('addressLine1', 200) || null;
		const addressLine2 = str('addressLine2', 200) || null;
		const city = str('city', 100) || null;
		const stateProvince = str('stateProvince', 100) || null;
		const zipCode = str('zipCode', 20) || null;
		const country = str('country', 100) || null;

		await getPrisma().user.update({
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
	}
};
