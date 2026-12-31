<script lang="ts">
	import { isLate, waitedText } from '#lib/review.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const doneText: Record<string, string> = {
		checked: 'passed the quick check. its in the review list now.',
		approved: 'approved. wipey is telling them.',
		approved_with_hours_cut: 'approved with hours cut. wipey is telling them.',
		sent_back: 'sent back. wipey is telling them what to fix.',
		rejected: 'rejected. wipey is telling them.',
		released: 'you let go of it. anyone can open it now.'
	};

	const percent = (value: number | null) => (value === null ? '-' : `${Math.round(value * 100)}%`);
	const averageText = (hours: number | null) =>
		hours === null
			? '-'
			: hours < 24
				? `${Math.round(hours)} h`
				: `${(hours / 24).toFixed(1)} days`;

	type Row = (typeof data.quickCheck)[number];
	const label = (row: Row) =>
		row.kind === 'hardware'
			? row.stage === 'design'
				? 'design review'
				: 'final ship'
			: 'software';
</script>

<svelte:head>
	<title>review · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<h1>review</h1>
		<p class="lede">oldest first. every ship should get a review within 3 days.</p>
		<p class="claims">
			opening a ship claims it, so two people dont review the same one. its yours while the page is
			open and for 5 minutes after you leave, or until you let go of it.
		</p>
		{#if data.done && doneText[data.done]}
			<div class="notice"><Alert variant="success">{doneText[data.done]}</Alert></div>
		{/if}

		<dl class="stats">
			<div>
				<dt>waiting</dt>
				<dd>{data.stats.waiting}</dd>
			</div>
			<div>
				<dt>oldest</dt>
				<dd class:late={data.stats.oldest && isLate(data.stats.oldest)}>
					{data.stats.oldest ? waitedText(data.stats.oldest) : '-'}
				</dd>
			</div>
			<div>
				<dt>approved</dt>
				<dd>{percent(data.stats.approvalRate)}</dd>
			</div>
			<div>
				<dt>average review</dt>
				<dd>{averageText(data.stats.averageHours)}</dd>
			</div>
		</dl>
		<p class="small">
			approved and average are over the last 30 days ({data.stats.reviewed}
			{data.stats.reviewed === 1 ? 'review' : 'reviews'}).
		</p>
	</div>

	{#snippet queue(rows: Row[], empty: string)}
		{#if rows.length === 0}
			<EmptyState icon="inbox" title={empty} description="" />
		{:else}
			<ol class="queue">
				{#each rows as row (row.id)}
					<li class:hidden={row.hidden}>
						<a class="name" href="/review/{row.id}">{row.project}</a>
						<span class="meta">
							{label(row)} by {row.maker || 'someone'}
							{#if row.hidden}<span class="tag">
									<Badge variant="outline" size="sm">hidden</Badge>
								</span>{/if}
						</span>
						<span class="wait">
							<Badge variant={isLate(row.createdAt) ? 'danger' : 'neutral'} size="sm">
								{waitedText(row.createdAt)}
							</Badge>
						</span>
						{#if row.claimedBy}
							<span class="claimed">
								<Badge variant="accent" size="sm" dot>{row.claimedBy} has it open</Badge>
							</span>
						{/if}
					</li>
				{/each}
			</ol>
		{/if}
	{/snippet}

	<hr class="perf" />
	<section class="part">
		<h2>quick check <Badge size="sm">{data.quickCheck.length}</Badge></h2>
		<p class="hint">
			readme, public repo with a license, the demo opens, real screenshots, hours linked.
		</p>
		{@render queue(data.quickCheck, 'nothing waiting for a quick check')}
	</section>

	<hr class="perf" />
	<section class="part">
		<h2>ready for review <Badge size="sm">{data.ready.length}</Badge></h2>
		{#if !data.canReview}
			<p class="hint">only reviewers can open these. you can do the quick check above.</p>
		{/if}
		{@render queue(data.ready, 'nothing ready for review')}
	</section>
</div>

<style>
	.ui-theme,
	.part {
		min-width: 0;
	}

	h1 {
		font-size: clamp(1.75rem, 6.5vw, 2.75rem);
		line-height: 1.05;
	}

	.notice {
		margin-top: 16px;
	}

	.stats {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
		margin-top: 32px;
	}

	.stats div {
		display: grid;
		min-width: 0;
	}

	.stats dt {
		color: var(--ui-muted);
	}

	.stats dd {
		font-family: var(--ui-font-heading);
		font-size: clamp(1.25rem, 4.5vw, 1.5rem);
		line-height: 1.2;
	}

	/* past 3 days: the promise in the docs is broken, so it shows */
	.stats dd.late {
		justify-self: start;
		background: var(--ui-danger);
		color: var(--ui-ink-inverse);
		border-radius: var(--ui-radius-sm);
		padding: 0 6px;
	}

	.small,
	.hint {
		color: var(--ui-muted);
		font-size: 0.875rem;
	}

	.small {
		margin-top: 12px;
	}

	h2 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 12px;
		font-size: clamp(1.35rem, 4.8vw, 2rem);
		line-height: 1.15;
	}

	.hint {
		margin: 8px 0 20px;
	}

	.queue {
		display: grid;
		gap: 12px;
		list-style: none;
		padding: 0;
	}

	.queue li {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 4px 12px;
		align-items: baseline;
		min-height: 44px;
		padding: 10px 12px;
		margin: 0 -12px;
		border-radius: var(--ui-radius-sm, 8px);
		border: 1.5px solid transparent;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			background-color 0.14s ease,
			border-color 0.14s ease,
			transform 0.26s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.queue li {
			transition-timing-function:
				ease,
				ease,
				linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.queue li:hover {
		background: color-mix(in srgb, var(--ui-surface-hover) 65%, transparent);
	}

	.queue li:has(.name:active) {
		transform: scale(0.985, 0.96);
	}

	.queue li.hidden {
		opacity: 0.6;
	}

	.name {
		font-family: var(--ui-font-heading);
		font-size: clamp(1.05rem, 4vw, 1.25rem);
		overflow-wrap: anywhere;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	.name::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}

	.meta {
		grid-column: 1;
		color: var(--ui-muted);
		overflow-wrap: anywhere;
	}

	.tag {
		margin-left: 6px;
	}

	.wait {
		grid-column: 2;
		grid-row: 1;
		flex-shrink: 0;
	}

	.claims {
		color: var(--ui-muted);
		margin-top: 12px;
	}

	.claimed {
		grid-column: 1 / -1;
		justify-self: start;
	}

	@media (max-width: 640px) {
		.queue li {
			margin: 0;
			border-color: color-mix(in srgb, var(--ui-border) 28%, transparent);
			background: var(--ui-surface);
		}

		.queue li:hover {
			border-color: var(--ui-border);
		}
	}

	@media (min-width: 640px) {
		.stats {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.queue li:has(.name:active) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .queue li:has(.name:active) {
		transform: none;
	}
</style>
