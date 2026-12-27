<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { formatDate } from '#lib/ships.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import { observeSmoothHeight } from '#ui/motion.svelte.ts';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let rollOuterEl = $state<HTMLDivElement | undefined>(undefined);
	let rollInnerEl = $state<HTMLDivElement | undefined>(undefined);

	$effect(() => {
		if (!rollOuterEl || !rollInnerEl) return;
		return observeSmoothHeight(rollOuterEl, rollInnerEl, 280);
	});

	let deleteTarget = $state<{ id: number; projectName: string } | null>(null);
	let deleteDialogOpen = $state(false);
	let deleting = $state(false);

	const problem = $derived((form as { problem?: string } | null)?.problem ?? '');
	const deleted = $derived(Boolean((form as { deleted?: boolean } | null)?.deleted));

	function statusBadgeVariant(status: string): 'accent' | 'success' | 'danger' | 'neutral' {
		if (status === 'approved') return 'success';
		if (status === 'rejected') return 'danger';
		return 'accent';
	}

	function promptDelete(pitch: { id: number; projectName: string }) {
		deleteTarget = pitch;
		deleteDialogOpen = true;
	}

	function tierLabel(raw: string | null): string {
		if (!raw) return 'none';
		return raw.replace('tier', 'tier ');
	}

	function formatDateTime(iso: string): string {
		const d = new Date(iso);
		const time = new Intl.DateTimeFormat('en', {
			hour: 'numeric',
			minute: '2-digit'
		})
			.format(d)
			.toLowerCase();
		return `${formatDate(iso)} · ${time}`;
	}
</script>

<svelte:head>
	<title>your pitches · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div bind:this={rollOuterEl} class="ui-theme pitches-roll-wrap">
	<div bind:this={rollInnerEl} class="pitches-root">
	<div class="part header-part">
		<div class="title-header">
			<h1>your pitches</h1>
			<div class="header-controls">
				<Button
					variant="primary"
					size="sm"
					wobble="interact"
					onclick={() => void goto('/projects/pitch/new')}
				>
					<span class="btn-with-icon">
						<Icon name="plus" size={15} />
						<span>new pitch</span>
					</span>
				</Button>
			</div>
		</div>

		<div class="sub-header-row">
			<p class="page-sub">
				{#if data.pitches.length > 0}
					{data.pitches.length} {data.pitches.length === 1 ? 'pitch' : 'pitches'} · tier 4
					projects (7.5 rolls / hr) need approval before starting.
				{:else}
					tier 4 projects (7.5 rolls / hr) need pitch approval before starting work.
				{/if}
			</p>
			<a href="/projects" class="nav-pill-btn">
				<Icon name="arrow-left" size={14} />
				<span>back to projects</span>
			</a>
		</div>

		{#if deleted}
			<div class="notice">
				<Alert variant="neutral" title="pitch deleted">
					your pitch has been removed (if reviewers already replied in slack, the card was marked
					withdrawn).
				</Alert>
			</div>
		{/if}

		{#if problem}
			<div class="notice">
				<Alert variant="danger">{problem}</Alert>
			</div>
		{/if}

		{#if data.pitches.length === 0}
			<div class="empty-wrap">
				<EmptyState
					icon="list-box"
					title="no pitches yet"
					description="pitch a tier 4 project before starting work so the team can approve it."
				>
					{#snippet action()}
						<Button
							variant="primary"
							wobble="interact"
							onclick={() => void goto('/projects/pitch/new')}
						>
							submit a tier 4 pitch
						</Button>
					{/snippet}
				</EmptyState>
			</div>
		{/if}
	</div>

	{#if data.pitches.length > 0}
		<hr class="perf" />
		<section class="part list-part">
			<div class="pitches-list">
				{#each data.pitches as p (p.id)}
					<div class="pitch-row">
						<div class="pitch-main">
							<div class="pitch-head">
								<span class="pitch-title"><EmojiText text={p.projectName} /></span>
								<Badge variant={statusBadgeVariant(p.status)} size="sm">{p.status}</Badge>
								{#if p.kind}
									<Badge variant="outline" size="sm">{p.kind}</Badge>
								{/if}
								{#if p.projectDeleted}
									<Badge variant="outline" size="sm">project deleted</Badge>
								{/if}
							</div>
							<span class="pitch-meta">#{p.id} · {formatDateTime(p.createdAt)}</span>
							{#if p.status === 'rejected' && p.rejectionReason}
								<p class="pitch-reason">reason: {p.rejectionReason}</p>
							{/if}
						</div>

						<div class="pitch-actions">
							{#if p.projectId}
								<a class="nav-pill-btn" href="/projects/{p.projectId}">
									<span>open project</span>
								</a>
							{/if}
							{#if p.status === 'pending' || p.status === 'rejected'}
								<a class="nav-pill-btn" href="/projects/pitch/new?edit={p.id}">
									<Icon name="pencil" size={13} />
									<span>edit</span>
								</a>
							{/if}
							{#if p.status === 'pending'}
								<Button
									type="button"
									variant="danger"
									size="sm"
									onclick={() => promptDelete({ id: p.id, projectName: p.projectName })}
								>
									delete
								</Button>
							{/if}
							{#if p.threadUrl}
								<a class="nav-pill-btn" href={p.threadUrl} target="_blank" rel="noreferrer">
									<Icon name="external-link" size={13} />
									<span>thread</span>
								</a>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	{#if data.tierChanges.length > 0}
		<hr class="perf" />
		<section class="part list-part">
			<div class="history-head">
				<h2>tier 4 history</h2>
				<span class="pitch-meta">
					{data.tierChanges.length} {data.tierChanges.length === 1 ? 'change' : 'changes'}
				</span>
			</div>
			<div class="pitches-list">
				{#each data.tierChanges as ev (ev.id)}
					<div class="pitch-row">
						<div class="pitch-main">
							<div class="pitch-head">
								<span class="pitch-title"><EmojiText text={ev.projectName} /></span>
								<Badge variant={ev.toTier === 'tier4' ? 'success' : 'neutral'} size="sm">
									{tierLabel(ev.fromTier)} → {tierLabel(ev.toTier)}
								</Badge>
							</div>
							<span class="pitch-meta">{formatDateTime(ev.createdAt)}</span>
						</div>
						{#if ev.projectId}
							<div class="pitch-actions">
								<a class="nav-pill-btn" href="/projects/{ev.projectId}">
									<span>open project</span>
								</a>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</section>
	{/if}
	</div>
</div>

<Dialog
	bind:open={deleteDialogOpen}
	title="delete pitch?"
	description={deleteTarget
		? `this removes "${deleteTarget.projectName}" (#${deleteTarget.id}). if reviewers already replied in slack, the card will be marked withdrawn.`
		: 'this removes your pending pitch.'}
	size="sm"
	torn
>
	{#if deleteTarget}
		<form
			id="delete-pitch-form"
			method="POST"
			action="?/delete"
			use:enhance={() => {
				deleting = true;
				return async ({ result, update }) => {
					deleting = false;
					deleteDialogOpen = false;
					if (result.type === 'success') {
						deleteTarget = null;
						await update({ reset: false });
						await invalidateAll();
					} else {
						await update({ reset: false });
					}
				};
			}}
		>
			<input type="hidden" name="pitchId" value={deleteTarget.id} />
		</form>
	{/if}

	{#snippet footer()}
		<Button type="button" variant="outline" size="sm" onclick={() => (deleteDialogOpen = false)}>
			cancel
		</Button>
		<Button type="submit" form="delete-pitch-form" variant="danger" size="sm" loading={deleting}>
			{deleting ? 'deleting...' : 'delete pitch'}
		</Button>
	{/snippet}
</Dialog>

<style>
	.pitches-root {
		font-family: var(--ui-font-body);
		color: var(--ui-ink);
	}

	.header-part {
		padding-bottom: 24px;
	}

	.title-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.header-controls {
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

	.sub-header-row {
		margin-top: 12px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.page-sub {
		margin: 0;
		font-size: 0.95rem;
		color: var(--ui-muted);
	}

	.notice {
		margin-top: 16px;
	}

	.empty-wrap {
		margin-top: 28px;
	}

	.list-part {
		padding-top: 24px;
	}

	.history-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 12px;
	}

	.history-head h2 {
		margin: 0;
		font-family: var(--ui-font-heading);
		font-size: 2rem;
		font-weight: var(--ui-heading-weight, normal);
	}

	.pitches-list {
		display: grid;
		border-radius: 8px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface-muted, #f1e6dc);
		overflow: hidden;
	}

	.pitch-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 14px 18px;
		padding: 15px 18px;
		border-bottom: 1.5px dashed var(--ui-border-soft, #d5c6bd);
	}

	.pitch-row:last-child {
		border-bottom: 0;
	}

	.pitch-main {
		display: grid;
		gap: 4px;
		flex: 1 1 auto;
		min-width: 0;
	}

	.pitch-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.pitch-title {
		font-family: var(--ui-font-heading);
		font-size: 1.05rem;
		color: var(--ui-ink);
	}

	.pitch-meta {
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.pitch-reason {
		margin: 2px 0 0;
		font-size: 0.85rem;
		line-height: 1.4;
		color: var(--ui-danger, #c62828);
	}

	.pitch-actions {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: 8px;
		flex: 0 0 auto;
	}

	@media (max-width: 640px) {
		.pitch-row {
			flex-direction: column;
			align-items: flex-start;
		}
		.pitch-actions {
			flex-wrap: wrap;
		}
	}

	.nav-pill-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 10px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		line-height: 1.2;
		text-decoration: none;
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.nav-pill-btn:hover {
		background: var(--ui-surface-hover);
		transform: translateY(-1px);
	}
</style>
