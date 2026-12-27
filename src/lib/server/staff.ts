// who counts as support staff for wipey (can resolve and reopen tickets, and post 📌 notes
// without making one): anyone with a support role in team_members, or anyone in the private
// team channel (#unenshittify-bts by default). joining that channel is all it takes.
import type { Role, TeamMember } from '@prisma/client';
import type { RoleStore } from './roles.ts';

/** lists the user ids in a channel. throws a SlackApiError with slack's error code when slack says no */
export type ListChannelMembers = (channelId: string) => Promise<string[]>;

/** an error slack answered with, like missing_scope or not_in_channel */
export class SlackApiError extends Error {}

const FIVE_MINUTES = 5 * 60 * 1000;

interface StaffChannelOptions {
	/** how long a member list (or a failed lookup) is kept, in ms */
	ttlMs?: number;
	now?: () => number;
	warn?: (line: string) => void;
	log?: (line: string) => void;
}

/** the members of one slack channel, looked up at most every few minutes */
export class StaffChannel {
	private cached: { at: number; members: Set<string> | null } | null = null;
	private warned = new Set<string>();

	constructor(
		private readonly channelId: string | undefined,
		private readonly list: ListChannelMembers,
		private readonly options: StaffChannelOptions = {}
	) {}

	async has(slackUserId: string): Promise<boolean> {
		const members = await this.members();
		return members?.has(slackUserId) ?? false;
	}

	/** looks the channel up now, so the log shows at startup whether it works (a count, never the ids) */
	async warm(): Promise<void> {
		const members = await this.members();
		if (members) (this.options.log ?? console.log)(`staff channel: ${members.size} members`);
	}

	private async members(): Promise<Set<string> | null> {
		if (!this.channelId) return null;
		const now = (this.options.now ?? Date.now)();
		if (this.cached && now - this.cached.at < (this.options.ttlMs ?? FIVE_MINUTES)) {
			return this.cached.members;
		}

		let members: Set<string> | null = null;
		try {
			members = new Set(await this.list(this.channelId));
		} catch (err) {
			// one line per kind of problem, so a missing scope doesn't fill the log
			const kind = errorKind(err);
			if (!this.warned.has(kind)) {
				this.warned.add(kind);
				(this.options.warn ?? console.warn)(
					`wipey can't read the staff channel ${this.channelId} (${kind}), so only team_members counts as staff for now`
				);
			}
		}
		// failures are kept for a while too, so a missing scope doesn't mean a slack call per message
		this.cached = { at: now, members };
		return members;
	}
}

function errorKind(err: unknown): string {
	const kind =
		err instanceof SlackApiError
			? err.message
			: err instanceof Error
				? `network: ${err.name}`
				: 'unknown error';
	// never let anything that looks like a token reach the log
	return kind.replace(/xox[a-z]-[\w-]+/gi, '[token]').slice(0, 80);
}

/** one slack web api call with the bot token. throws a SlackApiError when slack says no */
async function slackApi<T>(token: string, method: string, params: Record<string, string>) {
	const res = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${token}`,
			'content-type': 'application/x-www-form-urlencoded'
		},
		body: new URLSearchParams(params),
		signal: AbortSignal.timeout(8000)
	});
	if (res.status === 429) throw new SlackApiError('ratelimited');
	const data = (await res.json()) as { ok: boolean; error?: string } & T;
	if (!data.ok) throw new SlackApiError(data.error ?? 'unknown');
	return data;
}

/**
 * conversations.members with the bot token, every page, minus the bot itself
 * (it's in the channel to read it, not to be staff). needs groups:read for a private channel
 */
export function slackChannelMembers(token: string | undefined): ListChannelMembers {
	let botUserId: string | undefined;
	return async (channelId) => {
		if (!token) throw new SlackApiError('no bot token');
		botUserId ??= (await slackApi<{ user_id?: string }>(token, 'auth.test', {})).user_id;

		const members: string[] = [];
		let cursor = '';
		do {
			const page = await slackApi<{
				members?: string[];
				response_metadata?: { next_cursor?: string };
			}>(token, 'conversations.members', {
				channel: channelId,
				limit: '1000',
				...(cursor && { cursor })
			});
			members.push(...(page.members ?? []));
			cursor = page.response_metadata?.next_cursor ?? '';
		} while (cursor);
		return members.filter((id) => id !== botUserId);
	};
}

/** team_members as before, plus: everyone in the staff channel has support access */
export class StaffRoleStore implements RoleStore {
	constructor(
		private readonly table: RoleStore,
		private readonly channel: StaffChannel
	) {}

	async hasSupportAccess(slackUserId: string): Promise<boolean> {
		// the table first: it's one database lookup, and the channel only gets asked when that says no
		return (await this.table.hasSupportAccess(slackUserId)) || this.channel.has(slackUserId);
	}

	async hasPitchReviewAccess(slackUserId: string): Promise<boolean> {
		// pitch review access is role-gated in team_members only, never granted by staff channel membership
		return this.table.hasPitchReviewAccess(slackUserId);
	}

	getMember(slackUserId: string): Promise<TeamMember | null> {
		return this.table.getMember(slackUserId);
	}

	listMembers(roleFilter?: Role): Promise<TeamMember[]> {
		return this.table.listMembers(roleFilter);
	}

	upsertMember(input: { slackUserId: string; roles: Role[] }): Promise<TeamMember> {
		return this.table.upsertMember(input);
	}

	removeMember(slackUserId: string): Promise<boolean> {
		return this.table.removeMember(slackUserId);
	}
}
