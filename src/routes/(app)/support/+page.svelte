<script lang="ts">
	import { goto } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { waitedText } from '#lib/review.ts';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>support · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="title-row">
			<div class="title-block">
				<h1>
					support
					<Badge variant={data.counts.open > 0 ? 'accent' : 'neutral'}>
						{data.counts.open} open
					</Badge>
				</h1>
				<p class="lede">
					overview of slack help requests, queue health, and support helpers.
				</p>
			</div>

			<Button
				variant="primary"
				wobble="interact"
				onclick={() => void goto('/support/tickets')}
			>
				<Icon name="message" size={15} />
				<span>open tickets queue</span>
			</Button>
		</div>

		<div class="summary-strip">
			<div class="mini-stat">
				<span class="mini-val">{data.counts.open}</span>
				<span class="mini-lbl">
					<Icon name="clock" size={13} />
					<span>open tickets</span>
				</span>
			</div>
			<div class="mini-stat">
				<span class="mini-val">{data.counts.resolved}</span>
				<span class="mini-lbl">
					<Icon name="check" size={13} />
					<span>resolved</span>
				</span>
			</div>
			<div class="mini-stat">
				<span class="mini-val">{data.counts.all}</span>
				<span class="mini-lbl">
					<Icon name="message" size={13} />
					<span>total threads</span>
				</span>
			</div>
			<div class="mini-stat is-highlight">
				<span class="mini-val">
					{data.myRank.count}
					{#if data.myRank.position}
						<span class="rank-pill">#{data.myRank.position}</span>
					{/if}
				</span>
				<span class="mini-lbl">
					<Icon name="trophy" size={13} />
					<span>your solved</span>
				</span>
			</div>
		</div>
	</div>

	<hr class="perf" />

	<div class="part dash-grid">
		<section class="dash-col" aria-label="Open tickets preview">
			<div class="section-head">
				<h2>open queue</h2>
				<a class="view-all" href="/support/tickets">view all →</a>
			</div>

			{#if data.openTickets.length === 0}
				<Card paper seed={43} padding="md">
					<EmptyState
						icon="inbox"
						title="queue is empty"
						description="no open support tickets right now."
					/>
				</Card>
			{:else}
				<ol class="preview-list">
					{#each data.openTickets as ticket (ticket.id)}
						<li>
							<a class="preview-row" href={`/support/tickets?ticket=${ticket.id}`}>
								<Avatar
									src={ticket.slackAvatarUrl ?? undefined}
									name={ticket.slackDisplayName}
									size="sm"
								/>
								<div class="preview-body">
									<div class="preview-top">
										<span class="preview-name">{ticket.slackDisplayName}</span>
										<span class="preview-meta">
											#{ticket.id} · {waitedText(ticket.createdAt)} ago
										</span>
									</div>
									<p class="preview-text">
										<EmojiText text={ticket.originalText} />
									</p>
								</div>
							</a>
						</li>
					{/each}
				</ol>
			{/if}
		</section>

		<section class="dash-col" aria-label="Support leaderboard">
			<div class="section-head">
				<h2>leaderboard</h2>
				<span class="section-note">resolved tickets</span>
			</div>

			<Card paper seed={67} padding="md">
				{#if data.leaderboard.length === 0}
					<p class="lb-empty">no resolved tickets yet.</p>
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
										<EmojiText text=":yay:" />
									{/if}
								</span>
								<span class="lb-count">{helper.count}</span>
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
						<span class="lb-count">{data.myRank.count}</span>
					</div>
				{/if}
			</Card>
		</section>
	</div>
</div>

<style>
	.ui-theme,
	.part {
		min-width: 0;
	}

	.header-part {
		padding-top: 8px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 14px 18px;
	}

	.title-block {
		min-width: 0;
	}

	.title-block h1 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		font-size: clamp(1.65rem, 6vw, 2.3rem);
		line-height: 1.08;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.title-row :global(button) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 0.24s ease-out,
			background-color 0.14s ease,
			border-color 0.14s ease;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.title-row :global(button) {
			transition-timing-function:
				linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1),
				ease,
				ease;
		}
	}

	.title-row :global(button:active:not(:disabled)) {
		transform: scale(0.97, 0.94);
	}

	.lede {
		margin-top: 8px;
		color: var(--ui-muted);
	}

	.summary-strip {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 12px;
		margin-top: 20px;
	}

	@media (max-width: 720px) {
		.summary-strip {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.mini-stat {
		display: grid;
		gap: 4px;
		min-width: 0;
		padding: 12px 14px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(in srgb, var(--ui-surface) 60%, transparent);
	}

	.mini-stat.is-highlight {
		border-color: color-mix(in srgb, var(--ui-accent, #7c5cff) 50%, transparent);
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 8%, var(--ui-surface, #ffffff));
	}

	.mini-val {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		font-family: var(--ui-font-heading);
		font-size: clamp(1.2rem, 4.2vw, 1.4rem);
		line-height: 1.15;
	}

	.rank-pill {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.78rem;
		padding: 2px 6px;
		border-radius: 5px;
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 16%, transparent);
		color: var(--ui-accent, #7c5cff);
	}

	.mini-lbl {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.dash-grid {
		display: grid;
		gap: 22px;
		align-items: start;
	}

	@media (min-width: 760px) {
		.dash-grid {
			grid-template-columns: minmax(0, 1.35fr) minmax(260px, 0.9fr);
		}
	}

	.dash-col {
		display: grid;
		gap: 12px;
		min-width: 0;
	}

	.section-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 10px;
	}

	.section-head h2 {
		font-size: 1.25rem;
		margin: 0;
	}

	.view-all {
		display: inline-flex;
		align-items: center;
		font-family: var(--ui-font-heading);
		font-size: 0.86rem;
		color: var(--ui-accent, #7c5cff);
		text-decoration: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.22s ease-out;
	}

	.view-all:hover {
		text-decoration: underline;
	}

	.view-all:active {
		transform: scale(0.96, 0.92);
	}

	.section-note {
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.preview-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 8px;
	}

	.preview-row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		min-height: 44px;
		padding: 11px 12px;
		border: var(--ui-border-width, 2px) solid color-mix(in srgb, var(--ui-border) 30%, transparent);
		border-radius: var(--ui-radius-sm, 8px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		text-decoration: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			border-color 0.14s ease,
			transform 0.26s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.preview-row {
			transition-timing-function:
				ease,
				linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.preview-row:hover {
		border-color: var(--ui-border);
		transform: translateY(-1px);
	}

	.preview-row:active {
		transform: scale(0.985, 0.96);
	}

	.preview-body {
		flex: 1 1 auto;
		min-width: 0;
		display: grid;
		gap: 4px;
	}

	.preview-top {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 6px;
	}

	.preview-name {
		font-family: var(--ui-font-heading);
		font-size: 0.94rem;
	}

	.preview-meta {
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.preview-text {
		margin: 0;
		font-size: 0.86rem;
		color: var(--ui-muted);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.lb-empty {
		margin: 0;
		font-size: 0.86rem;
		color: var(--ui-muted);
	}

	.lb-col-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 6px 6px;
		margin-bottom: 6px;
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
		gap: 6px;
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
		font-size: 0.86rem;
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
		font-family: var(--ui-font-heading);
	}

	.lb-name-text {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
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
		padding: 4px 0;
	}

	@media (max-width: 640px) {
		.title-row :global(button) {
			width: 100%;
			min-height: 44px;
			justify-content: center;
		}

		.section-head {
			align-items: center;
		}

		.lb-row {
			padding: 8px;
			gap: 6px;
		}

		.lb-pos {
			flex: 0 0 28px;
		}
	}

	@media (pointer: coarse), (max-width: 640px) {
		.view-all {
			min-height: 44px;
			padding: 0 4px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.preview-row:hover,
		.preview-row:active,
		.view-all:active,
		.title-row :global(button:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .preview-row:hover,
	:global([data-ui-motion='reduced']) .preview-row:active,
	:global([data-ui-motion='reduced']) .view-all:active,
	:global([data-ui-motion='reduced']) .title-row :global(button:active:not(:disabled)) {
		transform: none;
	}
</style>
