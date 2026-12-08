<script lang="ts">
	import { goto } from '$app/navigation';
	import Struck from '#lib/components/Struck.svelte';
	import { shipStatusLabel, shipStatusBadge } from '#lib/ships.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// how the last ship went, as a badge color
</script>

<svelte:head>
	<title>your projects · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<h1>your projects</h1>
		{#if 'deleted' in data && data.deleted}
			<div class="notice"><Alert variant="success">deleted.</Alert></div>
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
						<Button variant="primary" wobble="interact" onclick={() => void goto('/projects/new')}>
							add a project
						</Button>
					{/snippet}
				</EmptyState>
			</div>
		{:else}
			<p class="lede">add a project, then ship it when its ready.</p>
			<div class="actions">
				<Button variant="primary" wobble="interact" onclick={() => void goto('/projects/new')}>
					add a project
				</Button>
			</div>
		{/if}
		{#if data.projects && 'verified' in data && !data.verified}
			<div class="notice">
				<Alert variant="accent">
					you can add projects now, but shipping needs hack club to verify your id first.
					<a href="/account">check your account</a>
				</Alert>
			</div>
		{/if}
		{#if data.projects}
			<p class="to-shop">spend your rolls in <a href="/shop">the shop</a>.</p>
		{/if}
	</div>

	{#each data.projects ?? [] as project, i (project.id)}
		<hr class="perf" />
		<section class="part project">
			<h2><a href="/projects/{project.id}">{project.name}</a></h2>
			<p class="tags">
				<Badge variant="outline" size="sm">{project.kind}</Badge>
				<Badge variant={shipStatusBadge(project.latestStatus)} size="sm">
					{shipStatusLabel(project.latestStatus)}
				</Badge>
			</p>
			{#if project.replacesWhat}
				<p class="replaces">replaces <Struck text={project.replacesWhat} seed={i} /></p>
			{/if}
			<p class="description">{project.description}</p>
		</section>
	{/each}
</div>

<style>
	.actions {
		margin-top: 32px;
	}

	.notice {
		margin-top: 16px;
	}

	.actions + .notice {
		margin-top: 24px;
	}

	.note {
		color: var(--ui-muted);
	}

	.to-shop {
		margin-top: 24px;
	}

	h2 {
		font-size: 2rem;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	h2 a {
		text-decoration: none;
	}

	h2 a:hover {
		text-decoration: underline 2px;
		text-underline-offset: 3px;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin: 12px 0;
	}

	.replaces {
		margin-bottom: 8px;
	}

	.description {
		overflow-wrap: anywhere;
	}
</style>
