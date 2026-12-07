import { Prisma, type User } from '@prisma/client';
import { getPrisma } from '../prisma.ts';
import { fetchPublicSlackProfile } from '../slackProfiles.ts';
import { isYswsEligible, splitName, type HcaUserInfo } from './hca.ts';

function isSlackIdTaken(err: unknown): boolean {
	if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return false;
	const target = (err.meta as { target?: unknown } | undefined)?.target;
	const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
	return fields.some((f) => f.includes('slack_id') || f.includes('slackId'));
}

/**
 * makes or updates the users row for someone who just logged in. every login refreshes
 * their name, email, slack id, slack username/avatar and eligibility
 */
export async function upsertUserFromHca(
	info: HcaUserInfo,
	opts: { fetchFn?: typeof fetch } = {}
): Promise<User> {
	const prisma = getPrisma();
	const { first, last } = splitName(info);
	const slackId = info.slack_id || null;
	const slackProfile = slackId
		? await fetchPublicSlackProfile(slackId, { fetchFn: opts.fetchFn })
		: null;

	const data = {
		email: info.email,
		firstName: first,
		lastName: last,
		slackId,
		...(slackProfile?.name ? { slackUsername: slackProfile.name } : {}),
		...(slackProfile?.avatar ? { slackAvatarUrl: slackProfile.avatar } : {}),
		verificationStatus: info.verification_status ?? null,
		yswsEligible: isYswsEligible(info)
	};

	try {
		return await prisma.user.upsert({
			where: { hcaId: info.sub },
			create: { hcaId: info.sub, ...data },
			update: data
		});
	} catch (err) {
		if (!isSlackIdTaken(err)) throw err;
		// another account already has this slack id. let them in without it instead of failing,
		// and leave a trace so someone can look at the duplicate
		console.warn(
			`slack id ${data.slackId} is already on another user; logging ${info.sub} in without it`
		);
		const withoutSlack = {
			email: info.email,
			firstName: first,
			lastName: last,
			slackId: null,
			verificationStatus: info.verification_status ?? null,
			yswsEligible: isYswsEligible(info)
		};
		return prisma.user.upsert({
			where: { hcaId: info.sub },
			create: { hcaId: info.sub, ...withoutSlack },
			update: withoutSlack
		});
	}
}
