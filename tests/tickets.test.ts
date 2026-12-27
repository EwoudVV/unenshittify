import type { Role, TeamMember, Ticket, TicketStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
	memberHasPitchReviewAccess,
	memberHasSupportAccess,
	normalizeRoles,
	type RoleStore
} from '../src/lib/server/roles.ts';
import {
	ACTION_IDS,
	buildTicketsChannelBlocks,
	containsBroadcastMention,
	sanitizeBroadcastMentions,
	startsWithStaffSkipPrefix
} from '../src/lib/server/tickets/blocks.ts';
import { TicketService, type SlackApiClient } from '../src/lib/server/tickets/service.ts';
import type { CreateTicketInput, TicketStore } from '../src/lib/server/tickets/store.ts';

class InMemoryTicketStore implements TicketStore {
	private rows: Ticket[] = [];
	private seq = 1;

	async findById(id: number): Promise<Ticket | null> {
		return this.rows.find((r) => r.id === id) ?? null;
	}

	async findByThreadTs(threadTs: string): Promise<Ticket | null> {
		return this.rows.find((r) => r.threadTs === threadTs) ?? null;
	}

	async findByTicketsMessage(ticketsChannelId: string, ticketsMessageTs: string) {
		return (
			this.rows.find(
				(r) => r.ticketsChannelId === ticketsChannelId && r.ticketsMessageTs === ticketsMessageTs
			) ?? null
		);
	}

	async create(input: CreateTicketInput): Promise<Ticket> {
		const now = new Date();
		const row: Ticket = {
			id: this.seq++,
			slackUserId: input.slackUserId,
			slackDisplayName: input.slackDisplayName,
			slackAvatarUrl: input.slackAvatarUrl,
			channelId: input.channelId,
			threadTs: input.threadTs,
			publicResponseTs: null,
			ticketsChannelId: input.ticketsChannelId,
			ticketsMessageTs: null,
			originalText: input.originalText,
			status: 'open',
			resolvedBySlackId: null,
			resolvedByName: null,
			resolvedAt: null,
			createdAt: now,
			updatedAt: now
		};
		this.rows.push(row);
		return row;
	}

	async setPublicResponseTs(id: number, publicResponseTs: string | null): Promise<Ticket> {
		const row = (await this.findById(id))!;
		row.publicResponseTs = publicResponseTs;
		row.updatedAt = new Date();
		return row;
	}

	async setTicketsMessageTs(id: number, ticketsMessageTs: string | null): Promise<Ticket> {
		const row = (await this.findById(id))!;
		row.ticketsMessageTs = ticketsMessageTs;
		row.updatedAt = new Date();
		return row;
	}

	async markResolvedIfOpen(
		id: number,
		resolvedBySlackId: string | null,
		resolvedByName: string
	): Promise<Ticket | null> {
		const row = await this.findById(id);
		if (!row || row.status !== 'open') return null;
		row.status = 'resolved';
		row.resolvedBySlackId = resolvedBySlackId;
		row.resolvedByName = resolvedByName;
		row.resolvedAt = new Date();
		row.updatedAt = new Date();
		return row;
	}

	async markOpenIfResolved(id: number): Promise<Ticket | null> {
		const row = await this.findById(id);
		if (!row || row.status !== 'resolved') return null;
		row.status = 'open';
		row.resolvedBySlackId = null;
		row.resolvedByName = null;
		row.resolvedAt = null;
		row.updatedAt = new Date();
		return row;
	}

	async deleteById(id: number): Promise<boolean> {
		const before = this.rows.length;
		this.rows = this.rows.filter((r) => r.id !== id);
		return this.rows.length < before;
	}

	async list(options?: { status?: TicketStatus; limit?: number; offset?: number }) {
		return this.rows
			.filter((r) => (options?.status ? r.status === options.status : true))
			.slice(options?.offset ?? 0, (options?.offset ?? 0) + (options?.limit ?? 50));
	}

	async counts() {
		const open = this.rows.filter((r) => r.status === 'open').length;
		const resolved = this.rows.filter((r) => r.status === 'resolved').length;
		return { all: open + resolved, open, resolved };
	}

	async leaderboard() {
		return [];
	}
}

class InMemoryRoleStore implements RoleStore {
	private members = new Map<string, TeamMember>();

	async getMember(slackUserId: string): Promise<TeamMember | null> {
		return this.members.get(slackUserId) ?? null;
	}

	async hasSupportAccess(slackUserId: string): Promise<boolean> {
		return memberHasSupportAccess(await this.getMember(slackUserId));
	}

	async hasPitchReviewAccess(slackUserId: string): Promise<boolean> {
		return memberHasPitchReviewAccess(await this.getMember(slackUserId));
	}

	async listMembers(roleFilter?: Role): Promise<TeamMember[]> {
		const all = [...this.members.values()];
		return roleFilter ? all.filter((m) => m.roles.includes(roleFilter)) : all;
	}

	async upsertMember(input: { slackUserId: string; roles: Role[] }): Promise<TeamMember> {
		const member: TeamMember = {
			slackUserId: input.slackUserId,
			roles: normalizeRoles(input.roles)
		};
		this.members.set(input.slackUserId, member);
		return member;
	}

	async removeMember(slackUserId: string): Promise<boolean> {
		return this.members.delete(slackUserId);
	}
}

function createMockSlack(): SlackApiClient & {
	postMessageCalls: Array<Record<string, unknown>>;
	updateCalls: Array<Record<string, unknown>>;
	deleteCalls: Array<Record<string, unknown>>;
} {
	let seq = 100;
	const postMessageCalls: Array<Record<string, unknown>> = [];
	const updateCalls: Array<Record<string, unknown>> = [];
	const deleteCalls: Array<Record<string, unknown>> = [];

	return {
		postMessageCalls,
		updateCalls,
		deleteCalls,
		users: {
			info: vi.fn(async ({ user }: { user: string }) => ({
				user: {
					profile: {
						display_name: user === 'U_CREATOR' ? 'Alice' : user === 'U_STAFF' ? 'StaffBob' : 'User',
						image_72: `https://example.com/${user}.png`
					}
				}
			}))
		},
		chat: {
			postMessage: vi.fn(async (args) => {
				postMessageCalls.push(args);
				seq += 1;
				return { ok: true, ts: `1700000000.000${seq}` };
			}),
			update: vi.fn(async (args) => {
				updateCalls.push(args);
				return { ok: true };
			}),
			delete: vi.fn(async (args) => {
				deleteCalls.push(args);
				return { ok: true };
			}),
			postEphemeral: vi.fn(async () => ({ ok: true }))
		},
		reactions: {
			add: vi.fn(async () => ({ ok: true })),
			remove: vi.fn(async () => ({ ok: true }))
		},
		conversations: {
			// a ticket card has no replies unless a test says so, the help thread has one
			replies: vi.fn(async ({ channel, ts }: { channel: string; ts: string }) => ({
				ok: true,
				messages:
					channel === 'C_TICKETS'
						? [{ ts, bot_id: 'B_WIPEY', text: 'card' }]
						: [
								{ ts, user: 'U_CREATOR', text: 'Need help!' },
								{ ts: '1700000009.000200', user: 'U_STAFF', text: 'Sorted!' }
							]
			}))
		}
	};
}

describe('merged unenshittify tickets + multi-role team permissions', () => {
	it('supports multiple roles per member and restricts ticket resolution to creator or support-capable roles', async () => {
		const ticketStore = new InMemoryTicketStore();
		const roleStore = new InMemoryRoleStore();
		const slack = createMockSlack();
		const service = new TicketService(ticketStore, roleStore, slack, {
			ticketsChannelId: 'C_TICKETS',
			workspaceUrl: 'https://hackclub.slack.com',
			docsUrl: 'https://unenshittify.hackclub.com/docs'
		});

		await roleStore.upsertMember({
			slackUserId: 'U_REVIEWER_ONLY',
			roles: ['reviewer']
		});
		await roleStore.upsertMember({
			slackUserId: 'U_HYBRID',
			roles: ['reviewer', 'support', 'reviewer']
		});

		expect((await roleStore.getMember('U_HYBRID'))?.roles).toEqual(['reviewer', 'support']);

		const ticket = await service.createTicketFromMessage({
			slackUserId: 'U_CREATOR',
			channelId: 'C_HELP',
			messageTs: '1700000001.000100',
			text: 'screenshot attached',
			files: [{ permalink: 'https://files.slack.com/shot.png', name: 'shot.png' }]
		});

		// #unenshittify-tickets card has only Mark Resolved (no Claim)
		const ticketsBlocks = buildTicketsChannelBlocks(ticket, 'https://hackclub.slack.com');
		const actions = ticketsBlocks.find((b) => b.type === 'actions') as
			{ elements: Array<{ action_id: string }> } | undefined;
		expect(actions?.elements.map((e) => e.action_id)).toEqual([ACTION_IDS.TICKETS_CHANNEL_RESOLVE]);

		expect(await service.canActOnTicket(ticket, 'U_CREATOR')).toBe(true);
		expect(await service.canActOnTicket(ticket, 'U_HYBRID')).toBe(true);
		expect(await service.canActOnTicket(ticket, 'U_REVIEWER_ONLY')).toBe(false);
		expect(await service.canActOnTicket(ticket, 'U_RANDOM')).toBe(false);
	});

	it('creates, resolves, reopens, and fetches live thread messages cleanly', async () => {
		const ticketStore = new InMemoryTicketStore();
		const roleStore = new InMemoryRoleStore();
		const slack = createMockSlack();
		const service = new TicketService(ticketStore, roleStore, slack, {
			ticketsChannelId: 'C_TICKETS',
			workspaceUrl: 'https://hackclub.slack.com',
			docsUrl: 'https://unenshittify.hackclub.com/docs'
		});

		const ticket = await service.createTicketFromMessage({
			slackUserId: 'U_CREATOR',
			channelId: 'C_HELP',
			messageTs: '1700000002.000100',
			text: 'how to submit'
		});

		// Deduplicates duplicate messageTs
		const dup = await service.createTicketFromMessage({
			slackUserId: 'U_CREATOR',
			channelId: 'C_HELP',
			messageTs: '1700000002.000100',
			text: 'how to submit'
		});
		expect(dup.id).toBe(ticket.id);

		const messages = await service.fetchThreadMessages(ticket);
		expect(messages).toHaveLength(2);
		expect(messages[1].displayName).toBe('StaffBob');

		const resolved = await service.resolveTicket({
			ticketId: ticket.id,
			actorSlackId: 'U_STAFF'
		});
		expect(resolved.ok).toBe(true);
		if (resolved.ok) {
			expect(resolved.ticket.status).toBe('resolved');
			expect(resolved.ticket.ticketsMessageTs).toBeNull();
		}
		expect(slack.deleteCalls).toHaveLength(1);
		expect(slack.updateCalls).toHaveLength(1);

		const reopened = await service.reopenTicket({
			ticketId: ticket.id,
			actorSlackId: 'U_CREATOR'
		});
		expect(reopened.ok).toBe(true);
		if (reopened.ok) {
			expect(reopened.ticket.status).toBe('open');
			expect(reopened.ticket.ticketsMessageTs).toBeTruthy();
		}
	});

	it('prevents duplicate Slack messages on concurrent resolve clicks and detects broadcast/pin guards', async () => {
		const ticketStore = new InMemoryTicketStore();
		const roleStore = new InMemoryRoleStore();
		const slack = createMockSlack();
		const service = new TicketService(ticketStore, roleStore, slack, {
			ticketsChannelId: 'C_TICKETS',
			workspaceUrl: 'https://hackclub.slack.com',
			docsUrl: 'https://unenshittify.hackclub.com/docs'
		});

		const ticket = await service.createTicketFromMessage({
			slackUserId: 'U_CREATOR',
			channelId: 'C_HELP',
			messageTs: '1700000003.000100',
			text: 'double click test'
		});

		const beforeCount = slack.postMessageCalls.length;
		const [first, second] = await Promise.all([
			service.resolveTicket({ ticketId: ticket.id, actorSlackId: 'U_CREATOR' }),
			service.resolveTicket({ ticketId: ticket.id, actorSlackId: 'U_STAFF' })
		]);

		const changedCount = [first, second].filter((r) => r.ok && r.changed).length;
		expect(changedCount).toBe(1);
		expect(slack.postMessageCalls.length).toBe(beforeCount + 1);

		expect(containsBroadcastMention('hey <!channel> check this')).toBe(true);
		expect(containsBroadcastMention('hey <!here|here>')).toBe(true);
		expect(containsBroadcastMention('normal question')).toBe(false);
		expect(sanitizeBroadcastMentions('ping <!channel> and <!everyone>')).toBe(
			'ping @channel and @everyone'
		);
		expect(startsWithStaffSkipPrefix('📌 Welcome to #unenshittify-help!')).toBe(true);
		expect(startsWithStaffSkipPrefix(':pushpin: Rules')).toBe(true);
		expect(startsWithStaffSkipPrefix('[no-ticket] Announcement')).toBe(true);
		expect(startsWithStaffSkipPrefix('how do I submit?')).toBe(false);
	});

	it('relays a staff reply under the ticket card to the help thread as that staffer', async () => {
		const ticketStore = new InMemoryTicketStore();
		const slack = createMockSlack();
		const ephemeral = slack.chat.postEphemeral as ReturnType<typeof vi.fn>;
		const service = new TicketService(ticketStore, new InMemoryRoleStore(), slack, {
			ticketsChannelId: 'C_TICKETS',
			workspaceUrl: 'https://hackclub.slack.com',
			docsUrl: 'https://unenshittify.hackclub.com/docs'
		});
		const ticket = await service.createTicketFromMessage({
			slackUserId: 'U_CREATOR',
			channelId: 'C_HELP',
			messageTs: '1700000005.000100',
			text: 'how long will it run?'
		});
		const card = ticket.ticketsMessageTs!;
		expect(card).toBeTruthy();
		const before = slack.postMessageCalls.length;

		const reply = (text: string, extra: Record<string, unknown> = {}) =>
			service.relayStaffReply({
				ticketsChannelId: 'C_TICKETS',
				ticketsThreadTs: card,
				slackUserId: 'U_STAFF',
				text,
				...extra
			});

		expect(await reply('6 weeks from jan 2 <!channel>')).toBe(true);
		expect(slack.postMessageCalls.slice(before)).toEqual([
			{
				channel: 'C_HELP',
				thread_ts: '1700000005.000100',
				text: '6 weeks from jan 2 @channel',
				username: 'StaffBob',
				icon_url: 'https://example.com/U_STAFF.png'
			}
		]);

		// notes for the team, other threads and the wrong channel stay put
		expect(await reply('! they asked this before')).toBe(false);
		expect(
			await service.relayStaffReply({
				ticketsChannelId: 'C_TICKETS',
				ticketsThreadTs: '1699999999.000000',
				slackUserId: 'U_STAFF',
				text: 'hi'
			})
		).toBe(false);
		expect(
			await service.relayStaffReply({
				ticketsChannelId: 'C_OTHER',
				ticketsThreadTs: card,
				slackUserId: 'U_STAFF',
				text: 'hi'
			})
		).toBe(false);
		expect(slack.postMessageCalls.length).toBe(before + 1);

		// files cant be opened by the asker: the text still goes, the staffer is told
		expect(await reply('see this', { files: [{ permalink: 'https://x', name: 'a.png' }] })).toBe(
			true
		);
		expect(ephemeral).toHaveBeenCalledWith(
			expect.objectContaining({ channel: 'C_TICKETS', user: 'U_STAFF', thread_ts: card })
		);

		// a failed post tells the staffer
		(slack.chat.postMessage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: false });
		expect(await reply('again')).toBe(false);
		expect(ephemeral).toHaveBeenLastCalledWith(
			expect.objectContaining({ text: expect.stringContaining('didnt make it') })
		);
	});

	it('keeps a resolved card with replies (updating it in place) and deletes quiet ones', async () => {
		const ticketStore = new InMemoryTicketStore();
		const slack = createMockSlack();
		const service = new TicketService(ticketStore, new InMemoryRoleStore(), slack, {
			ticketsChannelId: 'C_TICKETS',
			workspaceUrl: 'https://hackclub.slack.com',
			docsUrl: 'https://unenshittify.hackclub.com/docs'
		});
		const make = (ts: string) =>
			service.createTicketFromMessage({
				slackUserId: 'U_CREATOR',
				channelId: 'C_HELP',
				messageTs: ts,
				text: 'help'
			});

		// nobody replied under the card: no link, card deleted
		const quiet = await make('1700000006.000100');
		const quietCard = quiet.ticketsMessageTs!;
		let before = slack.postMessageCalls.length;
		const resolvedQuiet = await service.resolveTicket({ ticketId: quiet.id, actorSlackId: 'U_STAFF' });
		expect(slack.postMessageCalls.slice(before).map((c) => c.channel)).toEqual(['C_HELP']);
		expect(slack.deleteCalls).toContainEqual({
			channel: 'C_TICKETS',
			ts: quietCard
		});
		expect(resolvedQuiet.ok && resolvedQuiet.ticket.ticketsMessageTs).toBeNull();

		// the team talked under the card: keep it, update it to resolved, and post the link
		const talked = await make('1700000007.000100');
		const card = talked.ticketsMessageTs!;
		(slack.conversations.replies as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
			ok: true,
			messages: [
				{ ts: card, bot_id: 'B_WIPEY', text: 'card' },
				{ ts: '1700000007.000300', user: 'U_STAFF', text: '! seen this before' }
			]
		});
		before = slack.postMessageCalls.length;
		const deleteBefore = slack.deleteCalls.length;
		const resolvedTalked = await service.resolveTicket({
			ticketId: talked.id,
			actorSlackId: 'U_STAFF'
		});
		expect(resolvedTalked.ok && resolvedTalked.ticket.ticketsMessageTs).toBe(card);
		expect(slack.deleteCalls).toHaveLength(deleteBefore);
		expect(slack.updateCalls).toContainEqual(
			expect.objectContaining({
				channel: 'C_TICKETS',
				ts: card,
				text: 'Resolved support question from Alice'
			})
		);
		expect(slack.postMessageCalls.slice(before)).toContainEqual({
			channel: 'C_TICKETS',
			thread_ts: card,
			text: ":white_check_mark: Resolved by StaffBob. Here's the help thread: <https://hackclub.slack.com/archives/C_HELP/p1700000007000100|open it>"
		});

		// what the team says under a resolved card stays with the team
		const relay = () =>
			service.relayStaffReply({
				ticketsChannelId: 'C_TICKETS',
				ticketsThreadTs: card,
				slackUserId: 'U_STAFF',
				text: 'between us, this one was weird'
			});
		const beforeRelay = slack.postMessageCalls.length;
		expect(await relay()).toBe(false);
		expect(slack.postMessageCalls).toHaveLength(beforeRelay);

		// reopening updates the preserved card in place instead of posting a duplicate
		const updateBeforeReopen = slack.updateCalls.length;
		const reopenedTalked = await service.reopenTicket({
			ticketId: talked.id,
			actorSlackId: 'U_CREATOR'
		});
		expect(reopenedTalked.ok && reopenedTalked.ticket.ticketsMessageTs).toBe(card);
		expect(slack.updateCalls.slice(updateBeforeReopen)).toContainEqual(
			expect.objectContaining({
				channel: 'C_TICKETS',
				ts: card,
				text: 'Support question from Alice'
			})
		);
		expect(await relay()).toBe(true);

		// if checking replies fails, keep the card (update it to resolved) rather than risking deletion
		const failedCheck = await make('1700000008.000100');
		const failedCard = failedCheck.ticketsMessageTs!;
		(slack.conversations.replies as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: false });
		const deleteBeforeFailed = slack.deleteCalls.length;
		const resolvedFailed = await service.resolveTicket({
			ticketId: failedCheck.id,
			actorSlackId: 'U_STAFF'
		});
		expect(resolvedFailed.ok && resolvedFailed.ticket.ticketsMessageTs).toBe(failedCard);
		expect(slack.deleteCalls).toHaveLength(deleteBeforeFailed);
		expect(slack.updateCalls).toContainEqual(
			expect.objectContaining({
				channel: 'C_TICKETS',
				ts: failedCard,
				text: 'Resolved support question from Alice'
			})
		);
	});

	it('shows the real sender name and avatar for relayed staff replies instead of Bot', async () => {
		const ticketStore = new InMemoryTicketStore();
		const slack = createMockSlack();
		const service = new TicketService(ticketStore, new InMemoryRoleStore(), slack, {
			ticketsChannelId: 'C_TICKETS',
			workspaceUrl: 'https://hackclub.slack.com',
			docsUrl: 'https://unenshittify.hackclub.com/docs'
		});
		const ticket = await service.createTicketFromMessage({
			slackUserId: 'U_CREATOR',
			channelId: 'C_HELP',
			messageTs: '1700000009.000100',
			text: 'hello'
		});

		(slack.conversations.replies as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
			ok: true,
			messages: [
				{ ts: '1700000009.000100', user: 'U_CREATOR', text: 'hello' },
				{
					ts: '1700000009.000200',
					bot_id: 'B_WIPEY',
					bot_profile: { name: 'unenshittify' },
					text: 'Yallo!'
				},
				{
					ts: '1700000009.000300',
					bot_id: 'B_WIPEY',
					username: 'StaffBob',
					icons: { image_48: 'https://example.com/bob.png' },
					bot_profile: { name: 'unenshittify' },
					text: 'How fun'
				}
			]
		});

		const msgs = await service.fetchThreadMessages(ticket);
		expect(msgs[1]).toMatchObject({ displayName: 'unenshittify', isBot: true });
		expect(msgs[2]).toMatchObject({
			displayName: 'StaffBob',
			avatarUrl: 'https://example.com/bob.png',
			isBot: false
		});
	});
});
