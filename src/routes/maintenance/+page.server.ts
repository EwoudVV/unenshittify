import { redirect } from '@sveltejs/kit';
import { hydrateSiteControls, isMaintenanceActiveNow } from '#lib/server/siteControls.ts';
import type { PageServerLoad } from './$types';

function safeNext(raw: string | null, referer: string | null, origin: string): string {
	if (raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/maintenance')) {
		return raw;
	}
	if (referer) {
		try {
			const refUrl = new URL(referer);
			if (refUrl.origin === origin && !refUrl.pathname.startsWith('/maintenance')) {
				return `${refUrl.pathname}${refUrl.search}`;
			}
		} catch {
			// ignore invalid referer
		}
	}
	return '/';
}

export const load: PageServerLoad = async ({ url, request, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const controls = await hydrateSiteControls();
	const activeMaint = isMaintenanceActiveNow(controls);

	if (!activeMaint && !controls.lockdown) {
		const target = safeNext(url.searchParams.get('next'), request.headers.get('referer'), url.origin);
		redirect(302, target);
	}

	return {
		lockdown: controls.lockdown,
		maintenance: activeMaint,
		until: controls.maintenanceUntil,
		reason: controls.maintenanceReason,
		next: safeNext(url.searchParams.get('next'), request.headers.get('referer'), url.origin)
	};
};
