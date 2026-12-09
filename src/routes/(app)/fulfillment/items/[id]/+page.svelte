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
	const errors = $derived(
		(form && 'errors' in form ? form.errors : {}) as Record<string, string | undefined>
	);
	const problem = $derived(form && 'problem' in form ? form.problem : '');
	const ordersText = $derived(
		data.item.orders === 0
			? 'nobody ordered it yet'
			: `${data.item.orders} ${data.item.orders === 1 ? 'order' : 'orders'} so far`
	);
</script>

<svelte:head>
	<title>edit {data.item.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/fulfillment/items">items</a></p>
		<h1>{data.item.name}</h1>
		<p class="lede">
			{ordersText}. changes show up in the shop right away, and orders keep the price they paid.
		</p>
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
		<ItemFields {values} {errors} imageUrl={data.item.imageUrl} />

		{#if problem}
			<Alert variant="danger">{problem}</Alert>
		{:else if Object.keys(errors).length > 0}
			<Alert variant="danger">a few things need fixing, theyre marked above.</Alert>
		{/if}
		<div class="actions">
			<Button type="submit" variant="primary" wobble="interact" loading={sending}>
				{sending ? 'saving...' : 'save changes'}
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

	h1 {
		overflow-wrap: anywhere;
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
