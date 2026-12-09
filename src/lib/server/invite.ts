// gets people into #unenshittify: right after they rsvp, and then about once an hour for anyone
// still waiting (the sweep runs every 10 minutes, waitingRsvps leaves out anyone tried in the last
// hour). they might have joined the hack club slack since, or the slack token wasn't set yet.
import { addToChannel } from './slack';
import { updateRsvp, waitingRsvps, type Rsvp } from './rsvps';

/** tries to add one person to the channel, and writes down how it went */
export async function invite(rsvp: Rsvp) {
	const added = await addToChannel(rsvp.email);
	if (added.result === 'not_set_up') return added;

	if (added.result === 'failed') console.warn('slack invite failed:', added.error);
	const now = new Date().toISOString();
	await updateRsvp(
		rsvp,
		added.result === 'added'
			? {
					status: 'added',
					slackUserId: added.userId,
					addedAt: now,
					lastCheckedAt: now,
					lastError: null
				}
			: // an old error goes away once the reason is just "not on the slack yet"
				{ lastCheckedAt: now, lastError: added.result === 'failed' ? added.error : null }
	);
	return added;
}

const EVERY = 10 * 60 * 1000;
const PER_ROUND = 40; // far below slack's rate limits

async function sweep() {
	for (const rsvp of await waitingRsvps(PER_ROUND)) {
		const added = await invite(rsvp);
		// no token yet, or something's wrong on the slack side (rate limit, bot not in the channel,
		// missing permission): stop here and try again next round
		if (added.result === 'not_set_up' || added.result === 'failed') return;
	}
}

export function startSweeping() {
	// the dev server reloads this file on every save, so make sure only one timer ever runs
	const global = globalThis as { rsvpSweep?: ReturnType<typeof setInterval> };
	if (global.rsvpSweep) return;
	const run = () => sweep().catch((err) => console.error('rsvp sweep failed:', err));
	const timer = setInterval(run, EVERY);
	// don't keep the server alive just for this timer, so it can stop right away when asked to
	if (typeof timer === 'object') timer.unref();
	global.rsvpSweep = timer;
	run();
}

/** stops the sweep, for when the site shuts down */
export function stopSweeping() {
	const global = globalThis as { rsvpSweep?: ReturnType<typeof setInterval> };
	if (global.rsvpSweep) clearInterval(global.rsvpSweep);
	global.rsvpSweep = undefined;
}
