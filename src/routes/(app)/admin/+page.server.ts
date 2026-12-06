import { requireStaff } from '#lib/server/access.ts';
import type { PageServerLoad } from './$types';

// admins only. everyone else gets a 404, like the page isnt there
export const load: PageServerLoad = async ({ locals }) => {
	await requireStaff(locals, 'admin');
	return {};
};
