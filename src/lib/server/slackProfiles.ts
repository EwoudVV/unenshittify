import { SLACK_BOT_TOKEN } from '$app/env/private';

/** what the admin pages show for someone: their slack display name and picture */
export interface SlackProfile {
	name: string;
	avatar: string | null;
}

const HOUR = 60 * 60 * 1000;
// a failed lookup is tried again sooner, in case it was slack having a moment
const RETRY_AFTER = 10 * 60 * 1000;
const MAX_PROFILE_CACHE = 5_000;
const SLACK_ID = /^[UW][A-Z0-9]{6,15}$/;

const globalForProfiles = globalThis as typeof globalThis & {
	slackProfileCache?: Map<string, { at: number; profile: SlackProfile | null }>;
	slackProfileInflight?: Map<string, Promise<SlackProfile | null>>;
};

function cache() {
	globalForProfiles.slackProfileCache ??= new Map();
	return globalForProfiles.slackProfileCache;
}

function inflightMap() {
	globalForProfiles.slackProfileInflight ??= new Map();
	return globalForProfiles.slackProfileInflight;
}

function setProfileCache(id: string, at: number, profile: SlackProfile | null): void {
	const c = cache();
	if (c.size >= MAX_PROFILE_CACHE && !c.has(id)) {
		const oldest = c.keys().next().value;
		if (oldest !== undefined) c.delete(oldest);
	}
	c.set(id, { at, profile });
}

export function clearSlackProfileCache(): void {
	cache().clear();
}

interface UsersInfo {
	ok?: boolean;
	user?: {
		name?: string;
		real_name?: string;
		profile?: { display_name?: string; real_name?: string; image_48?: string };
	};
}

/** one users.info call with wipeys token (users:read is enough). null when slack says no */
async function lookup(slackId: string, token: string, fetchFn: typeof fetch) {
	const res = await fetchFn(
		`https://slack.com/api/users.info?user=${encodeURIComponent(slackId)}`,
		{
			headers: { authorization: `Bearer ${token}` },
			signal: AbortSignal.timeout(5000)
		}
	);
	const data = (await res.json().catch(() => null)) as UsersInfo | null;
	if (!data?.ok || !data.user) return null;
	const profile = data.user.profile ?? {};
	const name = (
		profile.display_name ||
		profile.real_name ||
		data.user.real_name ||
		data.user.name ||
		''
	).trim();
	return name ? { name, avatar: profile.image_48 || null } : null;
}

/**
 * slack names and pictures for these slack ids, kept for an hour. people slack doesnt know
 * (or any error) are just left out, so pages fall back to the id. never throws
 */
export async function slackProfiles(
	ids: readonly string[],
	opts: { token?: string; fetchFn?: typeof fetch; now?: number } = {}
): Promise<Map<string, SlackProfile>> {
	const token = opts.token ?? SLACK_BOT_TOKEN ?? process.env.SLACK_BOT_TOKEN;
	const now = opts.now ?? Date.now();
	const found = new Map<string, SlackProfile>();
	const missing: string[] = [];

	for (const id of new Set(ids)) {
		if (!SLACK_ID.test(id)) continue;
		const hit = cache().get(id);
		if (hit && now - hit.at < (hit.profile ? HOUR : RETRY_AFTER)) {
			if (hit.profile) found.set(id, hit.profile);
		} else {
			missing.push(id);
		}
	}

	if (token && missing.length > 0) {
		const useDedup = !opts.fetchFn;
		const results = await Promise.all(
			missing.map(async (id) => {
				try {
					if (useDedup) {
						const inflight = inflightMap();
						let promise = inflight.get(id);
						if (!promise) {
							promise = lookup(id, token, fetch)
								.catch(() => null)
								.finally(() => {
									inflight.delete(id);
								});
							inflight.set(id, promise);
						}
						return [id, await promise] as const;
					}
					return [id, await lookup(id, token, opts.fetchFn!)] as const;
				} catch {
					return [id, null] as const;
				}
			})
		);
		for (const [id, profile] of results) {
			setProfileCache(id, now, profile);
			if (profile) found.set(id, profile);
		}
	}
	return found;
}

interface CachetUser {
	displayName?: string;
	realName?: string;
	imageUrl?: string;
}

/**
 * Resolves a Slack user's display name and avatar via Slack API (when SLACK_BOT_TOKEN is set)
 * or Hack Club's public Cachet directory (`cachet.dunkirk.sh/users/<id>`). Never throws.
 */
export async function fetchPublicSlackProfile(
	slackId: string,
	opts: { token?: string; fetchFn?: typeof fetch; now?: number } = {}
): Promise<SlackProfile | null> {
	if (!SLACK_ID.test(slackId)) return null;

	const viaSlack = await slackProfiles([slackId], opts);
	const fromSlack = viaSlack.get(slackId);
	if (fromSlack) return fromSlack;

	const now = opts.now ?? Date.now();
	const hit = cache().get(slackId);
	if (hit && now - hit.at < (hit.profile ? HOUR : RETRY_AFTER)) {
		return hit.profile;
	}

	const fetchFn = opts.fetchFn ?? fetch;
	try {
		const res = await fetchFn(`https://cachet.dunkirk.sh/users/${encodeURIComponent(slackId)}`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(4000)
		});
		if (!res.ok) {
			setProfileCache(slackId, now, null);
			return null;
		}
		const data = (await res.json().catch(() => null)) as CachetUser | null;
		const name = (data?.displayName || data?.realName || '').trim();
		const avatar = data?.imageUrl || null;
		const profile = name || avatar ? { name, avatar } : null;
		setProfileCache(slackId, now, profile);
		return profile;
	} catch {
		return null;
	}
}
