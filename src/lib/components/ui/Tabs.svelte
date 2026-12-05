<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import type { Snippet } from 'svelte';
	import { projectSlidingPill, trackPointerDrag } from './drag.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	export interface TabItem {
		value: string;
		label: string;
		content?: string;
		disabled?: boolean;
	}

	interface Props {
		value?: string;
		items: TabItem[];
		size?: 'sm' | 'md' | 'lg';
		fullWidth?: boolean;
		wobble?: WobbleMode;
		class?: string;
		children?: Snippet<[string]>;
	}

	let {
		value = $bindable(''),
		items,
		size = 'md',
		fullWidth = false,
		wobble = 'off',
		class: className = '',
		children
	}: Props = $props();

	const wob = createWobbleState(() => wobble);
	let listEl: HTMLDivElement | undefined = $state();
	let btnEls: (HTMLButtonElement | undefined)[] = $state([]);
	let dragging = $state(false);
	let pendingValue = $state<string | null>(null);
	let pillX = $state(0);
	let pillY = $state(0);
	let pillW = $state(0);
	let pillH = $state(0);
	let hasPill = $state(false);
	let suppressClick = false;

	const activeItem = $derived(items.find((t) => t.value === value) ?? items[0]);
	const visualActiveValue = $derived(
		dragging && pendingValue !== null ? pendingValue : value || activeItem?.value
	);

	function syncPill() {
		if (dragging) return;
		const idx = items.findIndex((t) => t.value === (value || activeItem?.value));
		const el = idx >= 0 ? btnEls[idx] : undefined;
		if (!el) {
			hasPill = false;
			return;
		}
		pillX = el.offsetLeft;
		pillY = el.offsetTop;
		pillW = el.offsetWidth;
		pillH = el.offsetHeight;
		hasPill = pillW > 0 && pillH > 0;
	}

	$effect(() => {
		void value;
		void items;
		void size;
		void fullWidth;
		if (!dragging) syncPill();
	});

	$effect(() => {
		if (!listEl || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => {
			if (!dragging) syncPill();
		});
		ro.observe(listEl);
		return () => ro.disconnect();
	});

	function selectTab(item: TabItem) {
		if (item.disabled) return;
		value = item.value;
	}

	function onTabPointerDown(index: number, item: TabItem, e: PointerEvent) {
		if (item.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
		wob.onpointerdown();
		suppressClick = true;

		const startX = e.clientX;
		const startY = e.clientY;
		const btnEl = btnEls[index];
		const rect = listEl?.getBoundingClientRect();
		const downLocalX = listEl && rect ? startX - (rect.left + listEl.clientLeft) : 0;
		const startCenter = btnEl ? btnEl.offsetLeft + btnEl.offsetWidth / 2 : downLocalX;
		const grabCenterOffsetX = downLocalX - startCenter;

		pendingValue = item.value;
		let activeDrag = false;

		trackPointerDrag(
			(mv) => {
				if (
					!activeDrag &&
					(Math.abs(mv.clientX - startX) >= 3 || Math.abs(mv.clientY - startY) >= 3)
				) {
					activeDrag = true;
					dragging = true;
				}
				if (activeDrag && listEl) {
					const proj = projectSlidingPill(
						listEl,
						btnEls,
						mv.clientX,
						mv.clientY,
						grabCenterOffsetX
					);
					if (!proj) return;
					pillX = proj.x;
					pillY = proj.y;
					pillW = proj.w;
					pillH = proj.h;
					hasPill = true;
					const hit = items[proj.nearestIdx];
					if (hit && !hit.disabled) {
						pendingValue = hit.value;
					}
				}
			},
			(endEvt) => {
				const commitVal = pendingValue;
				pendingValue = null;
				if (activeDrag) {
					dragging = false;
				}
				if (endEvt.type !== 'pointercancel' && commitVal !== null && value !== commitVal) {
					value = commitVal;
				}
				syncPill();
				setTimeout(() => (suppressClick = false), 0);
			}
		);
	}

	function onKeyDown(index: number, e: KeyboardEvent) {
		if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
			e.preventDefault();
			wob.onkeydown(false);
			const dir = e.key === 'ArrowRight' ? 1 : -1;
			for (let step = 1; step <= items.length; step++) {
				const next = (index + dir * step + items.length) % items.length;
				if (!items[next].disabled) {
					value = items[next].value;
					btnEls[next]?.focus();
					break;
				}
			}
		} else if (e.key === ' ' || e.key === 'Enter') {
			wob.onkeydown(true);
		}
	}
</script>

<div class="ui-tabs {className}">
	<div
		bind:this={listEl}
		class="ui-tab-list ui-tabs-{size}"
		class:is-full={fullWidth}
		class:is-dragging={dragging}
		role="tablist"
	>
		{#if hasPill}
			<span
				class="ui-tab-indicator"
				class:has-wobble={wob.active}
				style:--pill-x="{pillX}px"
				style:--pill-y="{pillY}px"
				style:--pill-w="{pillW}px"
				style:--pill-h="{pillH}px"
				aria-hidden="true"
			>
				{#if wob.active}
					<Wobble radius={7} jitter={wobble === 'interact' ? 0.95 : 0.7} />
				{/if}
			</span>
		{/if}

		{#each items as item, i (item.value)}
			{@const selected = (value || activeItem?.value) === item.value}
			{@const visualSelected = visualActiveValue === item.value}
			<button
				bind:this={btnEls[i]}
				type="button"
				role="tab"
				aria-selected={selected}
				tabindex={selected ? 0 : -1}
				disabled={item.disabled}
				class="ui-tab-btn"
				class:is-selected={visualSelected}
				onpointerdown={(e) => onTabPointerDown(i, item, e)}
				onclick={() => {
					if (suppressClick) {
						suppressClick = false;
						return;
					}
					selectTab(item);
				}}
				onkeydown={(e) => onKeyDown(i, e)}
				onkeyup={wob.onkeyup}
			>
				<span class="ui-tab-label">{item.label}</span>
			</button>
		{/each}
	</div>

	{#if children || activeItem?.content}
		<div class="ui-tab-panel" role="tabpanel">
			{#if children}
				{@render children(activeItem?.value ?? '')}
			{:else if activeItem?.content}
				<p class="ui-tab-copy">{activeItem.content}</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	.ui-tabs {
		display: grid;
		gap: 12px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-tab-list {
		position: relative;
		isolation: isolate;
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 4px;
		width: fit-content;
		background: var(--ui-surface-muted, #f1e6dc);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		touch-action: none;
		user-select: none;
	}

	.ui-tab-list.is-full {
		display: flex;
		width: 100%;
	}

	.ui-tab-list.is-full .ui-tab-btn {
		flex: 1;
	}

	.ui-tab-indicator {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 0;
		isolation: isolate;
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-selected-border, var(--ui-border, #2b0f54));
		--line: 1.5px;
		--wobble-inset: -0.75px;
		width: var(--pill-w, 0px);
		height: var(--pill-h, 0px);
		transform: translate3d(var(--pill-x, 0px), var(--pill-y, 0px), 0);
		background: var(--fill);
		border-radius: var(--ui-radius-sm, 7px);
		box-shadow: inset 0 0 0 1.5px var(--wobble-stroke);
		pointer-events: none;
		transition:
			transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
			width 0.2s cubic-bezier(0.22, 1, 0.36, 1),
			height 0.2s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.ui-tab-indicator.has-wobble {
		background: transparent;
		box-shadow: none;
	}

	.ui-tab-list.is-dragging .ui-tab-indicator {
		transition: none;
	}

	.ui-tab-btn {
		position: relative;
		z-index: 1;
		border: 0;
		background: transparent;
		color: var(--ui-muted, #6b4718);
		font-family: inherit;
		font-weight: 600;
		border-radius: var(--ui-radius-sm, 7px);
		cursor: pointer;
		touch-action: none;
		transition: color 0.14s ease;
	}

	.ui-tabs-sm .ui-tab-btn {
		height: 30px;
		padding: 0 10px;
		font-size: 0.82rem;
	}
	.ui-tabs-md .ui-tab-btn {
		height: 36px;
		padding: 0 14px;
		font-size: 0.9rem;
	}
	.ui-tabs-lg .ui-tab-btn {
		height: 42px;
		padding: 0 18px;
		font-size: 0.98rem;
	}

	.ui-tab-btn.is-selected {
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-tab-btn:hover:not(:disabled):not(.is-selected) {
		color: var(--ui-ink, #2b0f54);
	}

	.ui-tab-btn:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-tab-btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.ui-tab-panel {
		padding: 14px 16px;
		background: var(--ui-surface, #ffffff);
		border: var(--ui-border-width, 2px) solid var(--ui-border-soft, #d5c6bd);
		border-radius: var(--ui-radius, 10px);
	}

	.ui-tab-copy {
		margin: 0;
		font-size: 0.92rem;
		color: var(--ui-ink, #2b0f54);
		line-height: 1.5;
	}
</style>
