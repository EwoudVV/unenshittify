import { redirect } from '@sveltejs/kit';
import { loadGrantRequests } from '#lib/server/shop.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/shop');
	return {
		grants: await loadGrantRequests(locals.user.id)
	};
};
