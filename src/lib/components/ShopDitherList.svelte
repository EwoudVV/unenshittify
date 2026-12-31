<script lang="ts">
	import type { ShopRegion } from '@prisma/client';
	import { extractImagePalette, type ExtractedPalette } from '#lib/imagePalette.ts';
	import { paperTexture } from '#lib/paper.ts';
	import type { loadShop } from '#lib/server/shop.ts';
	import { formatRolls, orderTotal } from '#lib/shop.ts';
	import { outline } from '#lib/wobble.ts';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import Icon from '#ui/Icon.svelte';

	type ShopData = NonNullable<Awaited<ReturnType<typeof loadShop>>>;
	export type ShopListItem = ShopData['items'][number] & {
		paletteBottom?: ExtractedPalette | null;
	};

	interface Props {
		items: ShopListItem[];
		region: ShopRegion;
	}

	let { items, region }: Props = $props();

	let clientPalettes = $state<Record<number, ExtractedPalette>>({});
	let cardSizes = $state<Record<number, { w: number; h: number }>>({});
	let hoveredId = $state<number | null>(null);
	const tearPathCache = new Map<string, string>();
	const hoverTearCache = new Map<string, [string, string, string]>();

	function restingTearPath(itemId: number, dims: { w: number; h: number } | undefined): string {
		if (!dims || dims.w <= 0 || dims.h <= 0) return '';
		const key = `${itemId}:${dims.w}x${dims.h}`;
		const cached = tearPathCache.get(key);
		if (cached !== undefined) return cached;
		const path = outline(dims.w, dims.h, 77 + itemId, 0, {
			jitter: 0,
			radius: 10,
			tear: 9,
			tearEdges: ['top', 'right', 'bottom', 'left']
		});
		if (tearPathCache.size > 500) tearPathCache.clear();
		tearPathCache.set(key, path);
		return path;
	}

	function hoverTearFrames(
		itemId: number,
		dims: { w: number; h: number } | undefined
	): [string, string, string] | null {
		if (!dims || dims.w <= 0 || dims.h <= 0) return null;
		const key = `${itemId}:${dims.w}x${dims.h}`;
		const cached = hoverTearCache.get(key);
		if (cached) return cached;
		const frames: [string, string, string] = [0, 1, 2].map((frame) =>
			outline(dims.w, dims.h, 77 + itemId, frame, {
				jitter: 1.65,
				radius: 10,
				tear: 9,
				tearEdges: ['top', 'right', 'bottom', 'left']
			})
		) as [string, string, string];
		if (hoverTearCache.size > 500) hoverTearCache.clear();
		hoverTearCache.set(key, frames);
		return frames;
	}

	function registerImage(node: HTMLImageElement, item: ShopListItem) {
		let current = item;

		const run = () => {
			if (current.paletteBottom) return;
			if (!node.complete || node.naturalWidth === 0) return;
			const extracted = extractImagePalette(node, 'bottom');
			if (extracted) {
				clientPalettes[current.id] = extracted;
			}
		};

		node.addEventListener('load', run);
		if (node.complete && node.naturalWidth > 0) run();

		return {
			update(next: ShopListItem) {
				current = next;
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

	function itemPriceText(item: ShopListItem): { text: string; available: boolean } {
		const price = item.prices[region];
		if (price === null) return { text: 'not in your region', available: false };
		if (item.kind === 'parts') return { text: `${formatRolls(price)} / $1`, available: true };

		const variants = item.options.filter((o) => o.kind === 'variant');
		const cheapest = variants.reduce<(typeof variants)[number] | null>(
			(low, o) => (low && Number(low.extraRolls) <= Number(o.extraRolls) ? low : o),
			null
		);
		const costsMore = item.options.some(
			(o) =>
				Number(o.extraRolls) >
				(o.kind === 'variant' ? Number(cheapest?.extraRolls ?? 0) : 0)
		);
		const lowest = formatRolls(orderTotal(price, cheapest ? [cheapest] : [], 1));
		return {
			text: `${costsMore ? 'from ' : ''}${lowest}${item.kind === 'grant' ? ' each' : ''}`,
			available: true
		};
	}
</script>

<div class="shop-collection">
	{#each items as item (item.id)}
		{@const priceInfo = itemPriceText(item)}
		{@const variantCount = item.options.filter((o) => o.kind === 'variant').length}
		{@const addonCount = item.options.filter((o) => o.kind === 'addon').length}
		{@const palette = item.paletteBottom ?? clientPalettes[item.id]}
		{@const dims = cardSizes[item.id]}
		{@const tearPath = restingTearPath(item.id, dims)}
		{@const tearFrames = hoveredId === item.id ? hoverTearFrames(item.id, dims) : null}
		<div
			class="split-card-shell"
			role="presentation"
			onpointerenter={(e) => {
				if (e.pointerType === 'mouse') hoveredId = item.id;
			}}
			onpointerleave={(e) => {
				if (e.pointerType === 'mouse' && hoveredId === item.id) hoveredId = null;
			}}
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
				href="/shop/{item.id}"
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
							use:registerImage={item}
						/>
					{:else}
						<div class="media-fallback" aria-hidden="true">
							<Icon name="store" size={28} />
						</div>
					{/if}
					<div class="dither-seam">
						<DitherEdge
							side="bottom"
							bgColor="transparent"
							color="var(--card-bg)"
							midColor={palette?.mid}
							cellSize={6}
							rows={16}
							cols={56}
							layers={5}
							seed={17 + item.id}
						/>
					</div>
				</div>

				<div class="card-body">
					<div class="card-head">
						<h2><EmojiText text={item.name} /></h2>
						<span class="price-pill" class:is-off={!priceInfo.available}>
							{priceInfo.text}
						</span>
					</div>

					{#if variantCount > 0 || addonCount > 0}
						<div class="meta-row">
							{#if variantCount > 0}
								<span class="option-note">{variantCount} {variantCount === 1 ? 'variant' : 'variants'}</span>
							{/if}
							{#if addonCount > 0}
								<span class="option-note">{addonCount} {addonCount === 1 ? 'add-on' : 'add-ons'}</span>
							{/if}
						</div>
					{/if}

					{#if item.description}
						<p class="desc"><EmojiText text={item.description} /></p>
					{/if}
				</div>

				<canvas
					class="card-paper-overlay"
					use:paperTexture={{
						seed: 707 + item.id,
						tileWidth: 420,
						tileHeight: 525,
						centered: true
					}}
					aria-hidden="true"
				></canvas>
			</a>
		</div>
	{/each}
</div>

<style>
	.shop-collection {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		grid-auto-rows: 1fr;
		gap: 14px;
		min-width: 0;
	}

	.split-card-shell {
		position: relative;
		isolation: isolate;
		height: 100%;
		min-width: 0;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 280ms ease-out;
		transition: transform 340ms
			linear(0, 0.35 12%, 0.78 24%, 1.04 40%, 1.06 48%, 0.99 66%, 1.01 80%, 1);
	}

	@media (hover: hover) and (pointer: fine) {
		.split-card-shell:hover {
			transform: translateY(-2px);
		}
	}

	.split-card-shell:active {
		transform: scale(0.96, 0.94);
		transition: transform 90ms ease-out;
	}

	.split-card {
		position: relative;
		display: flex;
		flex-direction: column;
		height: 100%;
		min-width: 0;
		text-decoration: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		border: var(--ui-border-width, 2px) solid var(--card-border, var(--ui-border, #230b47));
		border-radius: var(--ui-radius, 10px);
		overflow: hidden;
		background: var(--card-bg);
		color: var(--card-ink);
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

	.split-card:focus-visible {
		outline: 2px solid var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.card-media {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 10;
		min-height: 140px;
		overflow: hidden;
		background: var(--ui-surface-muted, #f1e6dc);
		flex: none;
	}

	.card-media img {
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
		padding-bottom: 42px;
		color: var(--ui-muted, #6b4718);
	}

	.dither-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -2px;
		z-index: 2;
		pointer-events: none;
		line-height: 0;
	}

	.card-body {
		position: relative;
		z-index: 1;
		margin-top: -2px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 18px 22px 24px;
		flex: 1 1 auto;
		min-width: 0;
		background: var(--card-bg);
	}

	.card-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 6px 8px;
	}

	.card-head h2 {
		flex: 1 1 0;
		font-size: 1.18rem;
		line-height: 1.15;
		color: var(--card-ink);
		overflow-wrap: anywhere;
		min-width: 0;
	}

	.price-pill {
		flex: 0 0 auto;
		max-width: 100%;
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		line-height: 1.3;
		padding: 2px 7px;
		background: var(--card-chip-bg, var(--ui-accent, #ffbfea));
		color: var(--card-ink);
		border-radius: 4px;
		white-space: nowrap;
	}

	.price-pill.is-off {
		background: var(--ui-surface-muted, #f1e6dc);
		color: var(--card-muted);
	}

	.meta-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.option-note {
		font-size: 0.82rem;
		color: var(--card-muted);
	}

	.desc {
		font-size: 0.9rem;
		line-height: 1.4;
		color: var(--card-muted);
		overflow-wrap: anywhere;
		display: -webkit-box;
		line-clamp: 3;
		-webkit-line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.card-paper-overlay {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		z-index: 3;
		pointer-events: none;
		mix-blend-mode: multiply;
		opacity: 0.55;
	}

	.card-tear-svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: 4;
		pointer-events: none;
		overflow: visible;
	}

	.card-tear-stroke {
		fill: none;
		stroke: var(--card-border, var(--ui-border, #230b47));
		stroke-width: 3;
		stroke-linejoin: round;
	}

	@media (max-width: 780px) {
		.shop-collection {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 540px) {
		.shop-collection {
			grid-template-columns: 1fr;
			gap: 16px;
			padding-inline: 2px;
			overflow-x: clip;
		}

		.card-body {
			padding: 14px 16px 20px;
		}

		.card-head h2 {
			font-size: clamp(1.08rem, 4.6vw, 1.18rem);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.split-card-shell {
			transition: none;
		}

		.split-card-shell:hover,
		.split-card-shell:active {
			transform: none;
		}

		.split-card.is-boiling {
			animation: none;
		}
	}

	:global([data-ui-motion='reduced']) .split-card-shell {
		transition: none;
	}

	:global([data-ui-motion='reduced']) .split-card-shell:hover,
	:global([data-ui-motion='reduced']) .split-card-shell:active {
		transform: none;
	}

	:global([data-ui-motion='reduced']) .split-card.is-boiling {
		animation: none;
	}
</style>
