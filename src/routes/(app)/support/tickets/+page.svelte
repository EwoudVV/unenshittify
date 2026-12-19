<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import SlackMessageText from '#lib/components/SlackMessageText.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import { paperTexture } from '#lib/paper.ts';
	import { waitedText } from '#lib/review.ts';
	import { formatDate } from '#lib/ships.ts';
	import Alert from '#ui/Alert.svelte';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Skeleton from '#ui/Skeleton.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let search = $state('');
	let statusTab = $state<'open' | 'resolved' | 'all'>('open');
	let replyText = $state('');
	let sendingReply = $state(false);
	let togglingStatus = $state(false);
	let loadingThread = $state(false);
	let refreshingThread = $state(false);
	let leaderboardOpen = $state(false);

	async function refreshThread() {
		refreshingThread = true;
		try {
			await invalidateAll();
		} finally {
			refreshingThread = false;
		}
	}

	const statusTabs = $derived<TabItem[]>([
		{ value: 'open', label: `open (${data.counts.open})`, icon: 'clock' },
		{ value: 'resolved', label: `resolved (${data.counts.resolved})`, icon: 'check' },
		{ value: 'all', label: `all (${data.counts.all})` }
	]);

	const filteredTickets = $derived.by(() => {
		const q = search.trim().toLowerCase();
		return data.tickets.filter((t) => {
			if (statusTab !== 'all' && t.status !== statusTab) return false;
			if (!q) return true;
			return (
				String(t.id).includes(q.replace(/^#/, '')) ||
				t.slackDisplayName.toLowerCase().includes(q) ||
				t.slackUserId.toLowerCase().includes(q) ||
				t.originalText.toLowerCase().includes(q)
			);
		});
	});

	const selectedTicket = $derived(
		data.tickets.find((t) => t.id === data.selectedId) ?? filteredTickets[0] ?? null
	);

	type ThreadMsg = Awaited<typeof data.thread>['messages'][number];
	let threadMessages = $state<ThreadMsg[]>([]);
	let threadMentions = $state<Record<string, string>>({});
	let threadStreaming = $state(false);
	const activeMentions = $derived({ ...data.mentions, ...threadMentions });

	$effect(() => {
		let cancelled = false;
		const src = data.thread;
		threadMessages = [];
		threadMentions = {};
		if (!src) {
			threadStreaming = false;
			return;
		}
		threadStreaming = true;
		void Promise.resolve(src)
			.then((resolved) => {
				if (cancelled) return;
				threadMessages = resolved?.messages ?? [];
				threadMentions = resolved?.mentions ?? {};
				threadStreaming = false;
			})
			.catch(() => {
				if (!cancelled) threadStreaming = false;
			});
		return () => {
			cancelled = true;
		};
	});

	const rootMessageText = $derived.by(() => {
		if (!selectedTicket) return '';
		const root = threadMessages.find((m) => m.ts === selectedTicket.threadTs) ?? threadMessages[0];
		return root?.text ?? selectedTicket.originalText;
	});

	const rootFiles = $derived.by(() => {
		if (!selectedTicket) return [];
		const root = threadMessages.find((m) => m.ts === selectedTicket.threadTs) ?? threadMessages[0];
		return root?.files ?? [];
	});

	function formatFileSize(bytes: number | null): string {
		if (!bytes || bytes <= 0) return '';
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}

	const replyMessages = $derived.by(() => {
		if (!selectedTicket) return [];
		if (threadMessages.length === 0) return [];
		const hasExactRoot = threadMessages.some((m) => m.ts === selectedTicket.threadTs);
		if (hasExactRoot) {
			return threadMessages.filter((m) => m.ts !== selectedTicket.threadTs);
		}
		return threadMessages.slice(1);
	});

	const formAnswer = $derived(
		(form ?? null) as { form?: string; problem?: string; ok?: boolean } | null
	);

	async function selectTicket(id: number) {
		if (id === data.selectedId) return;
		loadingThread = true;
		try {
			await goto(`/support/tickets?ticket=${id}`);
		} finally {
			loadingThread = false;
		}
	}

	function formatTime(iso: string): string {
		try {
			return new Date(iso).toLocaleString('en-US', {
				month: 'short',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return formatDate(iso);
		}
	}
</script>

<svelte:head>
	<title>support tickets · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="support-rolls ui-theme">
	<!-- Small paper roll: search, stats & ticket queue -->
	<aside class="sheet sheet-small" aria-label="Tickets queue">
		<Wobble tear={28} jitter={2} radius={6} seed={42} />

		<div class="sheet-body">
			<div class="queue-header">
				<div class="queue-title-row">
					<h1>tickets</h1>
					<Badge variant={data.counts.open > 0 ? 'accent' : 'neutral'} size="sm">
						{data.counts.open} open
					</Badge>
				</div>

				<div class="summary-strip">
					<div class="mini-stat">
						<span class="mini-val">{data.counts.open}</span>
						<span class="mini-lbl">open</span>
					</div>
					<div class="mini-stat">
						<span class="mini-val">{data.counts.resolved}</span>
						<span class="mini-lbl">resolved</span>
					</div>
					<div class="mini-stat">
						<span class="mini-val">{data.counts.all}</span>
						<span class="mini-lbl">total</span>
					</div>
				</div>
			</div>

			<hr class="perf" />

			<div class="queue-pane">
				<div class="queue-controls">
					<Input
						placeholder="search #id, maker, or question..."
						bind:value={search}
					/>
					<Tabs items={statusTabs} bind:value={statusTab} size="sm" wobble="interact" />
				</div>

				{#if filteredTickets.length === 0}
					<div class="empty-wrap">
						<EmptyState
							icon="inbox"
							title={search ? 'no matching tickets' : `no ${statusTab} tickets`}
							description={search ? 'try a different search.' : 'everything is caught up.'}
						/>
					</div>
				{:else}
					<ol class="ticket-list">
						{#each filteredTickets as ticket (ticket.id)}
							{@const isSelected = selectedTicket?.id === ticket.id}
							<li>
								<button
									type="button"
									class="ticket-row"
									class:is-selected={isSelected}
									onclick={() => void selectTicket(ticket.id)}
								>
									<div class="ticket-row-top">
										<div class="ticket-author">
											<Avatar
												src={ticket.slackAvatarUrl ?? undefined}
												name={ticket.slackDisplayName}
												size="sm"
											/>
											<div class="ticket-author-text">
												<span class="ticket-name">{ticket.slackDisplayName}</span>
												<span class="ticket-time">
													#{ticket.id} · {waitedText(ticket.createdAt)} ago
												</span>
											</div>
										</div>
										<Badge
											variant={ticket.status === 'open' ? 'accent' : 'success'}
											size="sm"
										>
											{ticket.status}
										</Badge>
									</div>

									<p class="ticket-preview">
										<EmojiText text={ticket.originalText} />
									</p>
								</button>
							</li>
						{/each}
					</ol>
				{/if}
			</div>
		</div>

		<Wobble tear={28} jitter={2} radius={6} seed={42} strokeOnly />
	</aside>

	<!-- Big paper roll: selected ticket Slack thread & reply composer -->
	<main class="sheet sheet-big" aria-label="Ticket conversation">
		<Wobble tear={28} jitter={2} radius={6} seed={77} />

		<div class="sheet-body">
			{#if !selectedTicket}
				<div class="empty-wrap empty-thread">
					<EmptyState
						icon="message"
						title="pick a ticket"
						description="select a ticket on the left paper roll to read its full slack thread and reply."
					/>
				</div>
			{:else}
				<div class="thread-shell" class:is-loading={loadingThread}>
					<header class="thread-head">
						<div class="thread-user">
							<Avatar
								src={selectedTicket.slackAvatarUrl ?? undefined}
								name={selectedTicket.slackDisplayName}
								size="md"
							/>
							<div>
								<div class="thread-title-line">
									<h2>{selectedTicket.slackDisplayName}</h2>
									<Badge variant="neutral" size="sm">#{selectedTicket.id}</Badge>
									<Badge
										variant={selectedTicket.status === 'open' ? 'accent' : 'success'}
										size="sm"
									>
										{selectedTicket.status}
									</Badge>
								</div>
								<p class="thread-meta">
									<span>asked {formatTime(selectedTicket.createdAt)}</span>
									<span>·</span>
									<code>{selectedTicket.slackUserId}</code>
								</p>
							</div>
						</div>

						<div class="thread-actions">
							<Button
								type="button"
								variant="outline"
								size="sm"
								loading={refreshingThread}
								onclick={() => void refreshThread()}
								title="Sync latest Slack thread messages"
							>
								<Icon name="repeat" size={13} />
								<span>sync</span>
							</Button>

							{#if data.slackThreadUrl}
								<a
									class="slack-link-btn"
									href={data.slackThreadUrl}
									target="_blank"
									rel="noreferrer"
								>
									<Icon name="external-link" size={13} />
									<span>open in slack</span>
								</a>
							{/if}

							<form
								method="POST"
								action={selectedTicket.status === 'open' ? '?/resolve' : '?/reopen'}
								use:enhance={() => {
									togglingStatus = true;
									return async ({ update }) => {
										await update({ reset: false });
										togglingStatus = false;
									};
								}}
							>
								<input type="hidden" name="ticketId" value={selectedTicket.id} />
								<Button
									type="submit"
									variant={selectedTicket.status === 'open' ? 'primary' : 'outline'}
									size="sm"
									wobble="interact"
									loading={togglingStatus}
								>
									<Icon
										name={selectedTicket.status === 'open' ? 'check' : 'repeat'}
										size={14}
									/>
									<span>
										{selectedTicket.status === 'open' ? 'mark resolved' : 'reopen'}
									</span>
								</Button>
							</form>
						</div>
					</header>

					<div class="thread-question">
						<SlackMessageText text={rootMessageText} mentions={activeMentions} />
					</div>

					{#if rootFiles.length > 0}
						<div class="msg-attachments">
							{#each rootFiles as file (file.id)}
								{#if file.isImage && file.previewUrl}
									<a
										class="attachment-img-link"
										href={file.downloadUrl ?? file.previewUrl}
										target="_blank"
										rel="noreferrer"
										title={file.name}
									>
										<img class="attachment-img" src={file.previewUrl} alt={file.name} loading="lazy" />
									</a>
								{:else if file.downloadUrl || file.permalink}
									<a
										class="attachment-chip"
										href={file.downloadUrl ?? file.permalink ?? '#'}
										target="_blank"
										rel="noreferrer"
									>
										<Icon name="file" size={14} />
										<span class="attachment-name">{file.name}</span>
										{#if file.size}
											<span class="attachment-size">{formatFileSize(file.size)}</span>
										{/if}
									</a>
								{/if}
							{/each}
						</div>
					{/if}

					<hr class="perf" />

					{#if formAnswer?.problem}
						<Alert variant="danger">{formAnswer.problem}</Alert>
					{/if}

					{#if threadStreaming}
						<div class="thread-skeleton">
							<Skeleton variant="line" lines={2} loading={true} />
							<Skeleton variant="line" lines={3} loading={true} />
						</div>
					{:else if replyMessages.length === 0}
						<p class="no-replies">no replies in this thread yet.</p>
					{:else}
						<ol class="thread-messages">
							{#each replyMessages as msg, idx (msg.ts || idx)}
								<li class="msg-row" class:is-bot={msg.isBot}>
									<Avatar
										src={msg.avatarUrl ?? undefined}
										name={msg.displayName || 'user'}
										size="sm"
									/>
									<div class="msg-body">
										<div class="msg-head">
											<span class="msg-author">{msg.displayName}</span>
											{#if msg.isBot}
												<Badge variant="neutral" size="sm">bot</Badge>
											{/if}
											<span class="msg-time">{formatTime(msg.createdAt)}</span>
										</div>
										<div class="msg-text">
											<SlackMessageText text={msg.text} mentions={activeMentions} />
										</div>
										{#if msg.files && msg.files.length > 0}
											<div class="msg-attachments">
												{#each msg.files as file (file.id)}
													{#if file.isImage && file.previewUrl}
														<a
															class="attachment-img-link"
															href={file.downloadUrl ?? file.previewUrl}
															target="_blank"
															rel="noreferrer"
															title={file.name}
														>
															<img
																class="attachment-img"
																src={file.previewUrl}
																alt={file.name}
																loading="lazy"
															/>
														</a>
													{:else if file.downloadUrl || file.permalink}
														<a
															class="attachment-chip"
															href={file.downloadUrl ?? file.permalink ?? '#'}
															target="_blank"
															rel="noreferrer"
														>
															<Icon name="file" size={14} />
															<span class="attachment-name">{file.name}</span>
															{#if file.size}
																<span class="attachment-size">{formatFileSize(file.size)}</span>
															{/if}
														</a>
													{/if}
												{/each}
											</div>
										{/if}
									</div>
								</li>
							{/each}
						</ol>
					{/if}

					{#if selectedTicket.status === 'resolved' && selectedTicket.resolvedByName}
						<div class="resolved-banner">
							<Icon name="check" size={14} />
							<span>
								resolved by <strong>{selectedTicket.resolvedByName}</strong>
								{#if selectedTicket.resolvedAt}
									· {formatTime(selectedTicket.resolvedAt)}
								{/if}
							</span>
						</div>
					{/if}

					<hr class="perf" />

					<form
						method="POST"
						action="?/reply"
						class="reply-composer"
						use:enhance={() => {
							sendingReply = true;
							return async ({ result, update }) => {
								sendingReply = false;
								if (result.type === 'success') {
									replyText = '';
									await invalidateAll();
								} else {
									await update({ reset: false });
								}
							};
						}}
					>
						<input type="hidden" name="ticketId" value={selectedTicket.id} />
						<Textarea
							name="message"
							rows={3}
							maxlength={2000}
							placeholder="reply to {selectedTicket.slackDisplayName} in the slack thread..."
							bind:value={replyText}
						/>
						<div class="reply-footer">
							<span class="reply-hint">posts directly to the slack thread</span>
							<Button
								type="submit"
								variant="primary"
								size="sm"
								wobble="interact"
								loading={sendingReply}
							>
								<Icon name="mail" size={14} />
								<span>{sendingReply ? 'sending...' : 'send reply'}</span>
							</Button>
						</div>
					</form>
				</div>
			{/if}
		</div>

		<Wobble tear={28} jitter={2} radius={6} seed={77} strokeOnly />
	</main>
</div>

<!-- Right-side floating torn-paper leaderboard sidebar (single group) -->
<aside class="leaderboard-dock ui-theme" aria-label="Support leaderboard">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="leaderboard-wrap"
		class:is-open={leaderboardOpen}
		onpointerdown={(e) => {
			if (e.pointerType !== 'mouse') leaderboardOpen = !leaderboardOpen;
		}}
		onpointerleave={(e) => {
			if (e.pointerType === 'mouse') leaderboardOpen = false;
		}}
	>
		<div class="leaderboard-sheet">
			<Wobble
				tear={9}
				tearEdges={['top', 'left', 'bottom']}
				radius={0}
				jitter={1.5}
				seed={91}
			/>
			<canvas
				class="leaderboard-paper"
				use:paperTexture={{ seed: 91, tileWidth: 240, tileHeight: 340 }}
				aria-hidden="true"
			></canvas>

			<div class="leaderboard-content">
				<div class="leaderboard-peek" aria-hidden="true">
					<span class="peek-ico">
						<Icon name="trophy" size={16} />
					</span>
					<span class="peek-vertical-title">leaderboard</span>
					<div class="peek-my-stat">
						<span class="peek-rank">
							{data.myRank.position ? `#${data.myRank.position}` : '—'}
						</span>
						<span class="peek-count">
							<Icon name="check" size={10} />
							<span>{data.myRank.count}</span>
						</span>
					</div>
				</div>

				<div class="leaderboard-body">
					{#if data.leaderboard.length === 0}
						<p class="lb-empty">no solved tickets yet</p>
					{:else}
						{@const maxSolved = Math.max(1, ...data.leaderboard.map((h) => h.count))}
						<div class="lb-col-head">
							<span class="lb-col-lbl">
								<EmojiText text=":orpheus:" />
								<span>helper</span>
							</span>
							<span class="lb-col-lbl">
								<Icon name="check" size={12} />
								<span>solved</span>
							</span>
						</div>
						<ol class="lb-list">
							{#each data.leaderboard as helper (helper.rank)}
								<li
									class="lb-row"
									class:is-me={helper.isMe}
									class:rank-1={helper.rank === 1}
									class:rank-2={helper.rank === 2}
									class:rank-3={helper.rank === 3}
								>
									<span
										class="lb-bar"
										style:width="{Math.max(14, Math.round((helper.count / maxSolved) * 100))}%"
										aria-hidden="true"
									></span>
									<span class="lb-pos">#{helper.rank}</span>
									<Avatar
										src={helper.avatarUrl ?? undefined}
										name={helper.name.replace(/^@/, '')}
										size="sm"
									/>
									<span class="lb-name">
										<span class="lb-name-text">{helper.name}</span>
										{#if helper.rank === 1}
											<span class="lb-crown" title="Top helper">
												<EmojiText text=":yay:" />
											</span>
										{/if}
									</span>
									<span class="lb-count" title="{helper.count} solved tickets">
										{helper.count}
									</span>
								</li>
							{/each}
						</ol>
					{/if}

					{#if data.myRank.position === null || data.myRank.position > 10}
						<div class="lb-ellipsis" aria-hidden="true">•••</div>
						<div class="lb-row is-me">
							<span class="lb-pos">
								{data.myRank.position ? `#${data.myRank.position}` : '—'}
							</span>
							<Avatar
								src={data.myRank.avatarUrl ?? undefined}
								name={data.myRank.name.replace(/^@/, '')}
								size="sm"
							/>
							<span class="lb-name">
								<span class="lb-name-text">{data.myRank.name}</span>
								<Badge variant="accent" size="sm">you</Badge>
							</span>
							<span class="lb-count" title="{data.myRank.count} solved tickets">
								{data.myRank.count}
							</span>
						</div>
					{/if}
				</div>
			</div>

			<Wobble
				tear={9}
				tearEdges={['top', 'left', 'bottom']}
				radius={0}
				jitter={1.5}
				seed={91}
				strokeOnly
			/>
		</div>
	</div>
</aside>

<style>
	.support-rolls {
		display: grid;
		gap: 24px;
		align-items: start;
	}

	@media (min-width: 920px) {
		.support-rolls {
			grid-template-columns: minmax(320px, 370px) minmax(0, 1fr);
		}
	}

	.sheet {
		position: relative;
		z-index: 2;
		isolation: isolate;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		--line: 4px;
		width: 100%;
		padding: 34px 0 44px;
		min-width: 0;
	}

	.sheet-small .sheet-body {
		padding: 12px 20px 18px;
		display: grid;
		gap: 16px;
	}

	.sheet-big .sheet-body {
		padding: 14px 22px 20px;
		display: grid;
		gap: 18px;
	}

	@media (min-width: 640px) {
		.sheet-big {
			padding-bottom: 52px;
		}

		.sheet-big .sheet-body {
			padding: 16px 36px 24px;
		}
	}

	hr.perf {
		height: 10px;
		border: 0;
		margin: 0 -10px;
		background-color: #f1e6dc;
		-webkit-mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
		mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
	}

	:global([data-ui-mode='dark']) hr.perf {
		background-color: var(--ui-border-soft, #33312e);
	}

	.queue-header {
		display: grid;
		gap: 12px;
	}

	.queue-title-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	h1 {
		font-size: 2rem;
		line-height: 1.05;
		margin: 0;
	}

	.summary-strip {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}

	.mini-stat {
		display: grid;
		gap: 2px;
		padding: 8px 10px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(in srgb, var(--ui-surface) 60%, transparent);
		text-align: center;
	}

	.mini-val {
		font-family: var(--ui-font-heading);
		font-size: 1.2rem;
		line-height: 1.15;
	}

	.mini-lbl {
		font-size: 0.76rem;
		color: var(--ui-muted);
	}

	.queue-pane {
		display: grid;
		gap: 12px;
		min-width: 0;
	}

	.queue-controls {
		display: grid;
		gap: 10px;
	}

	.ticket-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 8px;
		max-height: 560px;
		overflow-y: auto;
		padding-right: 2px;
	}

	.empty-wrap {
		padding: 12px 0;
	}

	.empty-thread {
		padding: 40px 0;
	}

	.ticket-row {
		width: 100%;
		text-align: left;
		display: grid;
		gap: 8px;
		padding: 11px 12px;
		border: var(--ui-border-width, 2px) solid color-mix(in srgb, var(--ui-border) 30%, transparent);
		border-radius: var(--ui-radius-sm, 8px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		font: inherit;
		cursor: pointer;
		transition:
			border-color 0.14s ease,
			background-color 0.14s ease,
			transform 0.12s ease;
	}

	.ticket-row:hover {
		border-color: var(--ui-border);
		transform: translateY(-1px);
	}

	.ticket-row.is-selected {
		border-color: var(--ui-accent, #7c5cff);
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 10%, var(--ui-surface, #ffffff));
	}

	.ticket-row-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.ticket-author {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.ticket-author-text {
		display: grid;
		min-width: 0;
	}

	.ticket-name {
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.ticket-time {
		font-size: 0.76rem;
		color: var(--ui-muted);
	}

	.ticket-preview {
		margin: 0;
		font-size: 0.88rem;
		color: var(--ui-muted);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		overflow-wrap: anywhere;
	}

	.thread-shell {
		display: grid;
		gap: 16px;
		transition: opacity 0.14s ease;
	}

	.thread-shell.is-loading {
		opacity: 0.65;
	}

	.thread-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.thread-question {
		font-size: 1.02rem;
		line-height: 1.5;
		white-space: pre-line;
		overflow-wrap: anywhere;
		color: var(--ui-ink);
	}

	.no-replies {
		margin: 0;
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.thread-skeleton {
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 8px 0;
	}

	.msg-attachments {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 6px;
	}

	.attachment-img-link {
		display: inline-block;
		border: 1px solid color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: 8px;
		overflow: hidden;
		background: var(--ui-surface, #ffffff);
	}

	.attachment-img {
		display: block;
		max-width: 280px;
		max-height: 200px;
		object-fit: cover;
	}

	.attachment-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 10px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 45%, transparent);
		border-radius: 7px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		font-size: 0.82rem;
		text-decoration: none;
	}

	.attachment-chip:hover {
		border-color: var(--ui-border);
	}

	.attachment-name {
		font-family: var(--ui-font-heading);
		max-width: 200px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.attachment-size {
		font-size: 0.75rem;
		color: var(--ui-muted);
	}

	.thread-user {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.thread-title-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.thread-title-line h2 {
		font-size: 1.15rem;
		line-height: 1.2;
	}

	.thread-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-top: 3px;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.thread-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.slack-link-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 5px 10px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 45%, transparent);
		border-radius: 6px;
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		text-decoration: none;
	}

	.slack-link-btn:hover {
		border-color: var(--ui-border);
		background: var(--ui-surface-muted);
	}

	.thread-messages {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 12px;
		max-height: 500px;
		overflow-y: auto;
	}

	.msg-row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 8px;
		background: color-mix(in srgb, var(--ui-surface-muted) 42%, transparent);
	}

	.msg-body {
		flex: 1 1 auto;
		min-width: 0;
		display: grid;
		gap: 4px;
	}

	.msg-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.msg-author {
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
	}

	.msg-time {
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.msg-text {
		font-size: 0.92rem;
		line-height: 1.45;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.resolved-banner {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 12px;
		border-radius: 7px;
		background: color-mix(in srgb, var(--ui-success, #22c55e) 12%, transparent);
		color: var(--ui-success, #22c55e);
		font-size: 0.86rem;
	}

	.reply-composer {
		display: grid;
		gap: 10px;
	}

	.reply-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.reply-hint {
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	/* Right-side floating torn-paper leaderboard sidebar */
	.leaderboard-dock {
		position: fixed;
		right: -10px;
		top: 20px;
		bottom: 88px;
		z-index: 45;
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: flex-end;
		pointer-events: none;
	}

	.leaderboard-wrap {
		pointer-events: auto;
		transform-origin: right center;
		transform: translateX(calc(100% - 62px)) rotate(2deg);
		transition:
			transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
			filter 0.28s ease;
	}

	.leaderboard-wrap:focus-within,
	.leaderboard-wrap.is-open {
		transform: translateX(-2px) rotate(0.3deg);
	}

	@media (hover: hover) {
		.leaderboard-wrap:hover {
			transform: translateX(-2px) rotate(0.3deg);
		}
	}

	.leaderboard-sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--line: 3.5px;
		width: 326px;
		padding: 18px 26px 18px 14px;
		box-sizing: border-box;
		filter: drop-shadow(-4px 5px 0 color-mix(in srgb, var(--color-ink) 15%, transparent));
		transition: filter 0.24s ease;
	}

	.leaderboard-wrap:focus-within .leaderboard-sheet,
	.leaderboard-wrap.is-open .leaderboard-sheet {
		filter: drop-shadow(-6px 7px 0 color-mix(in srgb, var(--color-ink) 20%, transparent));
	}

	@media (hover: hover) {
		.leaderboard-wrap:hover .leaderboard-sheet {
			filter: drop-shadow(-6px 7px 0 color-mix(in srgb, var(--color-ink) 20%, transparent));
		}
	}

	.leaderboard-paper {
		position: absolute;
		inset: 6px 0 6px 8px;
		width: calc(100% - 8px);
		height: calc(100% - 12px);
		z-index: 0;
		opacity: 0.85;
		pointer-events: none;
	}

	.leaderboard-content {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: stretch;
		gap: 12px;
	}

	.leaderboard-peek {
		flex: 0 0 38px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 6px 8px 6px 0;
		border-right: 1px dashed color-mix(in srgb, var(--ui-border) 28%, transparent);
		color: var(--ui-ink);
	}

	.peek-ico {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 30px;
		height: 30px;
		border-radius: 8px;
		background: var(--ui-accent, #7c5cff);
		color: #ffffff;
	}

	.peek-vertical-title {
		writing-mode: vertical-rl;
		transform: rotate(180deg);
		font-family: var(--ui-font-heading);
		font-size: 0.88rem;
		letter-spacing: 0.24em;
		text-transform: uppercase;
		color: color-mix(in srgb, var(--ui-ink) 82%, transparent);
		user-select: none;
	}

	.peek-my-stat {
		display: grid;
		justify-items: center;
		gap: 4px;
		padding: 5px 4px;
		border-radius: 7px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 45%, transparent);
		background: color-mix(in srgb, var(--ui-surface) 85%, transparent);
	}

	.peek-rank {
		font-family: var(--ui-font-heading);
		font-size: 0.84rem;
		line-height: 1;
		color: var(--ui-ink);
	}

	.peek-count {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 1px 5px;
		border-radius: 999px;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.72rem;
		font-weight: 700;
		background: var(--ui-accent, #7c5cff);
		color: #ffffff;
	}

	.leaderboard-body {
		flex: 1 1 auto;
		min-width: 0;
		display: grid;
		gap: 10px;
		opacity: 0;
		transition: opacity 0.18s ease;
	}

	.leaderboard-wrap:focus-within .leaderboard-body,
	.leaderboard-wrap.is-open .leaderboard-body {
		opacity: 1;
	}

	@media (hover: hover) {
		.leaderboard-wrap:hover .leaderboard-body {
			opacity: 1;
		}
	}

	.lb-empty {
		margin: 0;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.lb-col-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 6px 4px;
		border-bottom: 1px dashed color-mix(in srgb, var(--ui-border) 35%, transparent);
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.7rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: color-mix(in srgb, var(--ui-ink) 75%, transparent);
	}

	.lb-col-lbl {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}

	.lb-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 5px;
		max-height: 360px;
		overflow-y: auto;
	}

	.lb-row {
		position: relative;
		overflow: hidden;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 8px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 34%, transparent);
		border-radius: 8px;
		background: color-mix(in srgb, var(--ui-surface-muted) 45%, transparent);
		font-size: 0.84rem;
	}

	.lb-row.rank-1 {
		border-color: color-mix(in srgb, #fbbf24 65%, transparent);
	}

	.lb-row.rank-2 {
		border-color: color-mix(in srgb, #cbd5e1 50%, transparent);
	}

	.lb-row.rank-3 {
		border-color: color-mix(in srgb, #f59e0b 55%, transparent);
	}

	.lb-row.is-me {
		border-color: var(--ui-accent, #7c5cff);
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 16%, var(--ui-surface, #ffffff));
	}

	.lb-bar {
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 14%, transparent);
		pointer-events: none;
		z-index: 0;
	}

	.lb-row.rank-1 .lb-bar {
		background: color-mix(in srgb, #fbbf24 18%, transparent);
	}

	.lb-row.rank-2 .lb-bar {
		background: color-mix(in srgb, #cbd5e1 14%, transparent);
	}

	.lb-row.rank-3 .lb-bar {
		background: color-mix(in srgb, #f59e0b 15%, transparent);
	}

	.lb-pos,
	.lb-name,
	.lb-count {
		position: relative;
		z-index: 1;
	}

	.lb-pos {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--ui-ink);
		flex: 0 0 32px;
		padding: 2px 4px;
		border-radius: 5px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 35%, transparent);
		background: color-mix(in srgb, var(--ui-surface) 70%, transparent);
	}

	.lb-row.rank-1 .lb-pos {
		background: #fbbf24;
		border-color: #fbbf24;
		color: #1a1400;
	}

	.lb-row.rank-2 .lb-pos {
		background: #e2e8f0;
		border-color: #e2e8f0;
		color: #0f172a;
	}

	.lb-row.rank-3 .lb-pos {
		background: #f59e0b;
		border-color: #f59e0b;
		color: #1a0f00;
	}

	.lb-name {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 5px;
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
	}

	.lb-name-text {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.lb-crown {
		flex: 0 0 auto;
		display: inline-flex;
		align-items: center;
	}

	.lb-count {
		flex: 0 0 auto;
		min-width: 28px;
		text-align: center;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.8rem;
		font-weight: 700;
		padding: 2px 8px;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 40%, transparent);
		background: color-mix(in srgb, var(--ui-ink) 12%, var(--ui-surface));
		color: var(--ui-ink);
	}

	.lb-row.rank-1 .lb-count {
		background: #fbbf24;
		border-color: #fbbf24;
		color: #1a1400;
	}

	.lb-row.rank-2 .lb-count {
		background: #e2e8f0;
		border-color: #e2e8f0;
		color: #0f172a;
	}

	.lb-row.rank-3 .lb-count {
		background: #f59e0b;
		border-color: #f59e0b;
		color: #1a0f00;
	}

	.lb-row.is-me .lb-count {
		background: var(--ui-accent, #7c5cff);
		border-color: var(--ui-accent, #7c5cff);
		color: #ffffff;
	}

	.lb-ellipsis {
		text-align: center;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.8rem;
		letter-spacing: 0.25em;
		color: var(--ui-muted);
		padding: 2px 0;
	}

	@media (max-width: 919px) {
		.leaderboard-dock {
			position: static;
			margin-top: 24px;
			align-items: stretch;
			pointer-events: auto;
		}

		.leaderboard-wrap {
			transform: none;
			width: 100%;
		}

		.leaderboard-sheet {
			width: 100%;
			padding: 28px 20px 20px;
		}

		.leaderboard-peek {
			display: none;
		}

		.leaderboard-body {
			opacity: 1;
		}
	}
</style>
