import { hasDatabase } from '#lib/server/auth/config.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, setHeaders }) => {
	// these pages show someone's own stuff, so no cache anywhere should keep a copy
	setHeaders({ 'cache-control': 'private, no-store' });

	const user = locals.user;
	if (!user) return { signedIn: false, rolls: null };

	let rolls = 0;
	if (hasDatabase()) {
		const balance = await getPrisma().rollBalance.findUnique({
			where: { userId: user.id },
			select: { balance: true }
		});
		rolls = balance ? Number(balance.balance) : 0;
	}
	return { signedIn: true, rolls };
};
