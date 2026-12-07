import { staffAccess } from './access.ts';
import { hasDatabase } from './auth/config.ts';
import { getPrisma } from './prisma.ts';
import { fetchPublicSlackProfile } from './slackProfiles.ts';

export interface WorkspaceShellData {
	signedIn: boolean;
	userName: string | null;
	userFullName: string | null;
	userAvatar: string | null;
	rolls: number | null;
	projectCount: number;
	reviewCount: number;
	staff: {
		support: boolean;
		review: boolean;
		fulfillment: boolean;
		admin: boolean;
	};
}

export async function loadWorkspaceShell(locals: App.Locals): Promise<WorkspaceShellData> {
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
			staff: { support: false, review: false, fulfillment: false, admin: false }
		};
	}

	let rolls = 0;
	let projectCount = 0;
	let reviewCount = 0;
	let slackUsername = user.slackUsername;
	let slackAvatarUrl = user.slackAvatarUrl;
	const access = hasDatabase() ? await staffAccess(user) : null;

	const needsProfileBackfill = Boolean(user.slackId && (!slackUsername || !slackAvatarUrl));

	const [dbStats, fetchedProfile] = await Promise.all([
		hasDatabase()
			? (async () => {
					const prisma = getPrisma();
					return Promise.all([
						prisma.rollBalance.findUnique({
							where: { userId: user.id },
							select: { balance: true }
						}),
						prisma.project.count({
							where: { userId: user.id, deletedAt: null }
						}),
						access?.quickCheck
							? prisma.ship.count({
									where: { status: 'pending', project: { isHidden: false, deletedAt: null } }
								})
							: Promise.resolve(0)
					]);
				})()
			: Promise.resolve(null),
		needsProfileBackfill && user.slackId
			? fetchPublicSlackProfile(user.slackId)
			: Promise.resolve(null)
	]);

	if (dbStats) {
		const [balance, projects, reviews] = dbStats;
		rolls = balance ? Number(balance.balance) : 0;
		projectCount = projects;
		reviewCount = reviews;
	}

	if (fetchedProfile && hasDatabase()) {
		const nextUsername = slackUsername || fetchedProfile.name || null;
		const nextAvatar = slackAvatarUrl || fetchedProfile.avatar || null;
		if (nextUsername !== slackUsername || nextAvatar !== slackAvatarUrl) {
			slackUsername = nextUsername;
			slackAvatarUrl = nextAvatar;
			try {
				await getPrisma().user.update({
					where: { id: user.id },
					data: {
						...(nextUsername ? { slackUsername: nextUsername } : {}),
						...(nextAvatar ? { slackAvatarUrl: nextAvatar } : {})
					}
				});
			} catch {
				// non-fatal if update fails concurrently
			}
		}
	}

	const fullName = `${user.firstName} ${user.lastName}`.trim();
	const username = slackUsername || user.firstName || 'maker';

	return {
		signedIn: true,
		userName: username,
		userFullName: fullName || username,
		userAvatar: slackAvatarUrl,
		rolls,
		projectCount,
		reviewCount,
		staff: {
			support: Boolean(access?.quickCheck),
			review: Boolean(access?.review),
			fulfillment: Boolean(access?.personalInfo),
			admin: Boolean(access?.admin)
		}
	};
}
