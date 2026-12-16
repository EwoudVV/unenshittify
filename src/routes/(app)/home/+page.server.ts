import { getHcaConfig } from '#lib/server/auth/config.ts';
import { lookupSlackEmojis } from '#lib/server/emojis.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { fetchPublicSlackProfile } from '#lib/server/slackProfiles.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.user;
	if (!user) {
		return {
			signedIn: false as const,
			loginOpen: getHcaConfig() !== null
		};
	}

	const prisma = getPrisma();
	const [dbUser, projectsCount, ships, orders] = await Promise.all([
		prisma.user.findUnique({
			where: { id: user.id },
			select: {
				slackAvatarUrl: true,
				slackUsername: true,
				firstName: true,
				rollBalance: { select: { balance: true } }
			}
		}),
		prisma.project.count({ where: { userId: user.id, deletedAt: null } }),
		prisma.ship.findMany({
			where: { project: { userId: user.id, deletedAt: null } },
			select: { status: true, approvedHours: true }
		}),
		prisma.shopOrder.findMany({
			where: { userId: user.id },
			select: { status: true }
		})
	]);

	let avatarUrl = dbUser?.slackAvatarUrl ?? user.slackAvatarUrl ?? null;
	if (!avatarUrl && user.slackId) {
		try {
			const profile = await fetchPublicSlackProfile(user.slackId);
			if (profile?.avatar) avatarUrl = profile.avatar;
		} catch {
			// non-fatal
		}
	}

	const rawUsername = dbUser?.slackUsername?.trim() || user.slackUsername?.trim() || '';
	const greetingName = rawUsername ? `@${rawUsername}` : dbUser?.firstName || user.firstName || 'maker';

	let approvedHours = 0;
	let shipsPending = 0;
	let shipsApproved = 0;
	for (const s of ships) {
		if (s.status === 'approved' || s.status === 'approved_with_hours_cut') {
			shipsApproved += 1;
			approvedHours += Number(s.approvedHours ?? 0);
		} else if (s.status === 'pending') {
			shipsPending += 1;
		}
	}

	const ordersPending = orders.filter(
		(o) => o.status === 'pending' || o.status === 'approved'
	).length;

	return {
		signedIn: true as const,
		loginOpen: getHcaConfig() !== null,
		emojis: await lookupSlackEmojis(['yay']),
		greeting: {
			name: greetingName,
			avatarUrl
		},
		stats: {
			rolls: Number(dbUser?.rollBalance?.balance ?? 0),
			approvedHours: Math.round(approvedHours * 10) / 10,
			projectsCount,
			shipsTotal: ships.length,
			shipsPending,
			shipsApproved,
			ordersTotal: orders.length,
			ordersPending
		}
	};
};
