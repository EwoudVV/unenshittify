import { json } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import {
	parseIdKindFilter,
	parseSearchScope,
	searchAdminRecords
} from '#lib/server/adminSearch.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	const { access } = await requireStaff(locals, 'admin');
	const q = (url.searchParams.get('q') ?? '').trim();
	const scope = parseSearchScope(url.searchParams.get('type'));
	const idKind = parseIdKindFilter(url.searchParams.get('kind'));
	if (!q) {
		return json({ projects: [], users: [], ids: [] }, { headers: { 'cache-control': 'no-store' } });
	}
	const result = await searchAdminRecords(q, scope, access, 8, idKind);
	return json(result, { headers: { 'cache-control': 'no-store' } });
};
