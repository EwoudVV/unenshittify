import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { hasDatabase } from '#lib/server/auth/config.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	await requireStaff(locals, 'team');
	const q = (url.searchParams.get('q') ?? '').trim();
	if (!q || !hasDatabase()) {
		return json({ candidates: [] }, { headers: { 'cache-control': 'no-store' } });
	}

	const prisma = getPrisma();
	const [existingTeam, users] = await Promise.all([
		prisma.teamMember.findMany({ select: { slackUserId: true } }),
		prisma.user.findMany({
			where: {
				slackId: { not: null },
				OR: [
					{ firstName: { contains: q, mode: 'insensitive' } },
					{ lastName: { contains: q, mode: 'insensitive' } },
					{ slackUsername: { contains: q, mode: 'insensitive' } },
					{ slackId: { equals: q, mode: 'insensitive' } }
				]
			},
			orderBy: { createdAt: 'desc' },
			take: 10,
			select: {
				id: true,
				firstName: true,
				lastName: true,
				slackId: true,
				slackUsername: true,
				slackAvatarUrl: true
			}
		})
	]);

	const onTeam = new Set(existingTeam.map((m) => m.slackUserId));
	const candidates = users
		.filter((u): u is typeof u & { slackId: string } => Boolean(u.slackId) && !onTeam.has(u.slackId!))
		.map((u) => ({
			id: u.id,
			name: `${u.firstName} ${u.lastName}`.trim() || u.slackUsername || u.slackId,
			slackId: u.slackId,
			slackUsername: u.slackUsername,
			avatar: u.slackAvatarUrl
		}));

	return json({ candidates }, { headers: { 'cache-control': 'no-store' } });
};
