<script lang="ts">
	import type { ShopRegion } from '@prisma/client';
	import { goto } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import { extractImagePalette, type ExtractedPalette } from '#lib/imagePalette.ts';
	import { formatRolls, KIND_LABELS, REGION_LABELS, SHOP_REGIONS } from '#lib/shop.ts';
	import { outline } from '#lib/wobble.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Select from '#ui/Select.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import type { PixelIconName } from '#ui/pixelarticons.ts';
	import '#ui/tokens.css';
	import type { Attachment } from 'svelte/attachments';
	import { cubicOut } from 'svelte/easing';
	import { fly } from 'svelte/transition';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Item = (typeof data.items)[number];

	const STATUS_ITEMS: TabItem[] = [
		{ value: 'all', label: 'all' },
		{ value: 'on', label: 'live', icon: 'check' },
		{ value: 'off', label: 'off', icon: 'archive' }
	];

	const KIND_ITEMS: TabItem[] = [
		{ value: 'all', label: 'all types' },
		{ value: 'physical', label: 'physical' },
		{ value: 'grant', label: 'grant' },
		{ value: 'parts', label: 'parts' }
	];

	const regionOptions = [
		{ value: 'all', label: 'all regions' },
		...SHOP_REGIONS.map((region) => ({
			value: region,
			label: REGION_LABELS[region]
		}))
	];

	let searchQuery = $state('');
	let statusFilter = $state('all');
	let kindFilter = $state('all');
	let previewRegion = $state<'all' | ShopRegion>('all');
	let filtersOpen = $state(false);
	let filterBtnWrapEl = $state<HTMLDivElement | undefined>(undefined);
	let filterRect = $state<{ top: number; left: number; width: number } | null>(null);
	let hoveredId = $state<number | null>(null);
	let clientPalettes = $state<Record<number, ExtractedPalette>>({});
	let cardSizes = $state<Record<number, { w: number; h: number }>>({});

	function kindIcon(kind: Item['kind']): PixelIconName {
		if (kind === 'grant') return 'gift';
		if (kind === 'parts') return 'sliders';
		return 'store';
	}

	const activeFilterCount = $derived(
		(statusFilter !== 'all' ? 1 : 0) + (kindFilter !== 'all' ? 1 : 0)
	);

	const portalToBody: Attachment<HTMLElement> = (node) => {
		const themeHost = filterBtnWrapEl?.closest('.ui-theme');
		const mode = themeHost?.getAttribute('data-ui-mode');
		if (mode) node.setAttribute('data-ui-mode', mode);
		document.body.appendChild(node);
		return () => node.remove();
	};

	function syncFilterRect() {
		if (!filterBtnWrapEl) {
			filterRect = null;
			return;
		}
		const r = filterBtnWrapEl.getBoundingClientRect();
		const width = Math.min(420, window.innerWidth - 24);
		const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
		filterRect = { top: r.bottom + 6, left, width };
	}

	$effect(() => {
		if (!filtersOpen) {
			filterRect = null;
			return;
		}
		syncFilterRect();
		let raf = 0;
		const onMove = () => {
			if (raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				syncFilterRect();
			});
		};
		const onDown = (e: PointerEvent) => {
			const target = e.target as HTMLElement | null;
			if (
				filterBtnWrapEl &&
				!filterBtnWrapEl.contains(target) &&
				!target?.closest('.filters-flyout')
			) {
				filtersOpen = false;
			}
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') filtersOpen = false;
		};
		window.addEventListener('scroll', onMove, { capture: true, passive: true });
		window.addEventListener('resize', onMove, { passive: true });
		window.addEventListener('pointerdown', onDown);
		window.addEventListener('keydown', onKey);
		return () => {
			if (raf) cancelAnimationFrame(raf);
			window.removeEventListener('scroll', onMove, true);
			window.removeEventListener('resize', onMove);
			window.removeEventListener('pointerdown', onDown);
			window.removeEventListener('keydown', onKey);
		};
	});

	const onCount = $derived(data.items.filter((item) => item.isActive).length);
	const offCount = $derived(data.items.filter((item) => !item.isActive).length);
	const totalOrders = $derived(data.items.reduce((sum, item) => sum + item.orders, 0));

	const filteredItems = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return data.items.filter((item) => {
			if (statusFilter === 'on' && !item.isActive) return false;
			if (statusFilter === 'off' && item.isActive) return false;
			if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
			if (!q) return true;
			return (
				item.name.toLowerCase().includes(q) ||
				KIND_LABELS[item.kind].toLowerCase().includes(q)
			);
		});
	});

	const doneText: Record<string, string> = { added: 'added.', saved: 'saved.', deleted: 'deleted.' };

	const turned = $derived.by(() => {
		if (!form || !('turned' in form)) return '';
		const item = data.items.find((i) => i.id === form.id);
		if (!item) return '';
		return form.turned === 'on'
			? `${item.name} is on. makers can order it now.`
			: `${item.name} is off. nobody can order it now.`;
	});
	const problem = $derived(form && 'problem' in form ? form.problem : '');

	const kindName = (item: Item) => KIND_LABELS[item.kind].split(':')[0];
	const ordersText = (count: number) =>
		count === 0 ? 'no orders yet' : count === 1 ? '1 order' : `${count} orders`;

	function registerImage(node: HTMLImageElement, itemId: number) {
		let currentId = itemId;
		const run = () => {
			if (!node.complete || node.naturalWidth === 0) return;
			const extracted = extractImagePalette(node, 'bottom');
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

	function trackSize(node: HTMLElement, id: number) {
		let currentId = id;
		const update = () => {
			const w = Math.round(node.clientWidth);
			const h = Math.round(node.clientHeight);
			const prev = cardSizes[currentId];
			if (w > 0 && h > 0 && (!prev || prev.w !== w || prev.h !== h)) {
				cardSizes[currentId] = { w, h };
			}
		};
		const ro = new ResizeObserver(update);
		ro.observe(node);
		update();
		return {
			update(nextId: number) {
				currentId = nextId;
				update();
			},
			destroy() {
				ro.disconnect();
			}
		};
	}
</script>

<svelte:head>
	<title>shop items · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="top-nav">
			<Button variant="outline" size="sm" onclick={() => void goto('/fulfillment')}>
				<span class="btn-with-icon">
					<Icon name="arrow-left" size={14} />
					<span>back to fulfillment</span>
				</span>
			</Button>
		</div>

		<div class="title-row">
			<h1>
				shop items
				<Badge>{data.items.length}</Badge>
			</h1>

			<Button
				variant="primary"
				size="md"
				wobble="interact"
				onclick={() => void goto('/fulfillment/items/new')}
			>
				<span class="btn-with-icon">
					<Icon name="plus" size={15} />
					<span>add an item</span>
				</span>
			</Button>
		</div>
		<p class="lede">
			everything in the shop. turning items on and off is how the weekly drops work.
		</p>

		<div class="summary-strip">
			<div class="mini-stat">
				<span class="mini-val">{onCount}</span>
				<span class="mini-lbl btn-with-icon">
					<Icon name="store" size={13} />
					<span>live in shop</span>
				</span>
			</div>
			<div class="mini-stat">
				<span class="mini-val">{offCount}</span>
				<span class="mini-lbl btn-with-icon">
					<Icon name="archive" size={13} />
					<span>turned off</span>
				</span>
			</div>
			<div class="mini-stat">
				<span class="mini-val">{totalOrders}</span>
				<span class="mini-lbl btn-with-icon">
					<Icon name="shopping-cart" size={13} />
					<span>total orders</span>
				</span>
			</div>
		</div>

		{#if data.done && doneText[data.done] && !form}
			<div class="notice"><Alert variant="success">{doneText[data.done]}</Alert></div>
		{/if}
		{#if turned}
			<div class="notice"><Alert variant="success">{turned}</Alert></div>
		{/if}
		{#if problem}
			<div class="notice"><Alert variant="danger">{problem}</Alert></div>
		{/if}

		<div class="controls-bar">
			<div class="filter-btn-wrap" bind:this={filterBtnWrapEl}>
				<Button
					variant={filtersOpen || activeFilterCount > 0 ? 'primary' : 'outline'}
					size="md"
					wobble="interact"
					onclick={() => (filtersOpen = !filtersOpen)}
				>
					<span class="btn-with-icon">
						<Icon name="sliders" size={15} />
						<span>filters</span>
						{#if activeFilterCount > 0}
							<span class="filter-count">{activeFilterCount}</span>
						{/if}
					</span>
				</Button>
			</div>

			<div class="search-wrap">
				<Input
					type="search"
					placeholder="filter items by name or kind..."
					bind:value={searchQuery}
					aria-label="filter shop items"
				/>
			</div>

			<div class="region-wrap">
				<Select
					bind:value={() => previewRegion, (v) => (previewRegion = v as 'all' | ShopRegion)}
					options={regionOptions}
					size="md"
				/>
			</div>
		</div>

		{#if activeFilterCount > 0}
			<div class="active-strip">
				{#if statusFilter !== 'all'}
					<button type="button" class="active-chip" onclick={() => (statusFilter = 'all')}>
						<span>status: {statusFilter === 'on' ? 'live' : 'off'}</span>
						<span aria-hidden="true">×</span>
					</button>
				{/if}
				{#if kindFilter !== 'all'}
					<button type="button" class="active-chip" onclick={() => (kindFilter = 'all')}>
						<span>type: {kindFilter}</span>
						<span aria-hidden="true">×</span>
					</button>
				{/if}
				<button
					type="button"
					class="clear-link"
					onclick={() => {
						statusFilter = 'all';
						kindFilter = 'all';
					}}
				>
					reset
				</button>
			</div>
		{/if}

		{#if filtersOpen && filterRect}
			<div
				{@attach portalToBody}
				class="filters-flyout ui-theme"
				style="top: {filterRect.top}px; left: {filterRect.left}px; width: {filterRect.width}px;"
				transition:fly={{ y: -6, duration: 150, easing: cubicOut }}
				role="dialog"
				aria-label="filter shop items"
			>
				<div class="flyout-head">
					<span class="filter-title">filter items</span>
					<div class="flyout-head-actions">
						{#if activeFilterCount > 0}
							<button
								type="button"
								class="clear-link"
								onclick={() => {
									statusFilter = 'all';
									kindFilter = 'all';
								}}
							>
								reset
							</button>
						{/if}
						<button
							type="button"
							class="flyout-close"
							onclick={() => (filtersOpen = false)}
							aria-label="close filters"
						>
							×
						</button>
					</div>
				</div>

				<div class="flyout-body">
					<div class="filter-block">
						<span class="filter-label">status</span>
						<Tabs
							bind:value={statusFilter}
							items={STATUS_ITEMS}
							size="sm"
							fullWidth
							label="filter by status"
						/>
					</div>

					<div class="filter-block">
						<span class="filter-label">type</span>
						<Tabs
							bind:value={kindFilter}
							items={KIND_ITEMS}
							size="sm"
							fullWidth
							label="filter by kind"
						/>
					</div>
				</div>
			</div>
		{/if}
	</div>

	<hr class="perf" />

	<section class="part">
		<div class="results-meta">
			<span class="sub">
				showing {filteredItems.length} of {data.items.length}
				{data.items.length === 1 ? 'item' : 'items'}
			</span>
		</div>

		{#if data.items.length === 0}
			<EmptyState
				icon="store"
				title="no items yet"
				description="add your first shop item to launch a drop."
			/>
		{:else if filteredItems.length === 0}
			<EmptyState
				icon="search"
				title="no items match that filter"
				description="try clearing your search or switching status/type tabs."
			/>
		{:else}
			<div class="items-grid">
				{#each filteredItems as item (item.id)}
					{@const palette = clientPalettes[item.id]}
					{@const dims = cardSizes[item.id]}
					{@const tearFrames =
						dims && dims.w > 0 && dims.h > 0
							? [0, 1, 2].map((frame) =>
									outline(dims.w, dims.h, 77 + item.id, frame, {
										jitter: hoveredId === item.id ? 1.65 : 0,
										radius: 10,
										tear: 9,
										tearEdges: ['top', 'right', 'bottom', 'left']
									})
								)
							: null}
					{@const tearPath = tearFrames?.[0] ?? ''}
					<div
						class="split-card-shell"
						class:is-off={!item.isActive}
						role="presentation"
						onmouseenter={() => (hoveredId = item.id)}
						onmouseleave={() => (hoveredId = null)}
						style:--card-bg={palette?.bg ?? 'var(--ui-surface, #fff8f0)'}
						style:--card-mid={palette?.mid ?? 'var(--ui-accent, #ffbfea)'}
						style:--card-ink={palette?.ink ?? 'var(--ui-ink, #2b0f54)'}
						style:--card-muted={palette?.muted ?? 'var(--ui-muted, #6b4718)'}
						style:--card-border={palette?.border ?? 'var(--ui-border, #230b47)'}
						style:--card-chip-bg={palette?.chipBg ?? 'var(--ui-surface-muted, #f1e6dc)'}
						style:--wobble-stroke="var(--card-border)"
						style:--line="3px"
					>
						{#if hoveredId === item.id}
							<Wobble
								strokeOnly
								radius={10}
								jitter={1.65}
								tear={9}
								tearEdges={['top', 'right', 'bottom', 'left']}
								seed={77 + item.id}
							/>
						{:else if tearPath && dims}
							<svg
								class="card-tear-svg"
								width={dims.w}
								height={dims.h}
								viewBox="0 0 {dims.w} {dims.h}"
								aria-hidden="true"
							>
								<path class="card-tear-stroke" d={tearPath} />
							</svg>
						{/if}

						<a
							href="/fulfillment/items/{item.id}"
							class="split-card"
							class:has-tear={Boolean(tearPath)}
							class:is-boiling={hoveredId === item.id && Boolean(tearFrames)}
							use:trackSize={item.id}
							style:--clip-0={tearFrames ? `path('${tearFrames[0]}')` : undefined}
							style:--clip-1={tearFrames ? `path('${tearFrames[1]}')` : undefined}
							style:--clip-2={tearFrames ? `path('${tearFrames[2]}')` : undefined}
							style:clip-path={tearPath && hoveredId !== item.id ? `path('${tearPath}')` : undefined}
						>
							<div class="card-media">
								{#if item.imageUrl}
									<img
										src={item.imageUrl}
										alt={item.name}
										crossorigin="anonymous"
										loading="lazy"
										decoding="async"
										use:registerImage={item.id}
									/>
								{:else}
									<div class="media-fallback" aria-hidden="true">
										<Icon name="store" size={28} />
									</div>
								{/if}

								<span class="status-pill btn-with-icon" class:is-live={item.isActive}>
									<Icon name={item.isActive ? 'check' : 'archive'} size={11} />
									<span>{item.isActive ? 'live' : 'off'}</span>
								</span>

								<div class="dither-seam">
									<DitherEdge
										side="bottom"
										bgColor="transparent"
										color="var(--card-bg)"
										midColor={palette?.mid}
										cellSize={6}
										rows={14}
										cols={56}
										layers={5}
										seed={17 + item.id}
									/>
								</div>
							</div>

							<div class="card-body">
								<div class="card-head">
									<h3><EmojiText text={item.name} /></h3>
									<div class="card-meta">
										<Badge variant="outline" size="sm">
											<span class="btn-with-icon">
												<Icon name={kindIcon(item.kind)} size={12} />
												<span>{kindName(item)}</span>
											</span>
										</Badge>
										<span class="orders-txt btn-with-icon">
											<Icon name="shopping-cart" size={12} />
											<span>{ordersText(item.orders)}</span>
										</span>
									</div>
								</div>

								{#if previewRegion === 'all'}
									<dl class="prices">
										{#each SHOP_REGIONS as region (region)}
											{@const price = item.prices[region]}
											<div class="price-chip">
												<dt>{REGION_LABELS[region]}</dt>
												<dd>{price === null ? '—' : formatRolls(price)}</dd>
											</div>
										{/each}
									</dl>
								{:else}
									{@const regionPrice = item.prices[previewRegion]}
									<div class="single-price">
										<span class="single-region">{REGION_LABELS[previewRegion]}</span>
										<strong class="single-val">
											{regionPrice === null ? 'not available' : formatRolls(regionPrice)}
										</strong>
									</div>
								{/if}
							</div>
						</a>
					</div>
				{/each}
			</div>
		{/if}
	</section>
</div>

<style>
	.ui-theme,
	.part {
		min-width: 0;
	}

	.header-part {
		display: grid;
		gap: 14px;
	}

	.top-nav {
		margin-bottom: 2px;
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

	.title-row h1 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		font-size: clamp(1.65rem, 6vw, 2.5rem);
		line-height: 1.08;
		margin: 0;
	}

	.top-nav :global(button),
	.title-row :global(button),
	.filter-btn-wrap :global(button),
	.active-chip,
	.clear-link,
	.flyout-close {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.24s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.top-nav :global(button),
		.title-row :global(button),
		.filter-btn-wrap :global(button),
		.active-chip,
		.clear-link,
		.flyout-close {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.top-nav :global(button:active:not(:disabled)),
	.title-row :global(button:active:not(:disabled)),
	.filter-btn-wrap :global(button:active:not(:disabled)),
	.active-chip:active,
	.flyout-close:active {
		transform: scale(0.96, 0.93);
	}

	.lede {
		color: var(--ui-muted);
		margin: 0;
	}

	.summary-strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr));
		gap: 10px;
	}

	.mini-stat {
		display: grid;
		gap: 2px;
		min-width: 0;
		padding: 10px 14px;
		border: 2px solid var(--ui-border);
		border-radius: var(--ui-radius, 10px);
		background: var(--ui-surface);
	}

	.mini-val {
		font-family: var(--ui-font-heading);
		font-size: 1.25rem;
		color: var(--ui-ink);
	}

	.mini-lbl {
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.notice {
		margin-top: 2px;
	}

	.controls-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: stretch;
		gap: 10px;
	}

	.filter-btn-wrap {
		display: flex;
	}

	.filter-btn-wrap :global(button) {
		min-height: 44px;
	}

	.filter-count {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: 999px;
		background: var(--ui-ink);
		color: var(--ui-surface);
		font-size: 0.72rem;
		font-weight: 700;
	}

	.search-wrap {
		flex: 1 1 260px;
		min-width: 0;
	}

	.region-wrap {
		min-width: 170px;
	}

	.active-strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.active-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 10px;
		border: 1.5px solid var(--ui-border);
		border-radius: 999px;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font: inherit;
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
	}

	.clear-link {
		border: 0;
		background: transparent;
		padding: 0;
		color: var(--ui-muted);
		font: inherit;
		font-size: 0.82rem;
		text-decoration: underline;
		cursor: pointer;
	}

	.filters-flyout {
		position: fixed;
		z-index: 9999;
		padding: 14px 16px;
		font-family: var(--ui-font, 'Pixellari', ui-sans-serif, system-ui, sans-serif);
		background: var(--ui-surface);
		color: var(--ui-ink);
		border: 2px solid var(--ui-border);
		border-radius: var(--ui-radius, 12px);
		box-shadow: 0 12px 28px rgba(43, 15, 84, 0.18);
	}

	.flyout-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding-bottom: 10px;
		margin-bottom: 10px;
		border-bottom: 1.5px solid var(--ui-border-soft);
	}

	.flyout-head-actions {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.flyout-close {
		border: 0;
		background: transparent;
		color: var(--ui-muted);
		font-size: 1.2rem;
		line-height: 1;
		padding: 2px 4px;
		cursor: pointer;
	}

	.flyout-close:hover {
		color: var(--ui-ink);
	}

	.filter-title {
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		color: var(--ui-ink);
	}

	.flyout-body {
		display: grid;
		gap: 12px;
	}

	.filter-block {
		display: grid;
		gap: 5px;
		min-width: 0;
	}

	.filter-label {
		font-size: 0.76rem;
		font-weight: 700;
		color: var(--ui-muted);
	}

	.results-meta {
		margin-bottom: 14px;
	}

	.sub {
		color: var(--ui-muted);
		font-size: 0.84rem;
	}

	.items-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
		gap: 20px;
	}

	.split-card-shell {
		position: relative;
		min-width: 0;
		border-radius: 10px;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.26s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.split-card-shell {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.split-card-shell:hover {
		transform: translateY(-2px);
	}

	.split-card-shell:active {
		transform: scale(0.985, 0.965);
	}

	.split-card-shell.is-off {
		opacity: 0.84;
	}

	.card-tear-svg {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 3;
		overflow: visible;
	}

	.card-tear-stroke {
		fill: none;
		stroke: var(--card-border, var(--ui-border));
		stroke-width: 2.5px;
		stroke-linejoin: round;
	}

	.split-card {
		position: relative;
		display: flex;
		flex-direction: column;
		height: 100%;
		text-decoration: none;
		background: var(--card-bg, var(--ui-surface));
		color: var(--card-ink, var(--ui-ink));
		border: 2.5px solid var(--card-border, var(--ui-border));
		border-radius: 10px;
		overflow: hidden;
	}

	.split-card.has-tear {
		border: 0;
		border-radius: 0;
	}

	.split-card.is-boiling {
		animation: boil-clip 0.36s steps(1, end) infinite;
	}

	@keyframes boil-clip {
		0%,
		33.32% {
			clip-path: var(--clip-0);
		}
		33.33%,
		66.65% {
			clip-path: var(--clip-1);
		}
		66.66%,
		100% {
			clip-path: var(--clip-2);
		}
	}

	.card-media {
		position: relative;
		display: block;
		aspect-ratio: 16 / 10;
		background: var(--ui-surface-muted);
		overflow: hidden;
	}

	.card-media img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.media-fallback {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--ui-muted);
	}

	.status-pill {
		position: absolute;
		top: 10px;
		right: 10px;
		z-index: 2;
		padding: 2px 9px;
		border-radius: 999px;
		border: 1.5px solid var(--ui-border);
		background: var(--ui-surface-muted);
		color: var(--ui-muted);
		font-family: var(--ui-font-heading);
		font-size: 0.74rem;
		font-weight: 700;
	}

	.status-pill.is-live {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
	}

	.dither-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		pointer-events: none;
	}

	.card-body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 12px 14px 14px;
		background: var(--card-bg, var(--ui-surface));
	}

	.card-head {
		display: grid;
		gap: 5px;
	}

	.card-head h3 {
		margin: 0;
		font-size: 1.05rem;
		color: var(--card-ink, var(--ui-ink));
	}

	.split-card:hover .card-head h3 {
		text-decoration: underline;
	}

	.card-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.orders-txt {
		font-size: 0.8rem;
		color: var(--card-muted, var(--ui-muted));
	}

	.prices {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}

	.price-chip {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		padding: 4px 8px;
		border-radius: 7px;
		background: var(--card-chip-bg, var(--ui-surface-muted));
		font-size: 0.78rem;
	}

	.price-chip dt {
		color: var(--card-muted, var(--ui-muted));
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.price-chip dd {
		margin: 0;
		font-weight: 700;
		color: var(--card-ink, var(--ui-ink));
		white-space: nowrap;
	}

	.single-price {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 10px;
		border-radius: 8px;
		background: var(--card-chip-bg, var(--ui-surface-muted));
		font-size: 0.88rem;
	}

	.single-region {
		color: var(--card-muted, var(--ui-muted));
	}

	.single-val {
		color: var(--card-ink, var(--ui-ink));
	}

	.price-chip {
		min-width: 0;
	}

	.filters-flyout {
		max-width: calc(100vw - 24px);
		max-height: calc(100dvh - 100px);
		overflow-y: auto;
	}

	.flyout-body :global(.ui-tabs) {
		max-width: 100%;
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		overscroll-behavior-x: contain;
		scroll-snap-type: x proximity;
		scrollbar-width: none;
	}

	.flyout-body :global(.ui-tabs::-webkit-scrollbar) {
		display: none;
	}

	.flyout-body :global(.ui-tabs button) {
		flex: none;
		scroll-snap-align: start;
		touch-action: manipulation;
	}

	@media (max-width: 640px) {
		.top-nav :global(button),
		.title-row :global(button) {
			min-height: 44px;
		}

		.title-row :global(button) {
			width: 100%;
			justify-content: center;
		}

		.controls-bar {
			display: grid;
			grid-template-columns: 1fr;
			gap: 10px;
		}

		.filter-btn-wrap :global(button) {
			width: 100%;
			justify-content: center;
		}

		.search-wrap,
		.region-wrap {
			flex: 1 1 100%;
			min-width: 0;
		}

		.search-wrap :global(input),
		.region-wrap :global(select) {
			font-size: max(16px, 1rem);
			min-height: 44px;
		}

		.active-strip {
			flex-wrap: nowrap;
			overflow-x: auto;
			-webkit-overflow-scrolling: touch;
			overscroll-behavior-x: contain;
			scroll-snap-type: x proximity;
			scrollbar-width: none;
			padding-bottom: 4px;
		}

		.active-strip::-webkit-scrollbar {
			display: none;
		}

		.active-chip,
		.clear-link {
			flex: none;
			scroll-snap-align: start;
		}
	}

	@media (pointer: coarse), (max-width: 640px) {
		.active-chip,
		.clear-link {
			min-height: 44px;
			display: inline-flex;
			align-items: center;
		}

		.flyout-close {
			min-width: 44px;
			min-height: 44px;
			display: inline-flex;
			align-items: center;
			justify-content: center;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.split-card-shell:hover,
		.split-card-shell:active,
		.top-nav :global(button:active:not(:disabled)),
		.title-row :global(button:active:not(:disabled)),
		.filter-btn-wrap :global(button:active:not(:disabled)),
		.active-chip:active,
		.flyout-close:active {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .split-card-shell:hover,
	:global([data-ui-motion='reduced']) .split-card-shell:active,
	:global([data-ui-motion='reduced']) .top-nav :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .title-row :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .filter-btn-wrap :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .active-chip:active,
	:global([data-ui-motion='reduced']) .flyout-close:active {
		transform: none;
	}
</style>
