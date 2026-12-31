<script lang="ts">
	import { goto } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { extractImagePalette, type ExtractedPalette } from '#lib/imagePalette.ts';
	import { waitedText } from '#lib/review.ts';
	import { formatDate } from '#lib/ships.ts';
	import {
		formatRolls,
		ORDER_STATUS_LABELS,
		orderStatusBadge,
		REGION_LABELS
	} from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Order = (typeof data.waiting)[number];

	const decidedText: Record<string, string> = {
		fulfilled: 'marked sent. wipey is telling them.',
		rejected: 'rejected. their rolls are back and wipey is telling them why.',
		cancelled: 'cancelled. their rolls are back and wipey is telling them why.'
	};

	let activeTab = $state<'waiting' | 'decided'>('waiting');
	let search = $state('');

	const queueTabs = $derived<TabItem[]>([
		{ value: 'waiting', label: `waiting (${data.waiting.length})`, icon: 'clock' },
		{ value: 'decided', label: `decided (${data.done.length})`, icon: 'archive' }
	]);

	const waitingRolls = $derived(
		data.waiting.reduce((sum, order) => sum + Number(order.rolls || 0), 0)
	);

	function filterOrders(rows: Order[]): Order[] {
		const q = search.trim().toLowerCase();
		if (!q) return rows;
		return rows.filter((order) => {
			return (
				String(order.id).includes(q.replace(/^#/, '')) ||
				order.what.toLowerCase().includes(q) ||
				order.who.toLowerCase().includes(q) ||
				(order.whoHandle?.toLowerCase().includes(q.replace(/^@/, '')) ?? false) ||
				(order.project?.name.toLowerCase().includes(q) ?? false)
			);
		});
	}

	const visibleRows = $derived(
		filterOrders(activeTab === 'waiting' ? data.waiting : data.done)
	);

	let clientPalettes = $state<Record<number, ExtractedPalette>>({});

	function registerImage(node: HTMLImageElement, orderId: number) {
		let currentId = orderId;
		const run = () => {
			if (clientPalettes[currentId]) return;
			if (!node.complete || node.naturalWidth === 0) return;
			const extracted = extractImagePalette(node, 'right');
			if (extracted) {
				clientPalettes[currentId] = extracted;
			}
		};
		node.addEventListener('load', run);
		if (node.complete && node.naturalWidth > 0) run();
		return {
			update(nextId: number) {
				currentId = nextId;
				run();
			},
			destroy() {
				node.removeEventListener('load', run);
			}
		};
	}
</script>

<svelte:head>
	<title>fulfillment · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="top-nav">
			<Button variant="outline" size="sm" onclick={() => void goto('/admin')}>
				<span class="btn-with-icon">
					<Icon name="arrow-left" size={14} />
					<span>back to admin</span>
				</span>
			</Button>
		</div>

		<div class="title-row">
			<h1>
				fulfillment
				<Badge variant={data.waiting.length > 0 ? 'accent' : 'neutral'}>
					{data.waiting.length} waiting
				</Badge>
			</h1>

			<Button
				variant="primary"
				size="md"
				wobble="interact"
				onclick={() => void goto('/fulfillment/items')}
			>
				<span class="btn-with-icon">
					<Icon name="store" size={15} />
					<span>shop items</span>
				</span>
			</Button>
		</div>

		<p class="lede">
			shop orders, oldest first. send them, or say why not and the rolls go back.
		</p>

		{#if data.decided && decidedText[data.decided]}
			<div class="notice">
				<Alert variant="success">{decidedText[data.decided]}</Alert>
			</div>
		{/if}

		<div class="summary-strip">
			<div class="mini-stat">
				<span class="mini-val">{data.waiting.length}</span>
				<span class="mini-lbl btn-with-icon">
					<Icon name="clock" size={13} />
					<span>waiting in queue</span>
				</span>
			</div>
			<div class="mini-stat">
				<span class="mini-val">{formatRolls(waitingRolls)}</span>
				<span class="mini-lbl btn-with-icon">
					<Icon name="coins" size={13} />
					<span>rolls queued</span>
				</span>
			</div>
			<div class="mini-stat">
				<span class="mini-val">{data.done.length}</span>
				<span class="mini-lbl btn-with-icon">
					<Icon name="check" size={13} />
					<span>recently decided</span>
				</span>
			</div>
		</div>

		<div class="controls-bar">
			<div class="search-wrap">
				<Input
					placeholder="search #order, item, maker, @handle, or project..."
					bind:value={search}
				/>
			</div>

			<div class="tabs-row">
				<Tabs items={queueTabs} bind:value={activeTab} size="sm" wobble="interact" />
				{#if activeTab === 'decided'}
					<span class="decided-hint">last 50 sent, rejected or cancelled</span>
				{/if}
			</div>
		</div>

		<div class="orders-section">
			{#if visibleRows.length === 0}
				<EmptyState
					icon={activeTab === 'waiting' ? 'inbox' : 'archive'}
					title={search
						? 'no matching orders'
						: activeTab === 'waiting'
							? 'nothing waiting'
							: 'nothing decided yet'}
					description={search
						? 'try clearing your search.'
						: activeTab === 'waiting'
							? 'all shop orders have been handled.'
							: 'decisions will show up here.'}
				/>
			{:else}
				<ol class="orders-list">
					{#each visibleRows as order (order.id)}
						<li>
							<a class="order-card-link" href="/fulfillment/orders/{order.id}">
								<Card
									seed={200 + order.id}
									padding="sm"
									wobble="interact"
									class="order-card-shell"
								>
									<div class="order-card-inner">
										<div class="order-media">
											{#if order.itemImage}
												<img
													src={order.itemImage}
													alt=""
													crossorigin="anonymous"
													loading="lazy"
													decoding="async"
													use:registerImage={order.id}
												/>
											{:else}
												<div class="order-thumb-fallback" aria-hidden="true">
													<Icon name="store" size={24} />
												</div>
											{/if}
											<div class="order-dither-seam" aria-hidden="true">
												<DitherEdge
													side="right"
													bgColor="transparent"
													color="var(--ui-surface, #ffffff)"
													midColor={clientPalettes[order.id]?.mid ?? ''}
													cellSize={4}
													rows={16}
													cols={40}
													layers={5}
													seed={17 + order.id}
												/>
											</div>
										</div>

										<div class="order-content">
											<div class="order-body">
												<div class="order-top">
													<span class="order-id">#{order.id}</span>
													<span class="order-what">
														<EmojiText text={order.what} />
													</span>
													<Badge variant="neutral" size="sm">{order.itemKind}</Badge>
												</div>

												<div class="order-meta">
													<span class="maker-chip">
														<Avatar
															src={order.whoAvatar ?? undefined}
															name={order.who || 'maker'}
															size="sm"
														/>
														<span class="maker-name">{order.who || 'someone'}</span>
														{#if order.whoHandle}
															<span class="maker-handle">@{order.whoHandle}</span>
														{/if}
													</span>
													<span class="dot">·</span>
													<span class="meta-item">
														<Icon name="globe" size={12} />
														<span>{REGION_LABELS[order.region]}</span>
													</span>
													<span class="dot">·</span>
													<span>{formatDate(order.requestedAt)}</span>
												</div>
											</div>

											<div class="order-right">
												<div class="order-badges">
													{#if activeTab === 'decided'}
														<Badge variant={orderStatusBadge(order.status)} size="sm">
															{ORDER_STATUS_LABELS[order.status]}
														</Badge>
													{:else}
														<Badge variant="accent" size="sm">{waitedText(order.requestedAt)}</Badge>
													{/if}
													<span class="rolls-pill">
														<Icon name="coins" size={12} />
														<span>{formatRolls(order.rolls)}</span>
													</span>
												</div>

												{#if order.project}
													<div class="project-chip" title={order.project.name}>
														<Icon name="folder" size={12} />
														<span>{order.project.name}</span>
													</div>
												{/if}
											</div>
										</div>
									</div>
								</Card>
							</a>
						</li>
					{/each}
				</ol>
			{/if}
		</div>
	</div>
</div>

<style>
	.ui-theme,
	.part {
		min-width: 0;
	}

	.header-part {
		padding-top: 8px;
		padding-bottom: 40px;
	}

	.top-nav {
		margin-bottom: 12px;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	h1 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		font-size: clamp(1.6rem, 5.8vw, 2.2rem);
		line-height: 1.1;
	}

	.top-nav :global(button),
	.title-row :global(button) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.24s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.top-nav :global(button),
		.title-row :global(button) {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.top-nav :global(button:active:not(:disabled)),
	.title-row :global(button:active:not(:disabled)) {
		transform: scale(0.97, 0.94);
	}

	.lede {
		margin-top: 8px;
		color: var(--ui-muted);
		max-width: 68ch;
	}

	.notice {
		margin-top: 16px;
	}

	.summary-strip {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
		margin-top: 20px;
	}

	@media (max-width: 600px) {
		.summary-strip {
			grid-template-columns: 1fr;
		}
	}

	.mini-stat {
		display: grid;
		gap: 4px;
		min-width: 0;
		padding: 12px 14px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(in srgb, var(--ui-surface) 60%, transparent);
	}

	.mini-val {
		font-family: var(--ui-font-heading);
		font-size: clamp(1.15rem, 4vw, 1.35rem);
		line-height: 1.15;
	}

	.mini-lbl {
		font-size: 0.84rem;
		color: var(--ui-muted);
	}

	.controls-bar {
		display: grid;
		gap: 12px;
		margin-top: 20px;
		min-width: 0;
	}

	.search-wrap {
		width: 100%;
		min-width: 0;
	}

	.tabs-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		min-width: 0;
		max-width: 100%;
	}

	.tabs-row :global(.ui-tabs) {
		max-width: 100%;
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		overscroll-behavior-x: contain;
		scroll-snap-type: x proximity;
		scrollbar-width: none;
	}

	.tabs-row :global(.ui-tabs::-webkit-scrollbar) {
		display: none;
	}

	.tabs-row :global(.ui-tabs button) {
		flex: none;
		scroll-snap-align: start;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	.decided-hint {
		font-size: 0.84rem;
		color: var(--ui-muted);
	}

	.orders-section {
		margin-top: 16px;
		min-width: 0;
	}

	.orders-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 12px;
	}

	.order-card-link {
		display: block;
		color: inherit;
		text-decoration: none;
		background: transparent;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.26s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.order-card-link {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.order-card-link:hover,
	.order-card-link:focus-visible {
		background: transparent;
		text-decoration: none;
		transform: translateY(-1px);
	}

	.order-card-link:active {
		transform: scale(0.985, 0.96);
	}

	.orders-list :global(.order-card-shell .ui-card) {
		padding: 0;
		overflow: hidden;
	}

	.order-card-inner {
		display: flex;
		align-items: stretch;
		min-height: 98px;
	}

	.order-media {
		position: relative;
		flex: none;
		width: 176px;
		background: var(--ui-surface-muted);
		overflow: hidden;
	}

	.order-media img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.order-thumb-fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding-right: 28px;
		color: var(--ui-muted);
	}

	.order-dither-seam {
		position: absolute;
		top: 0;
		bottom: 0;
		right: -2px;
		z-index: 2;
		pointer-events: none;
		display: flex;
		align-items: stretch;
	}

	.order-dither-seam :global(.ui-dither-edge) {
		margin: 0;
		height: 100%;
	}

	.order-content {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 16px;
		padding: 12px 16px 12px 10px;
	}

	@media (min-width: 680px) {
		.order-content {
			flex-wrap: nowrap;
		}
	}

	.order-body {
		flex: 1 1 0%;
		display: grid;
		gap: 5px;
		min-width: 0;
	}

	.order-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.order-id {
		flex: none;
		font-family: var(--ui-font-heading);
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.order-what {
		font-family: var(--ui-font-heading);
		font-size: 1.02rem;
		overflow-wrap: anywhere;
		min-width: 0;
	}

	.order-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		font-size: 0.84rem;
		color: var(--ui-muted);
	}

	.maker-chip,
	.meta-item {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}

	.maker-name {
		color: var(--ui-ink);
	}

	.maker-handle {
		color: var(--ui-muted);
	}

	.order-right {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 6px;
		flex: none;
	}

	.order-badges {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.rolls-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-family: var(--ui-font-heading);
		font-size: 0.88rem;
		color: var(--ui-ink);
	}

	.project-chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		max-width: 155px;
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.project-chip :global(svg) {
		flex: none;
	}

	.project-chip span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (max-width: 640px) {
		.title-row :global(button),
		.top-nav :global(button) {
			min-height: 44px;
		}

		.title-row :global(button) {
			width: 100%;
			justify-content: center;
		}

		.search-wrap :global(input) {
			font-size: max(16px, 1rem);
			min-height: 44px;
		}

		.order-card-inner {
			flex-direction: column;
			min-height: 0;
		}

		.order-media {
			width: 100%;
			height: 140px;
		}

		.order-thumb-fallback {
			padding-right: 0;
		}

		.order-dither-seam {
			display: none;
		}

		.order-content {
			padding: 12px 14px;
			gap: 10px;
		}

		.order-body {
			flex: 1 1 100%;
		}

		.order-right {
			flex-direction: row;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			width: 100%;
		}

		.project-chip {
			max-width: 100%;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.order-card-link:hover,
		.order-card-link:focus-visible,
		.order-card-link:active,
		.top-nav :global(button:active:not(:disabled)),
		.title-row :global(button:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .order-card-link:hover,
	:global([data-ui-motion='reduced']) .order-card-link:focus-visible,
	:global([data-ui-motion='reduced']) .order-card-link:active,
	:global([data-ui-motion='reduced']) .top-nav :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .title-row :global(button:active:not(:disabled)) {
		transform: none;
	}
</style>
