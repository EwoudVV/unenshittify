<script lang="ts">
	import PaperButton from '#lib/components/PaperButton.svelte';
	import Struck from '#lib/components/Struck.svelte';
	import { SHIP_STATUS, shipStatusLabel, type ShipStatusName } from '#lib/ships.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	function stampOf(status: string | null): string {
		return status && status in SHIP_STATUS ? SHIP_STATUS[status as ShipStatusName].stamp : 'none';
	}
</script>

<svelte:head>
	<title>your projects · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<h1>your projects</h1>
	{#if 'deleted' in data && data.deleted}
		<p class="deleted" role="status">deleted.</p>
	{/if}
	{#if !data.projects}
		<p class="lede">log in to add your projects and ship them.</p>
		<div class="actions">
			{#if data.loginOpen}
				<PaperButton href="/auth/login?next=/projects" reload>log in with hack club</PaperButton>
			{:else}
				<p class="note">logging in isnt open yet.</p>
			{/if}
		</div>
	{:else if data.projects.length === 0}
		<p class="lede">nothing here yet. add the first thing youre unenshittifying.</p>
		<div class="actions"><PaperButton href="/projects/new">add a project</PaperButton></div>
	{:else}
		<p class="lede">add a project, then ship it when its ready.</p>
		<div class="actions"><PaperButton href="/projects/new">add a project</PaperButton></div>
	{/if}
	{#if data.projects && 'verified' in data && !data.verified}
		<p class="note">
			you can add projects now, but shipping needs hack club to verify your id first.
			<a href="/account">check your account</a>
		</p>
	{/if}
</div>

{#each data.projects ?? [] as project, i (project.id)}
	<hr class="perf" />
	<section class="part project">
		<h2><a href="/projects/{project.id}">{project.name}</a></h2>
		<p class="tags">
			<span class="tag">{project.kind}</span>
			<span class="stamp {stampOf(project.latestStatus)}">
				{shipStatusLabel(project.latestStatus)}
			</span>
		</p>
		{#if project.replacesWhat}
			<p class="replaces">replaces <Struck text={project.replacesWhat} seed={i} /></p>
		{/if}
		<p class="description">{project.description}</p>
	</section>
{/each}

<style>
	.actions {
		margin-top: 32px;
	}

	.deleted {
		display: inline-block;
		background: var(--color-blush);
		padding: 0 6px;
		margin-top: 12px;
	}

	.note {
		color: var(--color-eyes);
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

	.tag {
		font-family: var(--font-heading);
		background: var(--color-perf);
		padding: 0 6px;
	}

	/* a rubber stamp, a bit crooked, colored by how the last ship went */
	.stamp {
		font-family: var(--font-heading);
		border: 2px solid var(--color-ink);
		padding: 0 6px;
		rotate: -2deg;
	}

	.stamp.approved {
		background: var(--color-blush);
	}

	.stamp.changes {
		border-style: dashed;
	}

	.stamp.rejected {
		background: var(--color-ink);
		color: var(--color-paper);
	}

	.stamp.none,
	.stamp.neutral {
		border-color: var(--color-eyes);
		color: var(--color-eyes);
	}

	.replaces {
		margin-bottom: 8px;
	}

	.description {
		overflow-wrap: anywhere;
	}
</style>
