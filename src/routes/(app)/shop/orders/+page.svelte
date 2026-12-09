<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { formatDate } from '#lib/ships.ts';
	import { formatRolls, ORDER_STATUS_LABELS, orderStatusBadge } from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Order = NonNullable<typeof data.orders>[number];

	// how many: grants count up (one says nothing), parts money is dollars, a physical thing is just the one
	function amount(order: Order): string | null {
		if (order.item.kind === 'grant') return order.quantity > 1 ? `x${order.quantity}` : null;
		if (order.item.kind === 'parts') return `$${order.quantity}`;
		return null;
	}

	const meta = (order: Order) =>
		[
			amount(order),
			formatRolls(order.totalRolls),
			`ordered ${formatDate(order.requestedAt)}`,
			`#${order.id}`
		]
			.filter(Boolean)
			.join(' · ');

	// the order they pressed cancel on, while the dialog asks if theyre sure
	let asking = $state.raw<{ id: number; form: HTMLFormElement } | null>(null);
	const askingOrder = $derived(
		asking ? (data.orders?.find((order) => order.id === asking?.id) ?? null) : null
	);
	// only true while the dialog's yes sends the form, so that send goes through
	let confirmed = false;
	let cancelling = $state<number | null>(null);

	function cancelOrder(orderId: number): SubmitFunction {
		return ({ cancel, formElement }) => {
			if (!confirmed) {
				cancel();
				asking = { id: orderId, form: formElement };
				return;
			}
			asking = null;
			cancelling = orderId;
			return async ({ update }) => {
				await update();
				cancelling = null;
			};
		};
	}

	function confirmCancel() {
		confirmed = true;
		asking?.form.requestSubmit();
		confirmed = false;
	}

	// a problem with an order thats not in the list anymore: said up top instead
	const lostProblem = $derived(
		form && 'problem' in form && !data.orders?.some((order) => order.id === form.orderId)
			? form.problem
			: null
	);
</script>

<svelte:head>
	<title>your orders · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/shop">the shop</a></p>
		<h1>your orders</h1>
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
			<p class="lede">newest first. you can cancel an order while its waiting.</p>
			<!-- only until they do something here, so it never sits next to "cancelled." -->
			{#if 'placed' in data && data.placed && !form}
				<div class="notice">
					<Alert variant="success">
						ordered. it waits for the shopkeeper now, and wipey dms you when that changes.
					</Alert>
				</div>
			{/if}
			{#if lostProblem}
				<div class="notice"><Alert variant="danger">{lostProblem}</Alert></div>
			{/if}
		{/if}
	</div>

	{#if data.orders}
		<hr class="perf" />
		<section class="part">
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
				<ol class="orders">
					{#each data.orders as order (order.id)}
						{@const answer = form?.orderId === order.id ? form : null}
						<li>
							<Card padding="md">
								<div class="order" class:has-picture={Boolean(order.item.imageUrl)}>
									{#if order.item.imageUrl}
										<img class="picture" src={order.item.imageUrl} alt="" loading="lazy" />
									{/if}
									<div class="about">
										<div class="title">
											<h2>{order.item.name}</h2>
											<Badge variant={orderStatusBadge(order.status)}>
												{ORDER_STATUS_LABELS[order.status]}
											</Badge>
										</div>
										<p class="meta">{meta(order)}</p>
										{#if order.project}
											<p>for <a href="/projects/{order.project.id}">{order.project.name}</a></p>
										{/if}
										{#if order.shipsTo}
											<p>ships to {order.shipsTo.city}, {order.shipsTo.country}</p>
										{/if}
										{#if order.trackingUrl}
											<p><a href={order.trackingUrl} rel="noopener nofollow">track it</a></p>
										{/if}
										{#if order.note}
											<p class="said"><span class="label">note:</span> {order.note}</p>
										{/if}
										{#if order.reason}
											<p class="said"><span class="label">why:</span> {order.reason}</p>
										{/if}
										{#if order.status === 'cancelled' || order.status === 'rejected'}
											<p class="note">you got {formatRolls(order.totalRolls)} back.</p>
										{/if}
										{#if answer && 'problem' in answer}
											<Alert variant="danger">{answer.problem}</Alert>
										{:else if answer && 'cancelled' in answer}
											<Alert variant="success">cancelled.</Alert>
										{/if}
										{#if order.status === 'pending'}
											<form method="POST" action="?/cancel" use:enhance={cancelOrder(order.id)}>
												<input type="hidden" name="orderId" value={order.id} />
												<Button
													type="submit"
													variant="outline"
													wobble="interact"
													loading={cancelling === order.id}
												>
													{cancelling === order.id ? 'cancelling...' : 'cancel order'}
													<span class="sr-only">for {order.item.name}</span>
												</Button>
											</form>
										{/if}
									</div>
								</div>
							</Card>
						</li>
					{/each}
				</ol>
			{/if}

			<!-- out here, not in a card: the cards stack above each other, the dialog goes above all -->
			<Dialog
				bind:open={
					() => asking !== null,
					(open) => {
						if (!open) asking = null;
					}
				}
				title={askingOrder ? `cancel ${askingOrder.item.name}?` : 'cancel this order?'}
				torn
			>
				<div class="confirm">
					{#if askingOrder}
						<p>you get {formatRolls(askingOrder.totalRolls)} back right away.</p>
					{/if}
				</div>
				{#snippet footer()}
					<Button variant="outline" onclick={() => (asking = null)}>keep it</Button>
					<Button variant="danger" wobble="interact" onclick={confirmCancel}>yes, cancel it</Button>
				{/snippet}
			</Dialog>
		</section>
	{/if}
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	.actions {
		margin-top: 32px;
	}

	.notice {
		margin-top: 16px;
	}

	.note,
	.meta,
	.label {
		color: var(--ui-muted);
	}

	.orders {
		display: grid;
		gap: 16px;
		list-style: none;
		padding: 0;
	}

	/* the card body is a bit smaller, but these pixel fonts are sharpest at 16px */
	.order {
		display: grid;
		gap: 16px;
		font-size: 1rem;
	}

	.order.has-picture {
		grid-template-columns: 80px minmax(0, 1fr);
		align-items: start;
	}

	.picture {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		border: var(--ui-border-width) solid var(--ui-border);
		border-radius: var(--ui-radius-sm);
		background: var(--ui-surface-muted);
	}

	.about {
		display: grid;
		gap: 6px;
		justify-items: start;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
	}

	h2 {
		font-size: 1rem;
	}

	.label {
		font-family: var(--ui-font-heading);
	}

	.said {
		white-space: pre-line;
	}

	form {
		margin-top: 8px;
	}

	.confirm {
		font-size: 1rem;
	}
</style>
