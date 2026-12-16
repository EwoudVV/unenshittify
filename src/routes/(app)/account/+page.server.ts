import { redirect } from '@sveltejs/kit';
import { getHackatimeConfig, getHcaConfig } from '#lib/server/auth/config.ts';
import type { PageServerLoad } from './$types';

const LOGIN_ERRORS = ['cancelled', 'expired', 'failed'] as const;
type LoginError = (typeof LOGIN_ERRORS)[number];

function isLoginError(value: string | null): value is LoginError {
	return (LOGIN_ERRORS as readonly string[]).includes(value ?? '');
}

// the layout already sets cache-control: private, no-store for every logged in page
export const load: PageServerLoad = ({ locals, url }) => {
	const error = url.searchParams.get('error');
	const user = locals.user;
	if (user) {
		redirect(303, '/settings');
	}
	return {
		user: null,
		error: isLoginError(error) ? error : null,
		loginOpen: getHcaConfig() !== null,
		hackatimeLinkOpen: getHackatimeConfig() !== null
	};
};
