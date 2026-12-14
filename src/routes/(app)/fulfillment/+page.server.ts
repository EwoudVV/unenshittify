import { orderLabel } from '#lib/shop.ts';
import { requireStaff } from '#lib/server/access.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { loadFulfillmentQueue } from '#lib/server/shop.ts';
import { fetchPublicSlackProfile } from '#lib/server/slackProfiles.ts';
import type { PageServerLoad } from './$types';

type QueueOrder = Awaited<ReturnType<typeof loadFulfillmentQueue>>['waiting'][number];

// the shopkeeper's queue (fulfillment and admins). everyone else gets a 404, like it isnt there
export const load: PageServerLoad = async ({ locals, url }) => {
	const { access } = await requireStaff(locals, 'fulfillment');
	const { waiting, done } = await loadFulfillmentQueue();

	// Backfill missing Slack avatars/usernames for queue makers so real PFPs render
	const allOrders = [...waiting, ...done];
	const missingUsers = new Map<string, number>();
	for (const order of allOrders) {
		const u = order.user as {
			id?: number;
			slackId?: string | null;
			slackAvatarUrl?: string | null;
			slackUsername?: string | null;
		};
		if (u.slackId && (!u.slackAvatarUrl || !u.slackUsername) && typeof u.id === 'number') {
			missingUsers.set(u.slackId, u.id);
		}
	}

	const backfilled = new Map<string, { avatar: string | null; name: string | null }>();
	if (missingUsers.size > 0) {
		await Promise.all(
			Array.from(missingUsers.entries())
				.slice(0, 12)
				.map(async ([slackId, userId]) => {
					try {
						const profile = await fetchPublicSlackProfile(slackId);
						if (!profile) return;
						backfilled.set(slackId, { avatar: profile.avatar, name: profile.name });
						const prisma = getPrisma();
						if (prisma.user?.update) {
							await prisma.user.update({
								where: { id: userId },
								data: {
									...(profile.avatar ? { slackAvatarUrl: profile.avatar } : {}),
									...(profile.name ? { slackUsername: profile.name } : {})
								}
							});
						}
					} catch {
						// non-fatal if Slack profile lookup fails
					}
				})
		);
	}

	const row = (order: QueueOrder) => {
		const u = order.user as {
			slackId?: string | null;
			slackUsername?: string | null;
			slackAvatarUrl?: string | null;
		};
		const extra = u.slackId ? backfilled.get(u.slackId) : undefined;
		return {
			id: order.id,
			orderKind: order.orderKind,
			status: order.status,
			requestedAt: order.requestedAt.toISOString(),
			who: `${order.user.firstName} ${order.user.lastName}`.trim(),
			whoHandle: u.slackUsername ?? extra?.name ?? null,
			whoAvatar: u.slackAvatarUrl ?? extra?.avatar ?? null,
			what:
				order.orderKind === 'hw_grant'
					? (() => {
							const pName = order.project?.name ?? 'project';
							const shortName =
								pName.length > 16 ? `${pName.slice(0, 15).trimEnd()}...` : pName;
							return `hardware grant · ${shortName} ($${order.totalRolls.toFixed(2)})`;
						})()
					: orderLabel(order.shopItem.name, order.quantity, order.shopItem.kind, order.options),
			itemKind: order.orderKind === 'hw_grant' ? 'hw_grant' : (order.shopItem.kind ?? 'physical'),
			itemImage: (order.shopItem as { imageUrl?: string | null }).imageUrl ?? null,
			rolls: order.totalRolls,
			region: order.region,
			project: order.project
		};
	};

	return {
		waiting: waiting.map(row),
		done: done.map(row),
		// the staff project page needs the quick check, so people with only fulfillment get the name
		projectLinks: access.quickCheck,
		decided: url.searchParams.get('done')
	};
};
