<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let search = $state('');
	$effect.pre(() => {
		search = data.q;
	});

	let refreshing = $state(false);

	const LEVELS = [
		{ value: 'all', label: 'everything' },
		{ value: 'warn', label: 'warnings + errors' },
		{ value: 'error', label: 'errors' }
	] as const;

	const MONTHS = [
		'jan',
		'feb',
		'mar',
		'apr',
		'may',
		'jun',
		'jul',
		'aug',
		'sep',
		'oct',
		'nov',
		'dec'
	];

	/** like dec 17, 14:03:22. utc, so it reads the same for everyone on the team */
	function when(iso: string): string {
		const d = new Date(iso);
		return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${iso.slice(11, 19)}`;
	}

	function href(level: string, q: string): string {
		const params = new URLSearchParams();
		if (level !== 'all') params.set('level', level);
		if (q) params.set('q', q);
		const query = params.toString();
		return query ? `/admin/logs?${query}` : '/admin/logs';
	}

	function submitSearch(event: SubmitEvent) {
		event.preventDefault();
		void goto(href(data.level, search.trim()));
	}

	async function refresh() {
		refreshing = true;
		try {
			await invalidateAll();
		} finally {
			refreshing = false;
		}
	}

	const badgeFor = (level: string) =>
		level === 'error' ? 'danger' : level === 'warn' ? 'accent' : 'outline';
</script>

<svelte:head>
	<title>server logs · unenshittify</title>
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<div class="top-nav">
			<Button variant="outline" size="sm" href="/admin">
				<span class="btn-with-icon">
					<Icon name="arrow-left" size={14} />
					<span>back to admin</span>
				</span>
			</Button>
		</div>

		<div class="title-row">
			<h1>server logs</h1>
			<Badge variant={data.errors > 0 ? 'danger' : 'outline'}>
				{data.errors}
				{data.errors === 1 ? 'error' : 'errors'}
			</Badge>
			<Badge variant="outline">
				{data.warnings}
				{data.warnings === 1 ? 'warning' : 'warnings'}
			</Badge>
		</div>
		<p class="lede">
			everything the site printed on the server, newest first. times are utc. secrets are hidden
			before anything is saved.
			{#if data.since}
				goes back to {when(data.since)}.
			{/if}
			{#if !data.savedToDisk}
				<strong>only kept in memory here, so it starts over on every restart.</strong>
			{/if}
		</p>

		<div class="controls">
			<nav class="levels" aria-label="which lines">
				{#each LEVELS as option (option.value)}
					<Button
						variant={data.level === option.value ? 'primary' : 'outline'}
						size="sm"
						href={href(option.value, data.q)}
						aria-current={data.level === option.value ? 'page' : undefined}
					>
						{option.label}
					</Button>
				{/each}
			</nav>

			<form class="search-row" onsubmit={submitSearch}>
				<Input
					type="search"
					size="sm"
					bind:value={search}
					placeholder="search the log"
					aria-label="search the log"
					maxlength={200}
				/>
				<Button type="submit" variant="outline" size="sm">search</Button>
				<Button type="button" variant="outline" size="sm" onclick={refresh} disabled={refreshing}>
					<span class="btn-with-icon">
						<Icon name="reload" size={14} />
						<span>{refreshing ? 'loading' : 'refresh'}</span>
					</span>
				</Button>
			</form>
		</div>

		<p class="count">
			{#if data.matching > data.shown}
				showing the newest {data.shown} of {data.matching} matching lines
			{:else}
				{data.shown}
				{data.shown === 1 ? 'line' : 'lines'}
			{/if}
		</p>

		{#if data.entries.length === 0}
			<Card paper seed={611} padding="lg">
				<EmptyState
					title={data.q || data.level !== 'all' ? 'nothing matches' : 'nothing logged yet'}
					description={data.q || data.level !== 'all'
						? 'try another search or show everything.'
						: 'lines show up here as the server prints them.'}
				/>
			</Card>
		{:else}
			<ol class="log" aria-label="log lines, newest first">
				{#each data.entries as entry, i (i)}
					<li class="line level-{entry.level}">
						<div class="meta">
							<time datetime={entry.at}>{when(entry.at)}</time>
							<Badge size="sm" variant={badgeFor(entry.level)}>{entry.level}</Badge>
						</div>
						<pre>{entry.text}</pre>
					</li>
				{/each}
			</ol>
		{/if}
	</div>
</div>

<style>
	.top-nav {
		margin-bottom: 12px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.lede {
		color: var(--ui-muted, var(--color-muted));
		max-width: 70ch;
	}

	.controls {
		margin-top: 16px;
		display: grid;
		gap: 12px;
	}

	.levels {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.search-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}

	.search-row :global(.ui-input-wrap),
	.search-row :global(.ui-field) {
		flex: 1 1 240px;
	}

	.count {
		margin: 14px 0 8px;
		font-size: 0.88rem;
		color: var(--ui-muted, var(--color-muted));
	}

	.log {
		list-style: none;
		margin: 0;
		padding: 0;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: 12px;
		background: var(--ui-surface, #fff);
		overflow: hidden;
	}

	.line {
		display: grid;
		grid-template-columns: 11.5rem 1fr;
		gap: 12px;
		padding: 8px 12px;
		border-top: 1px solid var(--ui-border-soft, #d5c6bd);
	}

	.line:first-child {
		border-top: 0;
	}

	.line.level-error {
		background: var(--ui-danger-bg, #fde8e8);
	}

	.meta {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 0.8rem;
		color: var(--ui-muted, var(--color-muted));
		font-variant-numeric: tabular-nums;
	}

	pre {
		margin: 0;
		font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
		font-size: 0.82rem;
		line-height: 1.45;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		color: var(--ui-ink, #2b0f54);
	}

	@media (max-width: 640px) {
		.line {
			grid-template-columns: 1fr;
			gap: 4px;
		}
	}
</style>
