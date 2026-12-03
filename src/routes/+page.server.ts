import { fail } from '@sveltejs/kit';
import { invite } from '#lib/server/invite.ts';
import { saveRsvp } from '#lib/server/rsvps.ts';
import type { Actions } from './$types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// at most 8 tries per ip every 10 minutes, so nobody can fill the list with junk
const WINDOW = 10 * 60 * 1000;
const MAX_TRIES = 8;
const tries = new Map<string, number[]>();

function tooMany(ip: string) {
	const now = Date.now();
	const recent = (tries.get(ip) ?? []).filter((time) => now - time < WINDOW);
	recent.push(now);
	if (tries.size > 10_000) tries.clear();
	tries.set(ip, recent);
	return recent.length > MAX_TRIES;
}

export const actions: Actions = {
	default: async ({ request, getClientAddress }) => {
		const data = await request.formData();
		// the page has two forms. this says which one to answer under
		const where = data.get('where') === 'bottom' ? 'bottom' : 'top';
		const email = String(data.get('email') ?? '')
			.trim()
			.toLowerCase();

		if (tooMany(getClientAddress())) return fail(429, { where, email, problem: 'slow' as const });

		// a field people never see. bots fill in everything, so pretend it worked and save nothing
		if (data.get('leave_empty')) return { where, ok: true as const };

		if (email.length > 254 || !EMAIL.test(email)) {
			return fail(400, { where, email, problem: 'email' as const });
		}

		try {
			const rsvp = await saveRsvp(email);
			// the channel invite happens in the background, and the answer is the same either way,
			// so nobody can use this form to find out who's on the hack club slack
			if (rsvp.status === 'waiting') {
				invite(rsvp).catch((err) => console.error('invite failed:', err));
			}
			return { where, ok: true as const };
		} catch (err) {
			console.error('rsvp failed:', err);
			return fail(500, { where, email, problem: 'broken' as const });
		}
	}
};
