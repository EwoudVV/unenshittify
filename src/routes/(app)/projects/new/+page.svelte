<script lang="ts">
	import { enhance } from '$app/forms';
	import ProjectFields from '#lib/components/ProjectFields.svelte';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	let sending = $state(false);
	const values = $derived((form?.values ?? {}) as Record<string, string>);
	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);
</script>

<svelte:head>
	<title>add a project · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<h1>add a project</h1>
	<p class="lede">start with a name. you can fill in the rest whenever, and ship once its ready.</p>
</div>

<form
	method="POST"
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

	<ProjectFields {values} {errors} />

	<div class="actions">
		<PaperButton disabled={sending}>{sending ? 'adding...' : 'add project'}</PaperButton>
		<PaperButton href="/projects" quiet>cancel</PaperButton>
	</div>
</form>

<style>
	form {
		display: grid;
		gap: 28px;
	}

	.problem {
		background: var(--color-blush);
		justify-self: start;
		padding: 2px 8px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
</style>
