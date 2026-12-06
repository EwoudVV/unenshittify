<script lang="ts">
	import { enhance } from '$app/forms';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import ProjectFields from '#lib/components/ProjectFields.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let sending = $state(false);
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
		<p class="problem" role="alert">a few things need fixing, theyre marked below.</p>
	{/if}

	<ProjectFields {values} {errors} kindLocked={data.kindLocked} />

	<div class="actions">
		<PaperButton disabled={sending}>{sending ? 'saving...' : 'save'}</PaperButton>
		<PaperButton href="/projects/{data.project.id}" quiet>cancel</PaperButton>
	</div>
</form>

{#if data.canDelete}
	<hr class="perf" />
	<form method="POST" action="?/delete" class="part delete">
		<h2>delete it</h2>
		<p class="hint">only before it ships. this cant be undone.</p>
		<label class="check">
			<input type="checkbox" name="sure" />
			<span>yes, delete {data.project.name}</span>
		</label>
		{#if deleteProblem}<p class="problem" role="alert">{deleteProblem}</p>{/if}
		<div><PaperButton quiet>delete project</PaperButton></div>
	</form>
{/if}

<style>
	.back {
		margin-bottom: 8px;
	}

	form {
		display: grid;
		gap: 28px;
	}

	.problem {
		background: var(--color-blush);
		justify-self: start;
		padding: 2px 8px;
	}

	.delete {
		gap: 16px;
	}

	.delete h2 {
		font-size: 2rem;
	}

	.hint {
		color: var(--color-eyes);
	}

	.check {
		display: flex;
		align-items: baseline;
		gap: 12px;
		cursor: pointer;
	}

	.check input {
		width: 20px;
		height: 20px;
		accent-color: var(--color-ink);
		translate: 0 3px;
		flex: none;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
</style>
