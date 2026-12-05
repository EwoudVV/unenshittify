import { getUiPassword, isUiSessionValid, UI_COOKIE_NAME } from '#lib/server/uiAuth.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ cookies }) => {
	const configured = Boolean(getUiPassword());
	const authorized = configured && isUiSessionValid(cookies.get(UI_COOKIE_NAME));
	return {
		configured,
		authorized
	};
};
