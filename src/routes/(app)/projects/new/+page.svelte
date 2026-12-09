<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import ProjectFields from '#lib/components/ProjectFields.svelte';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let sending = $state(false);
	const values = $derived((form?.values ?? {}) as Record<string, string>);
	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);
</script>

<svelte:head>
	<title>add a project · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<h1>add a project</h1>
		<p class="lede">
			start with a name. you can fill in the rest whenever, and ship once its ready.
		</p>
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
			<Alert variant="danger">a few things need fixing, theyre marked below.</Alert>
		{/if}

		<ProjectFields
			{values}
			{errors}
			hackatimeProjects={data.hackatimeProjects}
			hackatimeState={data.hackatimeState}
			hackatimeLinkOpen={data.hackatimeLinkOpen}
		/>

		<div class="actions">
			<Button type="submit" variant="primary" wobble="interact" loading={sending}>
				{sending ? 'adding...' : 'add project'}
			</Button>
			<Button variant="outline" wobble="interact" onclick={() => void goto('/projects')}>
				cancel
			</Button>
		</div>
	</form>
</div>

<style>
	form {
		display: grid;
		gap: 28px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
</style>
