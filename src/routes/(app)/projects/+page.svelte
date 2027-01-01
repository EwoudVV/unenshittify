<script lang="ts">
	import { goto } from '$app/navigation';
	import ProjectDitherList from '#lib/components/ProjectDitherList.svelte';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import ToggleGroup from '#ui/ToggleGroup.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let viewMode = $state<'card' | 'list'>('card');

	const viewOptions = [
		{ value: 'card', label: 'cards view', icon: 'grid-2x2-2' as const, iconOnly: true },
		{ value: 'list', label: 'list view', icon: 'list-box' as const, iconOnly: true }
	];

	// what the callback said after a link attempt, in plain words
	const hackatimeNotices: Record<
		string,
		{ text: string; variant: 'neutral' | 'accent' | 'success' | 'danger' }
	> = {
		linked: { text: 'hackatime linked.', variant: 'success' },
		cancelled: { text: 'the hackatime link got cancelled.', variant: 'accent' },
		expired: {
			text: 'that link took too long or came from an old tab. try again.',
			variant: 'accent'
		},
		taken: {
			text: 'that hackatime account is already linked to another account here.',
			variant: 'danger'
		},
		failed: {
			text: 'something went wrong linking hackatime. try again in a bit.',
			variant: 'danger'
		}
	};
	const notice = $derived(data.hackatime ? hackatimeNotices[data.hackatime] : undefined);
</script>

{#snippet projectAction()}
	<div class="buttons">
		<Button variant="primary" wobble="interact" onclick={() => void goto('/projects/new')}>
			add a project
		</Button>
		<Button variant="outline" wobble="interact" onclick={() => void goto('/projects/pitch')}>
			<span class="btn-with-icon">
				<Icon name="list-box" size={16} />
				<span>{data.pitchCount > 0 ? `pitches (${data.pitchCount})` : 'pitches'}</span>
			</span>
		</Button>
		{#if !data.hackatimeLinked && data.hackatimeLinkOpen}
			<Button
				variant="secondary"
				wobble="interact"
				onclick={() => (window.location.href = '/auth/hackatime?next=/projects')}
			>
				link hackatime
			</Button>
		{/if}
	</div>
	{#if !data.hackatimeLinked && data.hackatimeLinkOpen}
		<p class="note">linking is optional. do it if your hours dont show up when you ship.</p>
	{/if}
{/snippet}

<svelte:head>
	<title>your projects · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="title-header">
			<h1>your projects</h1>
			{#if data.projects && data.projects.length > 0}
				<div class="header-controls">
					<ToggleGroup bind:value={viewMode} options={viewOptions} type="single" size="sm" />
					<Button
						variant="primary"
						size="sm"
						wobble="interact"
						onclick={() => void goto('/projects/new')}
					>
						<span class="btn-with-icon">
							<Icon name="folder-plus" size={16} />
							<span>add a project</span>
						</span>
					</Button>
					{#if !data.hackatimeLinked && data.hackatimeLinkOpen}
						<Button
							variant="secondary"
							size="sm"
							wobble="interact"
							onclick={() => (window.location.href = '/auth/hackatime?next=/projects')}
						>
							link hackatime
						</Button>
					{/if}
				</div>
			{/if}
		</div>

		{#if data.projects && data.projects.length > 0}
			<div class="sub-header-row">
				<div class="sub-header-copy">
					<p class="project-count">
						{data.projects.length} {data.projects.length === 1 ? 'project' : 'projects'} · spend your
						rolls in <a href="/shop">the shop</a>.
					</p>
					{#if !data.hackatimeLinked && data.hackatimeLinkOpen}
						<p class="note">
							linking hackatime is optional. do it if your hours dont show up when you ship.
						</p>
					{/if}
				</div>
				<Button
					variant="outline"
					size="sm"
					wobble="interact"
					onclick={() => void goto('/projects/pitch')}
				>
					<span class="btn-with-icon">
						<Icon name="list-box" size={15} />
						<span>
							{data.pitchCount > 0 ? `pitches (${data.pitchCount})` : 'pitches'}
						</span>
					</span>
				</Button>
			</div>
		{/if}

		{#if 'deleted' in data && data.deleted}
			<div class="notice"><Alert variant="success">deleted.</Alert></div>
		{/if}
		{#if notice}
			<div class="notice"><Alert variant={notice.variant}>{notice.text}</Alert></div>
		{/if}
		{#if data.projects && 'verified' in data && !data.verified}
			<div class="notice">
				<Alert variant="accent">
					you can add projects now, but shipping needs hack club to verify your id first.
					<a href="/account">check your account</a>
				</Alert>
			</div>
		{/if}

		{#if !data.projects}
			<p class="lede">log in to add your projects and ship them.</p>
			<div class="actions">
				{#if data.loginOpen}
					<Button
						variant="primary"
						wobble="interact"
						onclick={() => (window.location.href = '/auth/login?next=/projects')}
					>
						log in with hack club
					</Button>
				{:else}
					<p class="note">logging in isnt open yet.</p>
				{/if}
			</div>
		{:else if data.projects.length === 0}
			<div class="actions">
				<EmptyState
					icon="folder-plus"
					title="nothing here yet"
					description="add the first thing youre unenshittifying."
				>
					{#snippet action()}
						{@render projectAction()}
					{/snippet}
				</EmptyState>
			</div>
			<p class="to-shop">spend your rolls in <a href="/shop">the shop</a>.</p>
		{/if}
	</div>

	{#if data.projects && data.projects.length > 0}
		<hr class="perf" />
		<div class="part projects-part">
			<ProjectDitherList
				projects={data.projects}
				emojis={data.emojis}
				bind:viewMode
				showToolbar={false}
			/>
		</div>
	{/if}
</div>

<style>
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

	.sub-header-row {
		margin-top: 12px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.sub-header-copy {
		display: grid;
		gap: 4px;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.project-count {
		margin: 0;
		font-size: 0.95rem;
		color: var(--ui-muted);
	}

	.projects-part {
		padding-top: 24px;
	}

	.actions {
		margin-top: 28px;
	}

	.notice {
		margin-top: 16px;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.note {
		margin-top: 12px;
		color: var(--ui-muted);
	}

	.to-shop {
		margin-top: 24px;
	}
</style>
