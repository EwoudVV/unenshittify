// rsvps live in one json file. that's plenty for a waitlist, needs no database,
// and the real platform can import it later.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RSVP_DATA_DIR } from '$app/env/private';

export interface Rsvp {
	email: string;
	createdAt: string;
	/** waiting = saved, not in the channel yet. added = in #unenshittify */
	status: 'waiting' | 'added';
	slackUserId?: string;
	addedAt?: string;
	lastCheckedAt?: string;
	lastError?: string;
}

const file = () => join(RSVP_DATA_DIR, 'rsvps.json');

let loading: Promise<Map<string, Rsvp>> | undefined;
let writing: Promise<void> = Promise.resolve();

function load() {
	loading ??= readFile(file(), 'utf8').then(
		(text) => new Map((JSON.parse(text) as Rsvp[]).map((rsvp) => [rsvp.email, rsvp])),
		(err: NodeJS.ErrnoException) => {
			if (err.code === 'ENOENT') return new Map<string, Rsvp>();
			loading = undefined;
			throw err;
		}
	);
	return loading;
}

// writes go one at a time: to a temp file first, then renamed over the real one,
// so a crash halfway through never leaves a broken file
function save(rsvps: Map<string, Rsvp>) {
	const next = writing.then(async () => {
		await mkdir(RSVP_DATA_DIR, { recursive: true, mode: 0o700 });
		const tmp = `${file()}.tmp`;
		await writeFile(tmp, JSON.stringify([...rsvps.values()], null, '\t'), { mode: 0o600 });
		await rename(tmp, file());
	});
	writing = next.catch(() => {});
	return next;
}

/** saves the email if it's new. returns the saved rsvp either way */
export async function saveRsvp(email: string) {
	const rsvps = await load();
	let rsvp = rsvps.get(email);
	if (!rsvp) {
		rsvp = { email, createdAt: new Date().toISOString(), status: 'waiting' };
		rsvps.set(email, rsvp);
		await save(rsvps);
	}
	return rsvp;
}

export async function updateRsvp(rsvp: Rsvp, changes: Partial<Rsvp>) {
	Object.assign(rsvp, changes);
	await save(await load());
}

/** people not in the channel yet, the ones checked longest ago first */
export async function waitingRsvps(limit: number) {
	const rsvps = await load();
	return [...rsvps.values()]
		.filter((rsvp) => rsvp.status === 'waiting')
		.sort((a, b) => (a.lastCheckedAt ?? '').localeCompare(b.lastCheckedAt ?? ''))
		.slice(0, limit);
}
