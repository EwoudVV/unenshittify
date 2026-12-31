<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { copyToClipboard } from '#lib/clipboard.ts';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { formatDate } from '#lib/ships.ts';
	import {
		formatRolls,
		ORDER_STATUS_LABELS,
		orderStatusBadge,
		REGION_LABELS
	} from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const order = $derived(data.order);

	let confirmingCancel = $state(false);
	let cancelling = $state(false);
	let copiedId = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;
	let confirmed = false;
	let cancelFormEl: HTMLFormElement | undefined = $state();

	async function copyOrderId() {
		await copyToClipboard(String(order.id));
		copiedId = true;
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => {
			copiedId = false;
		}, 1600);
	}

	const submitCancel: SubmitFunction = ({ cancel }) => {
		if (!confirmed) {
			cancel();
			confirmingCancel = true;
			return;
		}
		confirmingCancel = false;
		cancelling = true;
		return async ({ update }) => {
			await update();
			cancelling = false;
		};
	};

	function confirmCancel() {
		confirmed = true;
		cancelFormEl?.requestSubmit();
		confirmed = false;
	}

	const addressLine = $derived(
		order.shipsTo
			? [
					order.shipsTo.line1,
					order.shipsTo.line2,
					order.shipsTo.city,
					order.shipsTo.stateProvince,
					order.shipsTo.zipCode,
					order.shipsTo.country
				]
					.filter(Boolean)
					.join(', ')
			: null
	);
</script>

<svelte:head>
	<title>order #{order.id} · {order.what} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="top-cover-wrap">
		<a href="/shop/orders" class="cover-back-btn">
			<Icon name="arrow-left" size={14} />
			<span>back to orders</span>
		</a>
		<div class="top-cover">
			<div class="cover-visual">
				{#if order.item.imageUrl}
					<img src={order.item.imageUrl} alt={order.what} loading="eager" decoding="async" />
				{:else}
					<div class="media-fallback" aria-hidden="true">
						<Icon name="receipt" size={36} />
					</div>
				{/if}
			</div>
			<div class="cover-seam">
				<DitherEdge
					side="bottom"
					bgColor="transparent"
					color="var(--ui-bg, #fff5ed)"
					cellSize={6}
					rows={18}
					layers={5}
					seed={77 + order.id}
				/>
			</div>
		</div>
	</div>

	<div class="part header-part">
		<div class="title-row">
			<h1>{order.what}</h1>
			<div class="title-badges">
				<button
					type="button"
					class="order-id-copy"
					onclick={() => void copyOrderId()}
					title="Click to copy order ID"
				>
					<Icon name={copiedId ? 'check' : 'copy'} size={13} />
					<span>{copiedId ? `copied #${order.id}` : `order #${order.id}`}</span>
				</button>
				<Badge variant={orderStatusBadge(order.status)}>
					{ORDER_STATUS_LABELS[order.status]}
				</Badge>
			</div>
		</div>

		{#if order.item.description}
			<p class="item-desc">{order.item.description}</p>
		{/if}

		{#if form && 'problem' in form && form.problem}
			<div class="notice"><Alert variant="danger">{form.problem}</Alert></div>
		{:else if form && 'cancelled' in form && form.cancelled}
			<div class="notice"><Alert variant="success">order cancelled and rolls refunded.</Alert></div>
		{/if}

		<div class="order-grid">
			<div class="details-col">
				<Card paper seed={23} padding="md" wobble="interact">
					<div class="details-stack">
						<h2>purchase details</h2>
						<dl class="detail-list">
							<div>
								<dt>order id</dt>
								<dd>#{order.id}</dd>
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
								<dt>last updated</dt>
								<dd>{formatDate(order.updatedAt)}</dd>
							</div>
							<div>
								<dt>shop version</dt>
								<dd>v{order.snapshotVersion}</dd>
							</div>
							<div>
								<dt>region</dt>
								<dd>{REGION_LABELS[order.region]}</dd>
							</div>
						</dl>

						{#if order.options.length > 0}
							<div class="sub-block">
								<h3>selected options</h3>
								<ul class="option-list">
									{#each order.options as opt, idx (idx)}
										<li>
											<span>{opt.name} ({opt.kind})</span>
											{#if Number(opt.extraRolls) > 0}
												<span>+{formatRolls(Math.round(Number(opt.extraRolls)))}</span>
											{/if}
										</li>
									{/each}
								</ul>
							</div>
						{/if}

						{#if addressLine}
							<div class="sub-block">
								<h3>shipping address</h3>
								<p>{addressLine}</p>
							</div>
						{/if}

						{#if order.project}
							<div class="sub-block">
								<h3>project</h3>
								<p><a href="/projects/{order.project.id}">{order.project.name}</a></p>
							</div>
						{/if}

						{#if order.trackingUrl}
							<div class="sub-block">
								<h3>tracking</h3>
								<p><a href={order.trackingUrl} rel="noopener nofollow">{order.trackingUrl}</a></p>
							</div>
						{/if}

						{#if order.reason}
							<div class="sub-block">
								<h3>reason</h3>
								<p>{order.reason}</p>
							</div>
						{/if}
					</div>
				</Card>
			</div>

			<div class="summary-col">
				<Card
					paper
					torn
					tornEdges={['top', 'right', 'bottom', 'left']}
					seed={31}
					padding="md"
					wobble="interact"
				>
					<div class="summary-stack">
						<span class="summary-title">summary</span>
						<div class="summary-total-row">
							<span class="total-label">total paid</span>
							<span class="total-val">{formatRolls(order.totalRolls)}</span>
						</div>

						{#if order.status === 'cancelled' || order.status === 'rejected'}
							<p class="note">you got {formatRolls(order.totalRolls)} back.</p>
						{:else if order.status === 'pending'}
							<p class="note">this order is waiting for review. you can cancel it for a full refund.</p>
							<form
								method="POST"
								action="?/cancel"
								bind:this={cancelFormEl}
								use:enhance={submitCancel}
							>
								<Button type="submit" variant="outline" wobble="interact" loading={cancelling}>
									cancel order
								</Button>
							</form>
						{:else if order.status === 'approved'}
							<p class="note">approved and queued for fulfillment.</p>
						{:else}
							<p class="note">this order has been fulfilled.</p>
						{/if}
					</div>
				</Card>

				{#if order.note}
					<section class="fulfiller-note-section">
						<Card
							paper
							torn
							tornEdges={['top', 'right', 'bottom', 'left']}
							seed={47 + order.id}
							padding="md"
							wobble="interact"
						>
							<div class="note-card-body">
								<h2>note from {order.handledBy ?? 'fulfiller'}</h2>
								<p><EmojiText text={order.note} emojis={data.emojis} /></p>
							</div>
						</Card>
					</section>
				{/if}
			</div>
		</div>
	</div>
</div>

<Dialog bind:open={confirmingCancel} title="cancel {order.what}?" torn>
	<div class="confirm">
		<p>{formatRolls(order.totalRolls)} will come back to your balance right away.</p>
	</div>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (confirmingCancel = false)}>keep it</Button>
		<Button variant="primary" wobble="interact" onclick={confirmCancel}>yes, cancel it</Button>
	{/snippet}
</Dialog>

<style>
	.ui-theme {
		min-width: 0;
		overflow-x: clip;
	}

	.top-cover-wrap {
		position: relative;
		width: 100%;
	}

	.cover-back-btn {
		position: absolute;
		top: 24px;
		left: 20px;
		z-index: 6;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 11px;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(in srgb, var(--ui-bg, #fff5ed) 92%, transparent);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.85rem;
		line-height: 1.2;
		text-decoration: none;
		box-shadow: 0 2px 8px rgba(35, 11, 71, 0.14);
		transition:
			background-color 0.14s ease,
			transform 280ms ease-out;
		transition:
			background-color 0.14s ease,
			transform 340ms linear(0, 0.35 12%, 0.78 24%, 1.04 40%, 1.06 48%, 0.99 66%, 1.01 80%, 1);
	}

	@media (hover: hover) and (pointer: fine) {
		.cover-back-btn:hover {
			background: var(--ui-surface, #ffffff);
			transform: translateY(-1px);
		}
	}

	.cover-back-btn:active {
		transform: scale(0.96, 0.94);
		transition:
			background-color 0.14s ease,
			transform 90ms ease-out;
	}

	.top-cover {
		position: relative;
		width: 100%;
		aspect-ratio: 21 / 9;
		min-height: 180px;
		max-height: 280px;
		overflow: hidden;
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.cover-visual {
		width: 100%;
		height: 100%;
	}

	.cover-visual img {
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
		padding-bottom: 48px;
		color: var(--ui-muted);
	}

	.cover-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -2px;
		z-index: 4;
		pointer-events: none;
		line-height: 0;
	}

	.header-part {
		padding-top: 8px;
		padding-bottom: 32px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.title-badges {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		flex: none;
	}

	.order-id-copy {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 9px;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		border: 1.5px solid var(--ui-border, #230b47);
		border-radius: 6px;
		background: var(--ui-surface, #fff8f0);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		line-height: 1.2;
		cursor: pointer;
		transition:
			background-color 0.12s ease,
			transform 280ms ease-out;
		transition:
			background-color 0.12s ease,
			transform 340ms linear(0, 0.35 12%, 0.78 24%, 1.04 40%, 1.06 48%, 0.99 66%, 1.01 80%, 1);
	}

	@media (hover: hover) and (pointer: fine) {
		.order-id-copy:hover {
			background: var(--ui-accent, #ffbfea);
		}
	}

	.order-id-copy:active {
		background: var(--ui-accent, #ffbfea);
		transform: scale(0.96, 0.94);
		transition:
			background-color 0.12s ease,
			transform 90ms ease-out;
	}

	h1 {
		font-size: clamp(1.4rem, 5.5vw, 1.9rem);
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	.item-desc {
		margin-top: 10px;
		color: var(--ui-muted);
		max-width: 68ch;
	}

	.notice {
		margin-top: 16px;
	}

	.order-grid {
		display: grid;
		gap: 20px;
		margin-top: 22px;
		align-items: start;
	}

	@media (min-width: 820px) {
		.order-grid {
			grid-template-columns: minmax(0, 1.35fr) minmax(260px, 0.9fr);
		}
	}

	.details-stack,
	.summary-stack {
		display: grid;
		gap: 14px;
	}

	.details-stack h2,
	.summary-title {
		font-family: var(--ui-font-heading);
		font-size: 1.1rem;
		color: var(--ui-ink);
	}

	.detail-list {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 12px 18px;
		margin: 0;
	}

	.detail-list > div {
		min-width: 0;
	}

	.detail-list dt {
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.detail-list dd {
		margin: 2px 0 0;
		font-family: var(--ui-font-heading);
		color: var(--ui-ink);
		overflow-wrap: anywhere;
	}

	.sub-block {
		padding-top: 10px;
		border-top: 1.5px dashed rgba(35, 11, 71, 0.16);
		display: grid;
		gap: 4px;
		min-width: 0;
	}

	.sub-block h3 {
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.sub-block p,
	.sub-block a {
		overflow-wrap: anywhere;
		word-break: break-word;
	}

	.option-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 4px;
		font-size: 0.92rem;
	}

	.option-list li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 4px 8px;
		min-width: 0;
	}

	.option-list li > span {
		overflow-wrap: anywhere;
	}

	.summary-total-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}

	.total-label {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	.total-val {
		font-family: var(--ui-font-heading);
		font-size: 1.25rem;
		background: var(--ui-accent);
		padding: 2px 8px;
		border-radius: 5px;
		color: var(--ui-ink);
	}

	.note {
		color: var(--ui-muted);
		font-size: 0.9rem;
	}

	.confirm {
		font-size: 1rem;
		overflow-wrap: anywhere;
	}

	.summary-col {
		display: grid;
		gap: 18px;
	}

	.fulfiller-note-section {
		margin: 0;
	}

	.note-card-body {
		display: grid;
		gap: 8px;
	}

	.note-card-body h2 {
		font-family: var(--ui-font-heading);
		font-size: 1.08rem;
		color: var(--ui-ink);
	}

	.note-card-body p {
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.details-col,
	.summary-col {
		min-width: 0;
	}

	.summary-stack :global(button) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 280ms ease-out;
		transition: transform 340ms
			linear(0, 0.35 12%, 0.78 24%, 1.04 40%, 1.06 48%, 0.99 66%, 1.01 80%, 1);
	}

	.summary-stack :global(button:active:not(:disabled)) {
		transform: scale(0.96, 0.94);
		transition: transform 90ms ease-out;
	}

	@media (max-width: 768px) {
		.header-part {
			padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px));
		}
	}

	@media (max-width: 639px), (pointer: coarse) {
		.cover-back-btn,
		.order-id-copy,
		.summary-stack :global(button) {
			min-height: 44px;
		}
	}

	@media (max-width: 639px) {
		.cover-back-btn {
			top: 14px;
			left: 12px;
			padding: 8px 12px;
		}

		.top-cover {
			aspect-ratio: 16 / 9;
			min-height: 170px;
			max-height: 240px;
		}

		.summary-stack :global(button) {
			width: 100%;
		}
	}

	@media (max-width: 420px) {
		.detail-list {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 12px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.cover-back-btn,
		.order-id-copy,
		.summary-stack :global(button) {
			transition: none;
		}

		.cover-back-btn:hover,
		.cover-back-btn:active,
		.order-id-copy:active,
		.summary-stack :global(button:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .cover-back-btn,
	:global([data-ui-motion='reduced']) .order-id-copy,
	:global([data-ui-motion='reduced']) .summary-stack :global(button) {
		transition: none;
	}

	:global([data-ui-motion='reduced']) .cover-back-btn:hover,
	:global([data-ui-motion='reduced']) .cover-back-btn:active,
	:global([data-ui-motion='reduced']) .order-id-copy:active,
	:global([data-ui-motion='reduced']) .summary-stack :global(button:active:not(:disabled)) {
		transform: none;
	}
</style>
