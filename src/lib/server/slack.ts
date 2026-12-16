// adds someone to #unenshittify by email. needs a slack app with the scopes
// users:read, users:read.email, channels:join and channels:write.invites
// (see deploy/slack-app-manifest.yml).
import { SLACK_BOT_TOKEN, SLACK_CHANNEL_ID, SLACK_STAFF_CHANNEL_ID } from '$app/env/private';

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

// not on the hack club slack at all (users_not_found), or in hack club's slack org but not in
// this workspace (org_user_not_in_team). either way they can join later with the same email, so
// it isnt a failure to warn about every round
const NOT_HERE_YET = new Set(['users_not_found', 'org_user_not_in_team']);

export async function addToChannel(email: string): Promise<Added> {
	if (!SLACK_BOT_TOKEN) return { result: 'not_set_up' };
	try {
		const found = await slack('users.lookupByEmail', { email });
		if (!found.ok || !found.user) {
			if (found.error && NOT_HERE_YET.has(found.error)) return { result: 'not_in_slack' };
			return { result: 'failed', error: found.error ?? 'unknown' };
		}
		const invite = () =>
			slack('conversations.invite', { channel: SLACK_CHANNEL_ID, users: found.user!.id });
		let invited = await invite();
		// the bot can only invite people to a channel it's in, so it joins by itself first
		if (invited.error === 'not_in_channel') {
			const joined = await slack('conversations.join', { channel: SLACK_CHANNEL_ID });
			if (joined.ok) invited = await invite();
		}
		if (invited.ok || invited.error === 'already_in_channel') {
			return { result: 'added', userId: found.user.id };
		}
		if (invited.error && NOT_HERE_YET.has(invited.error)) return { result: 'not_in_slack' };
		return { result: 'failed', error: invited.error ?? 'unknown' };
	} catch (err) {
		return { result: 'failed', error: err instanceof Error ? err.message : String(err) };
	}
}

export async function notifyStaffBigAction(params: {
	actorSlackId: string | null;
	actorName: string;
	action: string;
	summary: string;
	pingChannel?: boolean;
}): Promise<void> {
	const channel = (SLACK_STAFF_CHANNEL_ID ?? process.env.SLACK_STAFF_CHANNEL_ID)?.trim();
	if (!SLACK_BOT_TOKEN || !channel) return;

	const who = params.actorSlackId ? `<@${params.actorSlackId}>` : params.actorName;
	const ping = params.pingChannel === false ? '' : '<!channel> ';
	const text = `${ping}*admin action:* \`/${params.action.replace(/_/g, '-')}\` by ${who}\n${params.summary}`;

	try {
		await slack('chat.postMessage', {
			channel,
			text
		});
	} catch {
		// non-fatal: never block admin action if Slack is unreachable
	}
}
