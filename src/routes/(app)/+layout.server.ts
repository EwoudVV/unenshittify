import { loadWorkspaceShell } from '#lib/server/workspaceShell.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, setHeaders, cookies, depends }) => {
	depends('app:shell');
	// these pages show someone's own stuff, so no cache anywhere should keep a copy
	setHeaders({ 'cache-control': 'private, no-store' });
	return loadWorkspaceShell(locals, cookies);
};
