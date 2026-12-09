import { requireStaff } from '#lib/server/access.ts';
import type { PageServerLoad } from './$types';

// for admins and people with the team, log or fulfillment role. everyone else gets a 404, like the
// page isnt there
export const load: PageServerLoad = async ({ locals }) => {
	const { access } = await requireStaff(locals, 'adminPages');
	// only links to the pages they can open
	return { team: access.team, log: access.log, fulfillment: access.fulfillment };
};
