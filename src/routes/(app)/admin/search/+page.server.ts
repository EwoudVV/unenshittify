import { requireStaff } from '#lib/server/access.ts';
import { parseSearchScope, searchAdminRecords } from '#lib/server/adminSearch.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { access } = await requireStaff(locals, 'adminPages');

	const q = (url.searchParams.get('q') ?? '').trim();
	const parsed = parseSearchScope(url.searchParams.get('type'));
	const scope = parsed === 'ids' ? 'all' : parsed;
	const { projects, users } = await searchAdminRecords(q, scope, access, 25);

	return {
		q,
		scope,
		projects,
		users,
		canOpenProject: access.quickCheck
	};
};
