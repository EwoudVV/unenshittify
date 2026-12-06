import { getHcaConfig } from '#lib/server/auth/config.ts';
import type { PageServerLoad } from './$types';

const LOGIN_ERRORS = ['cancelled', 'expired', 'failed'] as const;
type LoginError = (typeof LOGIN_ERRORS)[number];

function isLoginError(value: string | null): value is LoginError {
	return (LOGIN_ERRORS as readonly string[]).includes(value ?? '');
}

export const load: PageServerLoad = ({ locals, url, setHeaders }) => {
	// it shows someone's own email, so no cache anywhere should keep a copy
	setHeaders({ 'cache-control': 'private, no-store' });

	const error = url.searchParams.get('error');
	const user = locals.user;
	return {
		user: user
			? {
					firstName: user.firstName,
					lastName: user.lastName,
					email: user.email,
					slackLinked: Boolean(user.slackId),
					verificationStatus: user.verificationStatus,
					yswsEligible: user.yswsEligible
				}
			: null,
		error: isLoginError(error) ? error : null,
		loginOpen: getHcaConfig() !== null
	};
};
