import { getHcaConfig } from '#lib/server/auth/config.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	return {
		signedIn: Boolean(locals.user),
		loginOpen: getHcaConfig() !== null
	};
};
