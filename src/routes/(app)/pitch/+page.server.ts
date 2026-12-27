import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const search = url.search || '';
	redirect(308, `/projects/pitch/new${search}`);
};
