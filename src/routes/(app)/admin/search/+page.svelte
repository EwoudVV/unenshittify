<script lang="ts">
	import { goto } from '$app/navigation';
	import { formatDate } from '#lib/ships.ts';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let query = $state('');
	let scope = $state<'all' | 'projects' | 'users'>('all');

	$effect(() => {
		query = data.q;
		scope = data.scope;
	});

	function submitSearch(event: SubmitEvent) {
		event.preventDefault();
		const trimmed = query.trim();
		const params = new URLSearchParams();
		if (trimmed) params.set('q', trimmed);
		if (scope !== 'all') params.set('type', scope);
		const qs = params.toString();
		void goto(qs ? `/admin/search?${qs}` : '/admin/search');
	}

	function setScope(next: 'all' | 'projects' | 'users') {
		scope = next;
		const trimmed = query.trim();
		if (!trimmed) return;
		const params = new URLSearchParams({ q: trimmed });
		if (next !== 'all') params.set('type', next);
		void goto(`/admin/search?${params.toString()}`);
	}

	const totalResults = $derived(data.projects.length + data.users.length);
</script>

<svelte:head>
	<title>{data.q ? `search: ${data.q}` : 'search'} · admin · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/admin">admin</a></p>
		<h1>search</h1>
		<p class="lede">find projects and makers by name, id, repo, slack handle, or github.</p>

		<form class="search-form" onsubmit={submitSearch}>
			<div class="search-row">
				<div class="search-input-wrap">
					<Input
						name="q"
						type="search"
						bind:value={query}
						placeholder="project name, #id, slack id (U...), github..."
						aria-label="search projects and users"
					/>
				</div>
				<Button type="submit" variant="primary" wobble="interact">
					<Icon name="search" size={16} />
					<span>search</span>
				</Button>
			</div>

			<div class="scope-row" role="group" aria-label="search scope">
				{#each [['all', 'everything'], ['projects', 'projects'], ['users', 'makers']] as const as [value, label] (value)}
					<button
						type="button"
						class="scope-pill"
						class:active={scope === value}
						onclick={() => setScope(value)}
					>
						{label}
					</button>
				{/each}
			</div>
		</form>
	</div>

	<hr class="perf" />

	<section class="part">
		{#if !data.q}
			<EmptyState
				icon="search"
				title="type something to search"
				description="search by project name, numeric id, repo url, slack id, or github handle."
			/>
		{:else if totalResults === 0}
			<EmptyState
				icon="search"
				title={`nothing matched "${data.q}"`}
				description="try a shorter query, numeric id, or slack user id."
			/>
		{:else}
			<div class="results-stack">
				{#if data.scope !== 'users'}
					<div class="result-group">
						<div class="group-head">
							<h2>projects</h2>
							<Badge size="sm" variant="outline">{data.projects.length}</Badge>
						</div>

						{#if data.projects.length === 0}
							<p class="empty-note">no projects matched "{data.q}".</p>
						{:else}
							<ul class="result-list">
								{#each data.projects as project, i (project.id)}
									<li>
										<Card paper seed={700 + i} padding="md">
											<div class="item-top">
												<div class="item-title-row">
													{#if data.canOpenProject}
														<a class="item-link" href="/admin/projects/{project.id}">
															{project.name}
														</a>
													{:else}
														<span class="item-title">{project.name}</span>
													{/if}
													<span class="item-id">#{project.id}</span>
												</div>
												<div class="badges">
													<Badge size="sm" variant="outline">{project.kind}</Badge>
													{#if project.tier}
														<Badge size="sm" variant="outline">tier {project.tier}</Badge>
													{/if}
													{#if project.hidden}
														<Badge size="sm" variant="danger">hidden</Badge>
													{/if}
													{#if project.deleted}
														<Badge size="sm" variant="danger">deleted</Badge>
													{/if}
												</div>
											</div>
											<p class="item-meta">
												by {project.makerName}
												{#if project.makerSlackId}
													(<code>{project.makerSlackId}</code>)
												{/if}
												· {project.shipCount}
												{project.shipCount === 1 ? 'ship' : 'ships'}
												· {formatDate(project.createdAt)}
											</p>
										</Card>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/if}

				{#if data.scope !== 'projects'}
					<div class="result-group">
						<div class="group-head">
							<h2>makers</h2>
							<Badge size="sm" variant="outline">{data.users.length}</Badge>
						</div>

						{#if data.users.length === 0}
							<p class="empty-note">no makers matched "{data.q}".</p>
						{:else}
							<ul class="result-list">
								{#each data.users as maker, i (maker.id)}
									<li>
										<Card paper seed={900 + i} padding="md">
											<div class="item-top">
												<div class="item-title-row">
													<span class="item-title">{maker.name}</span>
													<span class="item-id">#{maker.id}</span>
												</div>
												<div class="badges">
													{#each maker.roles as role (role)}
														<Badge size="sm" variant={role === 'admin' ? 'accent' : 'outline'}>
															{role}
														</Badge>
													{/each}
													{#if maker.yswsEligible}
														<Badge size="sm" variant="accent">ysws</Badge>
													{/if}
													{#if maker.shopUnlocked}
														<Badge size="sm" variant="outline">shop</Badge>
													{/if}
													{#if maker.verificationStatus}
														<Badge size="sm" variant="outline">{maker.verificationStatus}</Badge>
													{/if}
												</div>
											</div>
											<p class="item-meta">
												{#if maker.slackUsername}@{maker.slackUsername}{/if}
												{#if maker.slackId}
													<code>{maker.slackId}</code>
												{/if}
												{#if maker.githubUsername}
													· github: <code>{maker.githubUsername}</code>
												{/if}
												· {maker.projectCount}
												{maker.projectCount === 1 ? 'project' : 'projects'}
												· joined {formatDate(maker.createdAt)}
											</p>
										</Card>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
	</section>
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	.lede {
		color: var(--ui-muted, var(--color-muted));
	}

	.search-form {
		margin-top: 18px;
		display: grid;
		gap: 12px;
	}

	.search-row {
		display: flex;
		gap: 10px;
		align-items: center;
	}

	.search-input-wrap {
		flex: 1;
		min-width: 0;
	}

	.scope-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.scope-pill {
		font-family: var(--font-heading);
		font-size: 0.85rem;
		font-weight: 600;
		padding: 4px 12px;
		border-radius: 999px;
		border: 2px solid var(--ui-border, var(--color-ink));
		background: transparent;
		color: var(--ui-ink, var(--color-ink));
		cursor: pointer;
	}

	.scope-pill.active {
		background: var(--ui-accent, var(--color-highlight));
		color: var(--ui-accent-ink, var(--color-ink));
	}

	.results-stack {
		display: grid;
		gap: 28px;
	}

	.group-head {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 12px;
	}

	.group-head h2 {
		margin: 0;
		font-size: 1.45rem;
	}

	.empty-note {
		margin: 0;
		color: var(--ui-muted, var(--color-muted));
	}

	.result-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 12px;
	}

	.item-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
		margin-bottom: 6px;
	}

	.item-title-row {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.item-link,
	.item-title {
		font-family: var(--font-heading);
		font-size: 1.15rem;
		font-weight: 700;
		color: var(--ui-ink, var(--color-ink));
	}

	.item-id {
		font-size: 0.85rem;
		color: var(--ui-muted, var(--color-muted));
		font-variant-numeric: tabular-nums;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.item-meta {
		margin: 0;
		font-size: 0.9rem;
		color: var(--ui-muted, var(--color-muted));
	}

	@media (max-width: 560px) {
		.search-row {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
