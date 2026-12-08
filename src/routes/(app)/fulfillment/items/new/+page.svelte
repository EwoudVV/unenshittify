<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import ItemFields from '#lib/components/ItemFields.svelte';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let sending = $state(false);
	const values = $derived((form?.values ?? data.values) as Record<string, string | undefined>);
	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);
</script>

<svelte:head>
	<title>add an item · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/fulfillment/items">items</a></p>
		<h1>add an item</h1>
		<p class="lede">it shows up in the shop once its on.</p>
		{#if !data.uploadsOpen}
			<div class="notice">
				<Alert>picture uploads arent set up yet, so items cant be added. ask an admin.</Alert>
			</div>
		{/if}
	</div>

	<hr class="perf" />
	<form
		method="POST"
		enctype="multipart/form-data"
		class="part"
		use:enhance={() => {
			sending = true;
			return async ({ update }) => {
				// keep what they typed and picked, the picture included, if something needs fixing
				await update({ reset: false });
				sending = false;
			};
		}}
	>
		<ItemFields {values} {errors} />

		{#if Object.keys(errors).length > 0}
			<Alert variant="danger">a few things need fixing, theyre marked above.</Alert>
		{/if}
		<div class="actions">
			<Button type="submit" variant="primary" wobble="interact" loading={sending}>
				{sending ? 'adding...' : 'add the item'}
			</Button>
			<Button variant="outline" wobble="interact" onclick={() => void goto('/fulfillment/items')}>
				cancel
			</Button>
		</div>
	</form>
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	.notice {
		margin-top: 16px;
	}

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
