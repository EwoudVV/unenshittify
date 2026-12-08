<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { formatRolls, KIND_LABELS, REGION_LABELS, SHOP_REGIONS } from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Item = (typeof data.items)[number];

	const on = $derived(data.items.filter((item) => item.isActive));
	const off = $derived(data.items.filter((item) => !item.isActive));

	const doneText: Record<string, string> = { added: 'added.', saved: 'saved.' };

	// after turning one on or off, say what changed: it moves to the other list
	const turned = $derived.by(() => {
		if (!form || !('turned' in form)) return '';
		const item = data.items.find((i) => i.id === form.id);
		if (!item) return '';
		return form.turned === 'on'
			? `${item.name} is on. makers can order it now.`
			: `${item.name} is off. nobody can order it now.`;
	});
	const problem = $derived(form && 'problem' in form ? form.problem : '');

	// "physical", "grant" or "parts money"
	const kindName = (item: Item) => KIND_LABELS[item.kind].split(':')[0];
	const ordersText = (count: number) =>
		count === 0 ? 'no orders yet' : count === 1 ? '1 order' : `${count} orders`;

	let sending = $state<number | null>(null);
</script>

<svelte:head>
	<title>items · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/fulfillment">fulfillment</a></p>
		<h1>items</h1>
		<p class="lede">
			everything in the shop. turning items on and off is how the weekly drops work.
		</p>
		{#if data.done && doneText[data.done] && !form}
			<div class="notice"><Alert variant="success">{doneText[data.done]}</Alert></div>
		{/if}
		{#if turned}
			<div class="notice"><Alert variant="success">{turned}</Alert></div>
		{/if}
		{#if problem}
			<div class="notice"><Alert variant="danger">{problem}</Alert></div>
		{/if}
		<div class="actions">
			<Button
				variant="primary"
				wobble="interact"
				onclick={() => void goto('/fulfillment/items/new')}
			>
				add an item
			</Button>
		</div>
	</div>

	{#snippet list(items: Item[])}
		<ul class="items">
			{#each items as item (item.id)}
				<li>
					<img class="picture" src={item.imageUrl} alt="" loading="lazy" />
					<div class="body">
						<h3><a href="/fulfillment/items/{item.id}">{item.name}</a></h3>
						<p class="meta">
							<Badge variant="outline" size="sm">{kindName(item)}</Badge>
							{ordersText(item.orders)}
						</p>
						<dl class="prices">
							{#each SHOP_REGIONS as region (region)}
								{@const price = item.prices[region]}
								<div>
									<dt>{REGION_LABELS[region]}</dt>
									<dd>{price === null ? '-' : formatRolls(price)}</dd>
								</div>
							{/each}
						</dl>
						<div class="buttons">
							<form
								method="POST"
								action="?/toggle"
								use:enhance={() => {
									sending = item.id;
									return async ({ update }) => {
										await update();
										sending = null;
									};
								}}
							>
								<input type="hidden" name="id" value={item.id} />
								<input type="hidden" name="turn" value={item.isActive ? 'off' : 'on'} />
								<Button
									type="submit"
									size="sm"
									variant={item.isActive ? 'outline' : 'primary'}
									wobble="interact"
									loading={sending === item.id}
									aria-label="{item.isActive ? 'turn off' : 'turn on'} {item.name}"
								>
									{item.isActive ? 'turn off' : 'turn on'}
								</Button>
							</form>
							<Button
								size="sm"
								variant="outline"
								wobble="interact"
								aria-label="edit {item.name}"
								onclick={() => void goto(`/fulfillment/items/${item.id}`)}
							>
								edit
							</Button>
						</div>
					</div>
				</li>
			{/each}
		</ul>
	{/snippet}

	<hr class="perf" />
	<section class="part">
		<h2>on <Badge size="sm">{on.length}</Badge></h2>
		<p class="hint">in the shop right now. makers can order these.</p>
		{#if on.length > 0}
			{@render list(on)}
		{:else}
			<EmptyState
				icon="store"
				title={data.items.length === 0 ? 'no items yet' : 'nothing is on right now'}
				description=""
			/>
		{/if}
	</section>

	<hr class="perf" />
	<section class="part">
		<h2>off <Badge size="sm">{off.length}</Badge></h2>
		<p class="hint">nobody can order these. turn them on when their drop starts.</p>
		{#if off.length > 0}
			{@render list(off)}
		{:else}
			<EmptyState icon="archive" title="nothing is off" description="" />
		{/if}
	</section>
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	.notice,
	.actions {
		margin-top: 24px;
	}

	h2 {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 2rem;
	}

	.hint {
		color: var(--ui-muted);
		margin: 8px 0 20px;
	}

	.items {
		display: grid;
		gap: 24px;
		list-style: none;
		padding: 0;
	}

	.items li {
		display: grid;
		grid-template-columns: 96px 1fr;
		gap: 16px;
		align-items: start;
	}

	.picture {
		width: 96px;
		aspect-ratio: 1;
		object-fit: cover;
		border: var(--ui-border-width) solid var(--ui-border);
		border-radius: var(--ui-radius);
		background: var(--ui-surface-muted);
	}

	.body {
		display: grid;
		gap: 8px;
		min-width: 0;
	}

	h3 {
		overflow-wrap: anywhere;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		color: var(--ui-muted);
	}

	/* a price list: one region a line, two side by side when theres room */
	.prices {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
		column-gap: 24px;
	}

	.prices div {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}

	.prices dt {
		color: var(--ui-muted);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 4px;
	}
</style>
