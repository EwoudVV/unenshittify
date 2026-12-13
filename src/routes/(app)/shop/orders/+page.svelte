<script lang="ts">
	import { goto } from '$app/navigation';
	import { formatDate } from '#lib/ships.ts';
	import { formatRolls, ORDER_STATUS_LABELS, orderStatusBadge } from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Order = NonNullable<typeof data.orders>[number] & {
		updatedAt?: string;
	};
</script>

<svelte:head>
	<title>your orders · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="title-header">
			<h1>your orders</h1>
			<Button variant="outline" size="sm" onclick={() => void goto('/shop')}>
				<span class="btn-with-icon">
					<Icon name="arrow-left" size={14} />
					<span>back to shop</span>
				</span>
			</Button>
		</div>

		{#if !data.orders}
			<p class="lede">log in to see your orders.</p>
			<div class="actions">
				{#if data.loginOpen}
					<Button
						variant="primary"
						wobble="interact"
						onclick={() => (window.location.href = '/auth/login?next=/shop/orders')}
					>
						log in with hack club
					</Button>
				{:else}
					<p class="note">logging in isnt open yet.</p>
				{/if}
			</div>
		{:else}
			<p class="order-count">
				{data.orders.length} {data.orders.length === 1 ? 'order' : 'orders'} · newest first · click an
				order to view details.
			</p>
			{#if 'placed' in data && data.placed}
				<div class="notice">
					<Alert variant="success">
						ordered. it waits for the shopkeeper now, and wipey dms you when that changes.
					</Alert>
				</div>
			{/if}
		{/if}
	</div>

	{#if data.orders}
		<hr class="perf" />
		<section class="part orders-part">
			{#if data.orders.length === 0}
				<EmptyState
					icon="receipt"
					title="no orders yet"
					description="what you get in the shop shows up here."
				>
					{#snippet action()}
						<Button variant="primary" wobble="interact" onclick={() => void goto('/shop')}>
							go to the shop
						</Button>
					{/snippet}
				</EmptyState>
			{:else}
				<ol class="orders-list">
					{#each data.orders as rawOrder (rawOrder.id)}
						{@const order = rawOrder as Order}
						<li>
							<a href="/shop/orders/{order.id}" class="split-order-card">
								<div class="order-media">
									{#if order.item.imageUrl}
										<img src={order.item.imageUrl} alt={order.what} loading="lazy" decoding="async" />
									{:else}
										<div class="media-fallback" aria-hidden="true">
											<Icon name="receipt" size={28} />
										</div>
									{/if}
									<div class="dither-seam" aria-hidden="true">
										<DitherEdge
											side="right"
											bgColor="transparent"
											color="var(--ui-surface, #fff8f0)"
											cellSize={6}
											rows={22}
											layers={5}
											seed={31 + order.id}
										/>
									</div>
								</div>

								<div class="order-body">
									<div class="order-head">
										<h2>{order.what}</h2>
										<Badge variant={orderStatusBadge(order.status)}>
											{ORDER_STATUS_LABELS[order.status]}
										</Badge>
									</div>

									<dl class="order-metrics">
										<div>
											<dt>total</dt>
											<dd><span class="rolls-chip">{formatRolls(Math.round(order.totalRolls))}</span></dd>
										</div>
										<div>
											<dt>{order.item.kind === 'parts' ? 'cost' : 'quantity'}</dt>
											<dd>{order.item.kind === 'parts' ? `$${order.quantity}` : order.quantity}</dd>
										</div>
										<div>
											<dt>ordered</dt>
											<dd>{formatDate(order.requestedAt)}</dd>
										</div>
										<div>
											<dt>updated</dt>
											<dd>{formatDate(order.updatedAt ?? order.requestedAt)}</dd>
										</div>
									</dl>
								</div>
							</a>
						</li>
					{/each}
				</ol>
			{/if}
		</section>
	{/if}
</div>

<style>
	.header-part {
		padding-top: 24px;
		padding-bottom: 18px;
	}

	.title-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.order-count {
		margin-top: 8px;
		font-size: 0.92rem;
		color: var(--ui-muted);
	}

	.actions {
		margin-top: 24px;
	}

	.notice {
		margin-top: 16px;
	}

	.orders-part {
		padding-top: 20px;
	}

	.orders-list {
		display: flex;
		flex-direction: column;
		gap: 16px;
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.split-order-card {
		display: flex;
		flex-direction: row;
		align-items: stretch;
		min-width: 0;
		text-decoration: none;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius, 10px);
		overflow: hidden;
		background: var(--ui-surface, #fff8f0);
		color: var(--ui-ink, #2b0f54);
		transition: transform 0.14s ease;
	}

	.split-order-card:hover {
		transform: translateY(-2px);
	}

	.split-order-card:focus-visible {
		outline: 2px solid var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.order-media {
		position: relative;
		width: clamp(180px, 28%, 240px);
		min-height: 120px;
		flex: none;
		overflow: hidden;
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.order-media img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.media-fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding-right: 48px;
		color: var(--ui-muted);
	}

	.dither-seam {
		position: absolute;
		top: 0;
		bottom: 0;
		right: -2px;
		z-index: 2;
		display: flex;
		align-items: stretch;
		pointer-events: none;
		line-height: 0;
	}

	.dither-seam :global(svg) {
		height: 100%;
		width: auto;
	}

	.order-body {
		position: relative;
		z-index: 1;
		margin-left: -2px;
		flex: 1 1 auto;
		min-width: 0;
		padding: 18px 22px;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 10px;
		background: var(--ui-surface, #fff8f0);
	}

	.order-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
	}

	.order-head h2 {
		font-size: 1.28rem;
		line-height: 1.18;
		overflow-wrap: anywhere;
		min-width: 0;
	}

	.order-metrics {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, auto));
		gap: 8px 20px;
		margin: 0;
		padding-top: 6px;
		border-top: 1.5px dashed rgba(35, 11, 71, 0.14);
	}

	.order-metrics dt {
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--ui-muted);
	}

	.order-metrics dd {
		margin: 3px 0 0;
		font-size: 0.9rem;
		font-family: var(--ui-font-heading);
		color: var(--ui-ink);
	}

	.rolls-chip {
		display: inline-block;
		font-family: var(--ui-font-heading);
		color: var(--ui-ink);
		background: var(--ui-accent, #ffbfea);
		padding: 1px 7px;
		border-radius: 4px;
	}

	@media (max-width: 720px) {
		.order-metrics {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.note {
		color: var(--ui-muted);
	}

	@media (max-width: 639px) {
		.split-order-card {
			flex-direction: column;
		}

		.order-media {
			width: 100%;
			aspect-ratio: 16 / 9;
			min-height: 120px;
		}

		.media-fallback {
			padding-right: 0;
		}

		.dither-seam {
			display: none;
		}

		.order-body {
			margin-left: 0;
			padding: 14px 18px 18px;
		}
	}
</style>
