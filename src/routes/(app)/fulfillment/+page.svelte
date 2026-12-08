<script lang="ts">
	import { goto } from '$app/navigation';
	import { waitedText } from '#lib/review.ts';
	import { formatDate } from '#lib/ships.ts';
	import { formatRolls, ORDER_STATUS_LABELS, orderStatusBadge, REGION_LABELS } from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Order = (typeof data.waiting)[number];

	// what the order page sends people back here with
	const decidedText: Record<string, string> = {
		fulfilled: 'marked sent. wipey is telling them.',
		rejected: 'rejected. their rolls are back and wipey is telling them why.',
		cancelled: 'cancelled. their rolls are back and wipey is telling them why.'
	};
</script>

<svelte:head>
	<title>fulfillment · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/admin">admin</a></p>
		<h1>fulfillment</h1>
		<p class="lede">shop orders, oldest first. send them, or say why not and the rolls go back.</p>
		{#if data.decided && decidedText[data.decided]}
			<div class="notice"><Alert variant="success">{decidedText[data.decided]}</Alert></div>
		{/if}
		<div class="actions">
			<Button variant="outline" wobble="interact" onclick={() => void goto('/fulfillment/items')}>
				edit the items
			</Button>
		</div>
	</div>

	<!-- one order per row: what, then who, rolls, region, when and the project for parts money -->
	{#snippet orders(rows: Order[], decided: boolean)}
		<ol class="orders">
			{#each rows as order (order.id)}
				<li>
					<a class="what" href="/fulfillment/orders/{order.id}">#{order.id} {order.what}</a>
					<span class="state">
						{#if decided}
							<Badge variant={orderStatusBadge(order.status)} size="sm">
								{ORDER_STATUS_LABELS[order.status]}
							</Badge>
						{:else}
							<Badge size="sm">{waitedText(order.requestedAt)}</Badge>
						{/if}
					</span>
					<span class="meta">
						{order.who || 'someone'} · {formatRolls(order.rolls)} · {REGION_LABELS[order.region]} · ordered
						{formatDate(order.requestedAt)}
						{#if order.project}
							· for
							{#if data.projectLinks}
								<a href="/admin/projects/{order.project.id}">{order.project.name}</a>
							{:else}
								{order.project.name}
							{/if}
						{/if}
					</span>
				</li>
			{/each}
		</ol>
	{/snippet}

	<hr class="perf" />
	<section class="part">
		<h2>waiting <Badge size="sm">{data.waiting.length}</Badge></h2>
		{#if data.waiting.length === 0}
			<EmptyState icon="inbox" title="nothing waiting" description="" />
		{:else}
			{@render orders(data.waiting, false)}
		{/if}
	</section>

	<hr class="perf" />
	<section class="part">
		<h2>decided</h2>
		<p class="hint">the last 50 that got sent, rejected or cancelled.</p>
		{#if data.done.length === 0}
			<EmptyState icon="archive" title="nothing decided yet" description="" />
		{:else}
			{@render orders(data.done, true)}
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
		margin-bottom: 16px;
	}

	.hint {
		color: var(--ui-muted);
		margin-bottom: 16px;
	}

	.orders {
		display: grid;
		gap: 16px;
		list-style: none;
		padding: 0;
	}

	.orders li {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 4px 12px;
		align-items: baseline;
	}

	.what {
		overflow-wrap: anywhere;
	}

	.state {
		grid-column: 2;
		grid-row: 1;
	}

	.meta {
		grid-column: 1 / -1;
		color: var(--ui-muted);
		overflow-wrap: anywhere;
	}
</style>
