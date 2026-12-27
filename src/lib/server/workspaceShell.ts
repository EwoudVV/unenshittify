import type { Cookies } from '@sveltejs/kit';
import { staffAccess } from './access.ts';
import { hasDatabase } from './auth/config.ts';
import { getPrisma } from './prisma.ts';
import { getSiteControlState } from './siteControls.ts';
import { fetchPublicSlackProfile } from './slackProfiles.ts';

export interface WorkspaceShellData {
	signedIn: boolean;
	userName: string | null;
	userFullName: string | null;
	userAvatar: string | null;
	rolls: number | null;
	projectCount: number;
	reviewCount: number;
	pitchCount: number;
	staff: {
		support: boolean;
		review: boolean;
		pitchReview: boolean;
		fulfillment: boolean;
		admin: boolean;
	};
	isTrueAdmin?: boolean;
	viewAsMaker?: boolean;
	siteBanner?: string | null;
}

export async function loadWorkspaceShell(
	locals: App.Locals,
	cookies?: Cookies
): Promise<WorkspaceShellData> {
	const siteBanner = getSiteControlState().banner;
	const user = locals.user;
	if (!user) {
		return {
			signedIn: false,
			userName: null,
			userFullName: null,
			userAvatar: null,
			rolls: null,
			projectCount: 0,
			reviewCount: 0,
			pitchCount: 0,
			staff: {
				support: false,
				review: false,
				pitchReview: false,
				fulfillment: false,
				admin: false
			},
			isTrueAdmin: false,
			viewAsMaker: false,
			siteBanner
		};
	}

	let rolls = 0;
	let projectCount = 0;
	let reviewCount = 0;
	let pitchCount = 0;
	let slackUsername = user.slackUsername;
	let slackAvatarUrl = user.slackAvatarUrl;
	const hasDb = hasDatabase();
	const prisma = hasDb ? getPrisma() : null;
	const accessPromise = hasDb ? staffAccess(user) : Promise.resolve(null);
	const needsProfileBackfill = Boolean(user.slackId && (!slackUsername || !slackAvatarUrl));

	const [access, balance, projects] = await Promise.all([
		accessPromise,
		prisma
			? prisma.rollBalance.findUnique({
					where: { userId: user.id },
					select: { balance: true }
				})
			: Promise.resolve(null),
		prisma
			? prisma.project.count({
					where: { userId: user.id, deletedAt: null }
				})
			: Promise.resolve(0)
	]);

	if (prisma) {
		rolls = balance ? Number(balance.balance) : 0;
		projectCount = projects;
		const [rc, pc] = await Promise.all([
			access?.quickCheck
				? prisma.ship.count({
						where: { status: 'pending', project: { isHidden: false, deletedAt: null } }
					})
				: Promise.resolve(0),
			access?.pitchReview
				? prisma.pitch.count({
						where: { status: 'pending' }
					})
				: Promise.resolve(0)
		]);
		reviewCount = rc;
		pitchCount = pc;
	}

	if (needsProfileBackfill && user.slackId && hasDatabase()) {
		const targetSlackId = user.slackId;
		void fetchPublicSlackProfile(targetSlackId)
			.then(async (fetchedProfile) => {
				if (!fetchedProfile) return;
				const nextUsername = slackUsername || fetchedProfile.name || null;
				const nextAvatar = slackAvatarUrl || fetchedProfile.avatar || null;
				if (nextUsername !== slackUsername || nextAvatar !== slackAvatarUrl) {
					await getPrisma().user.update({
						where: { id: user.id },
						data: {
							...(nextUsername ? { slackUsername: nextUsername } : {}),
							...(nextAvatar ? { slackAvatarUrl: nextAvatar } : {})
						}
					});
				}
			})
			.catch(() => {
				// non-fatal background backfill
			});
	}

	const fullName = `${user.firstName} ${user.lastName}`.trim();
	const username = slackUsername || user.firstName || 'maker';

	const isTrueAdmin = Boolean(access?.admin);
	const viewAsMaker = isTrueAdmin && cookies?.get('ue_view_as_maker') === '1';

	return {
		signedIn: true,
		userName: username,
		userFullName: fullName || username,
		userAvatar: slackAvatarUrl,
		rolls,
		projectCount,
		reviewCount,
		pitchCount,
		staff: viewAsMaker
			? {
					support: false,
					review: false,
					pitchReview: false,
					fulfillment: false,
					admin: false
				}
			: {
					support: Boolean(access?.quickCheck),
					review: Boolean(access?.review),
					pitchReview: Boolean(access?.pitchReview),
					fulfillment: Boolean(access?.fulfillment),
					admin: Boolean(access?.admin)
				},
		isTrueAdmin,
		viewAsMaker,
		siteBanner
	};
}
