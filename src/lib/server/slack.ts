// adds someone to #unenshittify by email. needs a slack app with the scopes
// users:read, users:read.email and channels:write.invites (see deploy/slack-app-manifest.yml),
// and its bot has to be in the channel.
import { SLACK_BOT_TOKEN, SLACK_CHANNEL_ID } from '$app/env/private';

export type Added =
	| { result: 'added'; userId: string }
	| { result: 'not_in_slack' }
	| { result: 'not_set_up' }
	| { result: 'failed'; error: string };

async function slack(method: string, params: Record<string, string>) {
	const res = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${SLACK_BOT_TOKEN}`,
			'content-type': 'application/x-www-form-urlencoded'
		},
		body: new URLSearchParams(params),
		signal: AbortSignal.timeout(8000)
	});
	if (res.status === 429) return { ok: false, error: 'ratelimited' };
	return (await res.json()) as { ok: boolean; error?: string; user?: { id: string } };
}

export async function addToChannel(email: string): Promise<Added> {
	if (!SLACK_BOT_TOKEN) return { result: 'not_set_up' };
	try {
		const found = await slack('users.lookupByEmail', { email });
		if (!found.ok || !found.user) {
			// not on the hack club slack (yet). they can join with the same email later
			if (found.error === 'users_not_found') return { result: 'not_in_slack' };
			return { result: 'failed', error: found.error ?? 'unknown' };
		}
		const invited = await slack('conversations.invite', {
			channel: SLACK_CHANNEL_ID,
			users: found.user.id
		});
		if (invited.ok || invited.error === 'already_in_channel') {
			return { result: 'added', userId: found.user.id };
		}
		return { result: 'failed', error: invited.error ?? 'unknown' };
	} catch (err) {
		return { result: 'failed', error: err instanceof Error ? err.message : String(err) };
	}
}
