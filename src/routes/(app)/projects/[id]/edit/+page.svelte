<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import ProjectFields from '#lib/components/ProjectFields.svelte';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import Checkbox from '#ui/Checkbox.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let sending = $state(false);
	// the kit's Checkbox has no name, so a hidden input sends "sure=on" like a ticked box would
	let sure = $state(false);
	const values = $derived(
		((form && 'values' in form ? form.values : undefined) ?? data.values) as Record<string, string>
	);
	const errors = $derived(
		((form && 'errors' in form ? form.errors : undefined) ?? {}) as Record<
			string,
			string | undefined
		>
	);
	const deleteProblem = $derived(form && 'deleteProblem' in form ? String(form.deleteProblem) : '');
</script>

<svelte:head>
	<title>edit {data.project.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/projects/{data.project.id}">{data.project.name}</a></p>
		<h1>edit</h1>
		<p class="lede">change anything, like a new repo or a better description.</p>
	</div>

	<form
		method="POST"
		action="?/save"
		class="part"
		use:enhance={() => {
			sending = true;
			return async ({ update }) => {
				await update({ reset: false });
				sending = false;
			};
		}}
	>
		{#if Object.keys(errors).length > 0}
			<Alert variant="danger">a few things need fixing, theyre marked below.</Alert>
		{/if}

		<ProjectFields
			{values}
			{errors}
			kindLocked={data.kindLocked}
			hackatimeProjects={data.hackatimeProjects}
			hackatimeState={data.hackatimeState}
			hackatimeLinkOpen={data.hackatimeLinkOpen}
		/>

		<div class="actions">
			<Button type="submit" variant="primary" wobble="interact" loading={sending}>
				{sending ? 'saving...' : 'save'}
			</Button>
			<Button
				variant="outline"
				wobble="interact"
				onclick={() => void goto(`/projects/${data.project.id}`)}
			>
				cancel
			</Button>
		</div>
	</form>

	{#if data.canDelete}
		<hr class="perf" />
		<form method="POST" action="?/delete" class="part delete">
			<h2>delete it</h2>
			<p class="hint">only before it ships. this cant be undone.</p>
			<Checkbox bind:checked={sure} label="yes, delete {data.project.name}" wobble="interact" />
			{#if sure}<input type="hidden" name="sure" value="on" />{/if}
			{#if deleteProblem}<Alert variant="danger">{deleteProblem}</Alert>{/if}
			<div>
				<Button type="submit" variant="danger" wobble="interact">delete project</Button>
			</div>
		</form>
	{/if}
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	form {
		display: grid;
		gap: 28px;
	}

	.delete {
		gap: 16px;
	}

	.delete h2 {
		font-size: 2rem;
	}

	.hint {
		color: var(--ui-muted);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
</style>
