<script lang="ts">
	import { goto } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { formatDate } from '#lib/ships.ts';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import type { PixelIconName } from '#ui/pixelarticons.ts';
	import '#ui/tokens.css';
	import { tick } from 'svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const FILTER_GUIDE = [
		{ prefix: '@', hint: 'makers by name, @username, github, or slack id', fill: '@' },
		{ prefix: '-', hint: 'projects by name, description, or repo url', fill: '-' },
		{ prefix: '#', hint: 'any numeric record id (projects, orders, ships, users)', fill: '#' },
		{ prefix: '@# / -#', hint: 'user id (@#7) or project id (-#12)', fill: '@#' },
		{ prefix: '#p #o #s #r #u', hint: 'typed id: project, order, ship, request, or user', fill: '#p' }
	];

	let query = $state('');
	let searchWrapEl = $state<HTMLDivElement | undefined>(undefined);

	$effect(() => {
		query = data.q;
	});

	function buildSearchUrl(nextQ?: string): string {
		const trimmed = (nextQ !== undefined ? nextQ : query).trim();
		const params = new URLSearchParams();
		if (data.scope && data.scope !== 'all') params.set('type', data.scope);
		if (trimmed) params.set('q', trimmed);
		const qs = params.toString();
		return qs ? `/admin/search?${qs}` : '/admin/search';
	}

	async function navigateSearch(nextQ?: string, preserveCursor = false) {
		const input = searchWrapEl?.querySelector('input');
		const hadFocus = preserveCursor && document.activeElement === input;
		const selStart = input?.selectionStart ?? null;
		const selEnd = input?.selectionEnd ?? null;

		await goto(buildSearchUrl(nextQ));

		if (hadFocus) {
			await tick();
			const nextInput = searchWrapEl?.querySelector('input');
			if (nextInput) {
				nextInput.focus();
				if (selStart !== null && selEnd !== null) {
					try {
						nextInput.setSelectionRange(selStart, selEnd);
					} catch {
						// ignore
					}
				}
			}
		}
	}

	function prefillPrefix(prefix: string) {
		query = prefix;
		const input = searchWrapEl?.querySelector('input');
		input?.focus();
	}

	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	function onSearchInput() {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => {
			if (query.trim() !== data.q) {
				void navigateSearch(query, true);
			}
		}, 240);
	}

	function submitSearch(event: SubmitEvent) {
		event.preventDefault();
		clearTimeout(searchTimer);
		void navigateSearch(query, true);
	}

	function idKindIcon(kind: string): PixelIconName {
		if (kind === 'project') return 'folder';
		if (kind === 'order') return 'shopping-cart';
		if (kind === 'ship') return 'send';
		if (kind === 'user') return 'user';
		return 'flag';
	}

	const totalResults = $derived(data.projects.length + data.users.length + data.ids.length);
</script>

<svelte:head>
	<title>{data.q ? `search: ${data.q}` : 'search'} · admin · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<div class="top-nav">
			<Button variant="outline" size="sm" onclick={() => void goto('/admin')}>
				<span class="btn-with-icon">
					<Icon name="arrow-left" size={14} />
					<span>back to admin</span>
				</span>
			</Button>
		</div>

		<div class="title-row">
			<h1>search</h1>
			{#if data.q}
				<Badge>{totalResults} {totalResults === 1 ? 'result' : 'results'}</Badge>
			{/if}
		</div>
		<p class="lede">find projects, makers, and ids by name, handle, repo, or numeric id.</p>

		<div class="guide-card">
			<Card paper seed={523} padding="md" wobble="always">
				<dl class="guide-list">
					{#each FILTER_GUIDE as item (item.prefix)}
						<dt>
							<button
								type="button"
								class="prefix-btn"
								onclick={() => prefillPrefix(item.fill)}
								title="click to use {item.prefix}"
							>
								<Badge size="sm">{item.prefix}</Badge>
							</button>
						</dt>
						<dd>{item.hint}</dd>
					{/each}
				</dl>
			</Card>
		</div>

		<form class="search-form" onsubmit={submitSearch}>
			<div class="search-row">
				<div class="search-input-wrap" bind:this={searchWrapEl}>
					<Input
						name="q"
						type="search"
						bind:value={query}
						oninput={onSearchInput}
						placeholder="search... (@maker, -project, #id, #p12, #o5, github)"
						aria-label="search projects and users"
					/>
				</div>
				<Button type="submit" variant="primary" size="md" wobble="interact">
					<span class="btn-with-icon">
						<Icon name="search" size={15} />
						<span>search</span>
					</span>
				</Button>
			</div>
		</form>
	</div>

	<hr class="perf" />

	<section class="part">
		{#if !data.q}
			<EmptyState
				icon="search"
				title="type something to search"
				description="use any prefix above, or type a name, handle, repo url, or id."
			/>
		{:else if totalResults === 0}
			<EmptyState
				icon="search"
				title={`nothing matched "${data.q}"`}
				description="try a shorter query, switch tabs above, or search a numeric #id."
			/>
		{:else}
			<div class="results-stack">
				{#if data.ids.length > 0}
					<div class="sheet-card">
						<div class="sheet-card-head">
							<span class="btn-with-icon">
								<Icon name="flag" size={14} />
								<span>id matches</span>
							</span>
							<Badge size="sm" variant="outline">{data.ids.length}</Badge>
						</div>
						<ul class="sheet-rows">
							{#each data.ids as item (`${item.kind}-${item.id}`)}
								<li>
									<a class="row-link" href={item.href}>
										<span class="row-icon">
											<Icon name={idKindIcon(item.kind)} size={16} />
										</span>
										<div class="row-main">
											<div class="row-top">
												<strong><EmojiText text={item.title} emojis={data.emojis} /></strong>
												<Badge size="sm" variant="outline">{item.kind.replaceAll('_', ' ')}</Badge>
											</div>
											<span class="sub">{item.subtitle}</span>
										</div>
										<Icon name="chevron-right" size={16} />
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{/if}

				{#if data.scope !== 'users' && data.scope !== 'ids'}
					<div class="sheet-card">
						<div class="sheet-card-head">
							<span class="btn-with-icon">
								<Icon name="folder" size={14} />
								<span>projects</span>
							</span>
							<Badge size="sm" variant="outline">{data.projects.length}</Badge>
						</div>

						{#if data.projects.length === 0}
							<p class="empty-note">no projects matched "{data.q}".</p>
						{:else}
							<ul class="sheet-rows">
								{#each data.projects as project (project.id)}
									<li class="row-item">
										<div class="row-content">
											<div class="item-top">
												<div class="item-title-row">
													{#if data.canOpenProject}
														<a class="item-link" href="/admin/projects/{project.id}">
															<EmojiText text={project.name} emojis={data.emojis} />
														</a>
													{:else}
														<span class="item-title">
															<EmojiText text={project.name} emojis={data.emojis} />
														</span>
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
										</div>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/if}

				{#if data.scope !== 'projects' && data.scope !== 'ids'}
					<div class="sheet-card">
						<div class="sheet-card-head">
							<span class="btn-with-icon">
								<Icon name="users" size={14} />
								<span>makers</span>
							</span>
							<Badge size="sm" variant="outline">{data.users.length}</Badge>
						</div>

						{#if data.users.length === 0}
							<p class="empty-note">no makers matched "{data.q}".</p>
						{:else}
							<ul class="sheet-rows">
								{#each data.users as maker (maker.id)}
									<li class="row-item maker-row">
										<Avatar src={maker.avatar ?? ''} name={maker.name} size="sm" shape="circle" />
										<div class="row-content">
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
														<Badge size="sm" variant="success">ysws</Badge>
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
										</div>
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
	.ui-theme,
	.part {
		min-width: 0;
	}

	.top-nav {
		margin-bottom: 12px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.title-row h1 {
		font-size: clamp(1.65rem, 6vw, 2.75rem);
		line-height: 1.08;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.top-nav :global(button),
	.search-row :global(button),
	.prefix-btn,
	.row-link {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.24s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.top-nav :global(button),
		.search-row :global(button),
		.prefix-btn,
		.row-link {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.top-nav :global(button:active:not(:disabled)),
	.search-row :global(button:active:not(:disabled)),
	.prefix-btn:active {
		transform: scale(0.96, 0.93);
	}

	.row-link:active {
		transform: scale(0.985, 0.96);
	}

	.lede {
		color: var(--ui-muted, var(--color-muted));
	}

	.guide-card {
		margin-top: 16px;
		min-width: 0;
	}

	.guide-list {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 8px 14px;
		align-items: center;
	}

	.guide-list dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.prefix-btn {
		display: inline-flex;
		align-items: center;
		border: 0;
		background: transparent;
		padding: 0;
		cursor: pointer;
	}

	.search-form {
		margin-top: 16px;
		display: grid;
		gap: 12px;
	}

	.search-row {
		display: flex;
		gap: 10px;
		align-items: stretch;
	}

	.search-row :global(button) {
		min-height: 44px;
	}

	.search-input-wrap {
		flex: 1;
		min-width: 0;
	}

	.results-stack {
		display: grid;
		gap: 20px;
	}

	.sheet-card {
		min-width: 0;
		border: 2px solid var(--ui-border);
		border-radius: var(--ui-radius, 12px);
		background: var(--ui-surface);
		overflow: hidden;
	}

	.sheet-card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 11px 16px;
		background: var(--ui-surface-muted);
		border-bottom: 1.5px solid var(--ui-border);
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
	}

	.sheet-rows {
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.sheet-rows li + li {
		border-top: 1.5px solid var(--ui-border-soft);
	}

	.row-item {
		padding: 12px 16px;
	}

	.maker-row {
		display: flex;
		align-items: flex-start;
		gap: 12px;
	}

	.row-content {
		flex: 1;
		min-width: 0;
	}

	.row-link {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 48px;
		padding: 12px 16px;
		color: inherit;
		text-decoration: none;
	}

	.row-link:hover {
		background: var(--ui-surface-hover);
	}

	.row-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border-radius: 8px;
		background: var(--ui-surface-muted);
		border: 1.5px solid var(--ui-border-soft);
		color: var(--ui-ink);
		flex-shrink: 0;
	}

	.row-main {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}

	.row-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.sub {
		color: var(--ui-muted);
		font-size: 0.82rem;
	}

	.empty-note {
		padding: 18px 16px;
		margin: 0;
		color: var(--ui-muted);
	}

	.item-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.item-title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 8px;
		min-width: 0;
	}

	.item-link,
	.item-title {
		font-family: var(--ui-font-heading);
		font-size: 1.02rem;
		overflow-wrap: anywhere;
	}

	.item-link {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	.row-top strong,
	.sub {
		overflow-wrap: anywhere;
	}

	.item-id {
		color: var(--ui-muted);
		font-size: 0.84rem;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.item-meta {
		margin: 4px 0 0;
		color: var(--ui-muted);
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	@media (max-width: 640px) {
		.search-row {
			flex-direction: column;
			align-items: stretch;
		}

		.search-input-wrap :global(input) {
			font-size: max(16px, 1rem);
			min-height: 44px;
		}

		.top-nav :global(button),
		.search-row :global(button) {
			min-height: 44px;
		}

		.search-row :global(button) {
			justify-content: center;
		}
	}

	@media (pointer: coarse), (max-width: 640px) {
		.prefix-btn {
			min-height: 44px;
			padding: 0 2px;
		}

		.guide-list {
			gap: 2px 10px;
		}

		.item-link {
			display: inline-flex;
			align-items: center;
			min-height: 44px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.top-nav :global(button:active:not(:disabled)),
		.search-row :global(button:active:not(:disabled)),
		.prefix-btn:active,
		.row-link:active {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .top-nav :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .search-row :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .prefix-btn:active,
	:global([data-ui-motion='reduced']) .row-link:active {
		transform: none;
	}
</style>
