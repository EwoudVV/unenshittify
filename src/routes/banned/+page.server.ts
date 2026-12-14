import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user?.bannedAt) {
		redirect(303, '/');
	}
	return {
		bannedAt: locals.user.bannedAt.toISOString()
	};
};
