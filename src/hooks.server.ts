import { building } from '$app/env';
import { DATABASE_URL } from '$app/env/private';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { startSweeping } from '#lib/server/invite.ts';
import { seedInitialTeamMembers } from '#lib/server/prisma.ts';
import { importLegacyRsvpsIfPresent } from '#lib/server/rsvps.ts';
import { startSlackSocketModeIfConfigured } from '#lib/server/tickets/runtime.ts';

// runs once when the server starts
export const init: ServerInit = async () => {
	if (building) return;

	if (DATABASE_URL ?? process.env.DATABASE_URL) {
		// separate steps, so one failing doesn't skip the others
		try {
			await seedInitialTeamMembers();
		} catch (err) {
			console.error('Seeding initial team members failed:', err);
		}
		try {
			const imported = await importLegacyRsvpsIfPresent();
			if (imported > 0) {
				console.log(`Imported ${imported} legacy RSVP(s) into PostgreSQL`);
			}
		} catch (err) {
			console.error('Legacy RSVP import failed:', err);
		}
		startSweeping();
	} else {
		console.warn('DATABASE_URL is not set; skipping RSVP sweep and DB seed.');
	}

	// not awaited: socket mode keeps retrying while slack is unreachable, and the site
	// shouldn't wait for that. it catches and logs its own errors
	void startSlackSocketModeIfConfigured();
};

// runs on every request
export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	// no other site can show this page in a frame (and trick people into clicking rsvp there)
	response.headers.set('content-security-policy', "frame-ancestors 'none'");
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	return response;
};
