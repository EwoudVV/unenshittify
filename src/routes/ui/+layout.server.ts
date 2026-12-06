import { error } from '@sveltejs/kit';
import { getUiPassword, isUiSessionValid, UI_COOKIE_NAME } from '#lib/server/uiAuth.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ cookies }) => {
	if (!getUiPassword()) {
		error(404, 'Not found');
	}
	return {
		configured: true,
		authorized: isUiSessionValid(cookies.get(UI_COOKIE_NAME))
	};
};
