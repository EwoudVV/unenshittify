<script lang="ts">
	import { isLate, waitedText } from '#lib/review.ts';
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

<div class="part">
	<h1>review</h1>
	<p class="lede">oldest first. every ship should get a review within 3 days.</p>
	<p class="claims">
		opening a ship claims it, so two people dont review the same one. its yours while the page is
		open and for 5 minutes after you leave, or until you let go of it.
	</p>
	{#if data.done && doneText[data.done]}
		<p class="done" role="status">{doneText[data.done]}</p>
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
		approved and average are over the last 30 days ({data.stats.reviewed} reviews).
	</p>
</div>

{#snippet queue(rows: Row[], empty: string)}
	{#if rows.length === 0}
		<p class="empty">{empty}</p>
	{:else}
		<ol class="queue">
			{#each rows as row (row.id)}
				<li class:hidden={row.hidden}>
					<a class="name" href="/review/{row.id}">{row.project}</a>
					<span class="meta">
						{label(row)} by {row.maker || 'someone'}
						{#if row.hidden}<span class="tag">hidden</span>{/if}
					</span>
					<span class="wait" class:late={isLate(row.createdAt)}>{waitedText(row.createdAt)}</span>
					{#if row.claimedBy}<span class="claimed">{row.claimedBy} has it open</span>{/if}
				</li>
			{/each}
		</ol>
	{/if}
{/snippet}

<hr class="perf" />
<section class="part">
	<h2>quick check <span class="count">{data.quickCheck.length}</span></h2>
	<p class="hint">
		readme, public repo with a license, the demo opens, real screenshots, hours linked.
	</p>
	{@render queue(data.quickCheck, 'nothing waiting for a quick check.')}
</section>

<hr class="perf" />
<section class="part">
	<h2>ready for review <span class="count">{data.ready.length}</span></h2>
	{#if !data.canReview}
		<p class="hint">only reviewers can open these. you can do the quick check above.</p>
	{/if}
	{@render queue(data.ready, 'nothing ready for review.')}
</section>

<style>
	.done {
		margin-top: 16px;
		background: var(--color-blush);
		padding: 2px 8px;
		display: inline-block;
	}

	.stats {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 16px;
		margin-top: 32px;
	}

	.stats div {
		display: grid;
	}

	.stats dt {
		color: var(--color-eyes);
	}

	.stats dd {
		font-family: var(--font-heading);
		font-size: 1.5rem;
		line-height: 1.2;
	}

	.small,
	.hint {
		color: var(--color-eyes);
		font-size: 0.875rem;
	}

	.small {
		margin-top: 12px;
	}

	h2 {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 2rem;
	}

	.count {
		font-size: 1rem;
		background: var(--color-perf);
		padding: 0 8px;
	}

	.hint {
		margin: 8px 0 20px;
	}

	.empty {
		color: var(--color-eyes);
		margin-top: 16px;
	}

	.queue {
		display: grid;
		gap: 16px;
		list-style: none;
		padding: 0;
	}

	.queue li {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 2px 12px;
		align-items: baseline;
	}

	.queue li.hidden {
		opacity: 0.6;
	}

	.name {
		font-family: var(--font-heading);
		font-size: 1.25rem;
		overflow-wrap: anywhere;
	}

	.meta {
		grid-column: 1;
		color: var(--color-eyes);
	}

	.tag {
		background: var(--color-perf);
		padding: 0 6px;
		margin-left: 6px;
	}

	.wait {
		grid-column: 2;
		grid-row: 1;
		font-family: var(--font-heading);
		white-space: nowrap;
	}

	/* past 3 days: the promise in the docs is broken, so it shows */
	.late {
		background: var(--color-ink);
		color: var(--color-paper);
		padding: 0 6px;
	}

	.claims {
		color: var(--color-eyes);
		margin-top: 12px;
	}

	.claimed {
		grid-column: 1 / -1;
		font-size: 0.875rem;
		color: var(--color-eyes);
	}

	@media (min-width: 640px) {
		.stats {
			grid-template-columns: repeat(4, 1fr);
		}
	}
</style>
