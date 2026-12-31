<script lang="ts">
	import EmojiText from '#lib/components/EmojiText.svelte';
	import Markdown from '#lib/components/Markdown.svelte';
	import { formatAmount, formatDate } from '#lib/ships.ts';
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
	<title>{data.project.name} · journals · unenshittify</title>
</svelte:head>

<div class="journals-page">
	<Card
		torn
		tornEdges={['top', 'right', 'bottom', 'left']}
		paper
		padding="lg"
		seed={data.project.id}
	>
		<div class="header-row">
			<div class="header-meta">
				<div class="badge-row">
					<Badge variant="outline" size="sm">{data.project.kind}</Badge>
					<Badge variant="neutral" size="sm">
						{data.journals.length}
						{data.journals.length === 1 ? 'entry' : 'entries'}
					</Badge>
					<Badge variant="accent" size="sm">{formatAmount(data.totalHours)}h logged</Badge>
				</div>
				<h1><EmojiText text={data.project.name} /></h1>
				{#if data.project.maker}
					<p class="maker-by">by {data.project.maker}</p>
				{/if}
				{#if data.project.description}
					<p class="project-desc"><EmojiText text={data.project.description} /></p>
				{/if}
			</div>

			<div class="header-actions">
				{#if data.isOwner}
					<Button
						href="/projects/{data.project.id}#timeline"
						variant="outline"
						size="sm"
						wobble="interact"
					>
						<Icon name="pencil" size={14} />
						<span>edit in project</span>
					</Button>
				{/if}
				{#if data.project.repoUrl}
					<Button
						href={data.project.repoUrl}
						target="_blank"
						rel="noopener nofollow"
						variant="outline"
						size="sm"
						wobble="interact"
					>
						<Icon name="git-branch" size={14} />
						<span>repo</span>
					</Button>
				{/if}
			</div>
		</div>
	</Card>

	{#if data.journals.length === 0}
		<EmptyState
			title="no journal entries yet"
			description="this project hasn't logged any build journal entries."
		/>
	{:else}
		<div class="entries-list">
			{#each data.journals as entry (entry.id)}
				<Card
					torn
					tornEdges={['top', 'right', 'bottom', 'left']}
					paper
					padding="md"
					seed={entry.id + 100}
				>
					<div class="entry-head">
						<h2><EmojiText text={entry.title} /></h2>
						<div class="entry-badges">
							<Badge variant="accent" size="sm">{formatAmount(entry.timeLogged)}h</Badge>
							<Badge variant="outline" size="sm">{formatDate(entry.loggedAt)}</Badge>
						</div>
					</div>

					<div class="entry-body">
						<Markdown source={entry.content} />
					</div>

					{#if entry.lapseUrls.length > 0}
						<div class="lapse-row">
							<span class="lapse-label">timelapses:</span>
							{#each entry.lapseUrls as link, i (link)}
								<a href={link} target="_blank" rel="noopener nofollow" class="lapse-link">
									<Icon name="external-link" size={12} />
									<span>lapse {i + 1}</span>
								</a>
							{/each}
						</div>
					{/if}
				</Card>
			{/each}
		</div>
	{/if}
</div>

<style>
	.journals-page {
		max-width: 820px;
		min-width: 0;
		width: 100%;
		margin: 0 auto;
		padding: 24px 16px 48px;
		display: flex;
		flex-direction: column;
		gap: 20px;
		box-sizing: border-box;
	}

	.header-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: 16px;
		min-width: 0;
	}

	.header-meta {
		display: flex;
		flex-direction: column;
		gap: 8px;
		flex: 1 1 240px;
		min-width: 0;
		max-width: 100%;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.35rem, 5.5vw, 1.85rem);
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	h2 {
		margin: 0;
		font-size: clamp(1.05rem, 4.2vw, 1.25rem);
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.maker-by {
		margin: 0;
		font-size: 0.9rem;
		color: var(--ui-ink-muted);
	}

	.project-desc {
		margin: 0;
		color: var(--ui-ink);
		overflow-wrap: anywhere;
	}

	.header-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		min-width: 0;
	}

	.header-actions :global(.ui-btn) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 260ms ease-out,
			background-color 0.15s ease,
			color 0.15s ease;
		transition-timing-function:
			linear(0, 0.45 16%, 0.92 34%, 1.08 52%, 0.98 72%, 1.01 86%, 1), ease, ease;
	}

	.header-actions :global(.ui-btn:active:not(:disabled)) {
		transform: scale(0.96, 0.94);
		transition:
			transform 90ms ease-out,
			background-color 0.12s ease,
			color 0.12s ease;
	}

	.entries-list {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}

	.entry-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		margin-bottom: 12px;
		min-width: 0;
	}

	.entry-badges {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.entry-body {
		line-height: 1.55;
		min-width: 0;
		max-width: 100%;
		overflow-wrap: anywhere;
	}

	.entry-body :global(pre) {
		max-width: 100%;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		-webkit-overflow-scrolling: touch;
	}

	.entry-body :global(table) {
		display: block;
		max-width: 100%;
		overflow-x: auto;
		overscroll-behavior-x: contain;
	}

	.entry-body :global(img) {
		max-width: 100%;
		height: auto;
	}

	.lapse-row {
		margin-top: 12px;
		padding-top: 10px;
		border-top: 1px dashed var(--ui-border);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		font-size: 0.86rem;
		min-width: 0;
	}

	.lapse-label {
		color: var(--ui-ink-muted);
		flex: 0 0 auto;
	}

	.lapse-link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--ui-accent);
		text-decoration: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 260ms ease-out;
		transition-timing-function: linear(0, 0.45 16%, 0.92 34%, 1.08 52%, 0.98 72%, 1.01 86%, 1);
	}

	.lapse-link:active {
		transform: scale(0.96, 0.94);
		transition: transform 90ms ease-out;
	}

	@media (hover: hover) and (pointer: fine) {
		.lapse-link:hover {
			text-decoration: underline;
		}
	}

	@media (max-width: 639px) {
		.journals-page {
			padding: 16px 10px 24px;
			gap: 14px;
		}

		.header-actions {
			width: 100%;
		}

		.header-actions :global(.ui-btn) {
			flex: 1 1 auto;
			min-height: 44px;
		}

		.entry-head {
			flex-direction: column;
			align-items: flex-start;
		}

		.lapse-row {
			flex-wrap: nowrap;
			overflow-x: auto;
			scroll-snap-type: x mandatory;
			overscroll-behavior-x: contain;
			-webkit-overflow-scrolling: touch;
			scrollbar-width: none;
			padding-bottom: 4px;
		}

		.lapse-row::-webkit-scrollbar {
			display: none;
		}

		.lapse-link {
			flex: 0 0 auto;
			scroll-snap-align: start;
			min-height: 44px;
			padding: 6px 12px;
			border-radius: var(--ui-radius-sm, 7px);
			border: 1.5px solid var(--ui-border-soft, #d5c6bd);
			background: var(--ui-surface, #ffffff);
		}
	}

	@media (pointer: coarse) {
		.header-actions :global(.ui-btn),
		.lapse-link {
			min-height: 44px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.header-actions :global(.ui-btn),
		.header-actions :global(.ui-btn:active:not(:disabled)),
		.lapse-link,
		.lapse-link:active {
			transform: none !important;
			transition: none !important;
		}
	}

	:global([data-ui-motion='reduced']) .header-actions :global(.ui-btn),
	:global([data-ui-motion='reduced']) .header-actions :global(.ui-btn:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .lapse-link,
	:global([data-ui-motion='reduced']) .lapse-link:active {
		transform: none !important;
		transition: none !important;
	}
</style>
