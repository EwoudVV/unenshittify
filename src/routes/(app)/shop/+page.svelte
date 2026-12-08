<script lang="ts">
	import { formatRolls, REGION_LABELS } from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import '#ui/tokens.css';
	import ShopItem from './ShopItem.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// an order that didnt go through for something thats not on the page: said up top instead
	const lostProblem = $derived(
		form && !data.shop?.items.some((item) => item.id === form.itemId) ? form.problem : null
	);
</script>

<svelte:head>
	<title>shop · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<h1>shop</h1>
		{#if !data.shop}
			<p class="lede">log in to see the shop and spend your rolls.</p>
			<div class="actions">
				{#if data.loginOpen}
					<Button
						variant="primary"
						wobble="interact"
						onclick={() => (window.location.href = '/auth/login?next=/shop')}
					>
						log in with hack club
					</Button>
				{:else}
					<p class="note">logging in isnt open yet.</p>
				{/if}
			</div>
		{:else}
			<p class="lede">spend the rolls your projects got you. 1 roll is about $1.</p>
			<dl class="stats">
				<div>
					<dt>your rolls</dt>
					<dd class="rolls">{formatRolls(data.shop.rolls)}</dd>
				</div>
				<div>
					<dt>your region</dt>
					<dd>{REGION_LABELS[data.shop.region]}</dd>
				</div>
			</dl>
			<p class="note">prices are for your region, from the country in your address.</p>
			<p class="orders"><a href="/shop/orders">your orders</a></p>
			{#if !data.shop.eligible}
				<div class="notice">
					<Alert variant="accent">
						only ysws eligible people can order. <a href="/account">your account page</a> shows what hack
						club auth says about you.
					</Alert>
				</div>
			{/if}
			{#if lostProblem}
				<div class="notice"><Alert variant="danger">{lostProblem}</Alert></div>
			{/if}
		{/if}
	</div>

	{#if data.shop}
		{#each data.shop.items as item (item.id)}
			<hr class="perf" />
			<ShopItem {item} shop={data.shop} failed={form?.itemId === item.id ? form : null} />
		{:else}
			<hr class="perf" />
			<section class="part">
				<EmptyState
					icon="store"
					title="nothing in the shop right now"
					description="new things drop every week, so check back soon."
				/>
			</section>
		{/each}
	{/if}
</div>

<style>
	.actions {
		margin-top: 32px;
	}

	.note {
		color: var(--ui-muted);
	}

	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: 16px 48px;
		margin: 32px 0 8px;
	}

	.stats dt {
		color: var(--ui-muted);
	}

	.stats dd {
		font-family: var(--ui-font-heading);
	}

	/* the pink highlighter, like your rolls at the top of the page */
	.rolls {
		justify-self: start;
		background: var(--ui-accent);
		padding: 0 6px;
		margin-left: -6px;
	}

	.stats div {
		display: grid;
	}

	.orders {
		margin-top: 16px;
		font-family: var(--ui-font-heading);
	}

	.notice {
		margin-top: 24px;
	}
</style>
