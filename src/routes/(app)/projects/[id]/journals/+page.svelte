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
		margin: 0 auto;
		padding: 24px 16px 48px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.header-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: 16px;
	}

	.header-meta {
		display: flex;
		flex-direction: column;
		gap: 8px;
		flex: 1;
		min-width: 240px;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	h1 {
		margin: 0;
		font-size: 1.6rem;
		line-height: 1.2;
	}

	h2 {
		margin: 0;
		font-size: 1.15rem;
		line-height: 1.3;
	}

	.maker-by {
		margin: 0;
		font-size: 0.9rem;
		color: var(--ui-ink-muted);
	}

	.project-desc {
		margin: 0;
		color: var(--ui-ink);
	}

	.header-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.entries-list {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.entry-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		margin-bottom: 12px;
	}

	.entry-badges {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.entry-body {
		line-height: 1.55;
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
	}

	.lapse-label {
		color: var(--ui-ink-muted);
	}

	.lapse-link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--ui-accent);
		text-decoration: none;
	}

	.lapse-link:hover {
		text-decoration: underline;
	}
</style>
