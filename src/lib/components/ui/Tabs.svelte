<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import type { Snippet } from 'svelte';
	import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { projectSlidingPill, rubberBand, trackPointerDrag } from './drag.ts';
	import Icon from './Icon.svelte';
	import type { PixelIconName } from './pixelarticons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	export interface TabItem {
		value: string;
		label: string;
		icon?: PixelIconName;
		content?: string;
		disabled?: boolean;
	}

	interface Props {
		value?: string;
		previewValue?: string;
		items: TabItem[];
		label?: string;
		orientation?: 'horizontal' | 'vertical';
		size?: 'sm' | 'md' | 'lg';
		fullWidth?: boolean;
		wobble?: WobbleMode;
		allowEmpty?: boolean;
		class?: string;
		children?: Snippet<[string]>;
	}

	let {
		value = $bindable(''),
		previewValue = $bindable(''),
		items,
		label = '',
		orientation = 'horizontal',
		size = 'md',
		fullWidth = false,
		wobble = 'off',
		allowEmpty = false,
		class: className = '',
		children
	}: Props = $props();

	const baseId = $props.id();
	const wob = createWobbleState(() => wobble);
	let listEl: HTMLDivElement | undefined = $state();
	let btnEls: (HTMLButtonElement | undefined)[] = $state([]);
	let dragging = $state(false);
	let pendingValue = $state<string | null>(null);
	let pillX = $state(0);
	let pillY = $state(0);
	let pillW = $state(0);
	let pillH = $state(0);
	let pillOverX = $state(0);
	let pillOverY = $state(0);
	let pillScaleX = $state(1);
	let pillScaleY = $state(1);
	let isScrollable = $state(false);
	let hasPill = $state(false);
	let suppressClick = false;

	const isTabDisabled = (idx: number) => Boolean(items[idx]?.disabled);
	const activeItem = $derived(
		items.find((t) => t.value === value) ??
			(allowEmpty ? undefined : (items.find((t) => !t.disabled) ?? items[0]))
	);
	const activeValue = $derived(
		items.some((t) => t.value === value) ? value : allowEmpty ? '' : (activeItem?.value ?? '')
	);
	const activeIndex = $derived(items.findIndex((t) => t.value === activeValue));
	const focusableIndex = $derived.by(() => {
		if (activeIndex >= 0 && !isTabDisabled(activeIndex)) return activeIndex;
		return firstEnabledIndex(items.length, isTabDisabled);
	});
	// while dragging, the text stays styled for the real selection: the pill previews under the
	// pointer, but two entries showing selected text at once looks like a bug
	const visualActiveValue = $derived(activeValue);
	const hasPanel = $derived(Boolean(children || activeItem?.content));
	const panelId = `${baseId}-panel`;
	const activeTabId = $derived(activeIndex >= 0 ? `${baseId}-tab-${activeIndex}` : undefined);

	function updateScrollable() {
		if (!listEl || orientation !== 'horizontal') {
			isScrollable = false;
			return;
		}
		isScrollable = listEl.scrollWidth > listEl.clientWidth + 1;
	}

	function syncPill() {
		if (dragging) return;
		updateScrollable();
		const idx = items.findIndex((t) => t.value === activeValue);
		const el = idx >= 0 ? btnEls[idx] : undefined;
		if (!el) {
			hasPill = false;
			return;
		}
		pillX = el.offsetLeft;
		pillY = el.offsetTop;
		pillW = el.offsetWidth;
		pillH = el.offsetHeight;
		pillOverX = 0;
		pillOverY = 0;
		pillScaleX = 1;
		pillScaleY = 1;
		hasPill = pillW > 0 && pillH > 0;
	}

	function revealActiveTab() {
		if (!listEl || !isScrollable || orientation !== 'horizontal') return;
		const idx = items.findIndex((t) => t.value === activeValue);
		const el = idx >= 0 ? btnEls[idx] : undefined;
		if (!el) return;
		const reduced =
			typeof window !== 'undefined' &&
			(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
				document.documentElement.dataset.uiMotion === 'reduced');
		el.scrollIntoView({
			behavior: reduced ? 'auto' : 'smooth',
			block: 'nearest',
			inline: 'nearest'
		});
	}

	$effect(() => {
		void value;
		void items;
		void size;
		void fullWidth;
		void orientation;
		if (!dragging) {
			syncPill();
			revealActiveTab();
		}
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
		// When the horizontal tablist overflows on touch devices, let native inertial
		// scroll handle swipes while keeping tap selection intact.
		if (isScrollable && orientation === 'horizontal' && e.pointerType === 'touch') {
			return;
		}
		suppressClick = true;

		const startX = e.clientX;
		const startY = e.clientY;
		const btnEl = btnEls[index];
		const rect = listEl?.getBoundingClientRect();
		const downLocalX =
			listEl && rect ? startX - (rect.left + listEl.clientLeft) + listEl.scrollLeft : 0;
		const downLocalY =
			listEl && rect ? startY - (rect.top + listEl.clientTop) + listEl.scrollTop : 0;
		// how far from the pill's center the pointer grabbed it, along the tablist's axis
		const grabCenterOffset =
			orientation === 'vertical'
				? btnEl
					? downLocalY - (btnEl.offsetTop + btnEl.offsetHeight / 2)
					: 0
				: btnEl
					? downLocalX - (btnEl.offsetLeft + btnEl.offsetWidth / 2)
					: downLocalX;

		let minEdgeCenter = 0;
		let maxEdgeCenter = 0;
		if (btnEls.length > 0) {
			const valid = btnEls.filter((b): b is HTMLButtonElement => Boolean(b));
			if (valid.length > 0) {
				if (orientation === 'vertical') {
					const centers = valid.map((b) => b.offsetTop + b.offsetHeight / 2);
					minEdgeCenter = Math.min(...centers);
					maxEdgeCenter = Math.max(...centers);
				} else {
					const centers = valid.map((b) => b.offsetLeft + b.offsetWidth / 2);
					minEdgeCenter = Math.min(...centers);
					maxEdgeCenter = Math.max(...centers);
				}
			}
		}

		pendingValue = item.value;
		let activeDrag = false;
		let cancelled = false;

		trackPointerDrag(
			(mv) => {
				if (!activeDrag && !cancelled) {
					const dx = Math.abs(mv.clientX - startX);
					const dy = Math.abs(mv.clientY - startY);
					// only a gesture along the tablist's own axis is a drag: a cross-axis move is a
					// page scroll (touch-action: none keeps the browser from scrolling on the list,
					// so this guard is what leaves the gesture alone instead of selecting a tab)
					const along = orientation === 'vertical' ? dy : dx;
					const across = orientation === 'vertical' ? dx : dy;
					if (along < 3) return;
					if (along <= across) {
						cancelled = true;
						return;
					}
					activeDrag = true;
					dragging = true;
				}
				if (activeDrag && listEl) {
					const proj = projectSlidingPill(
						listEl,
						btnEls,
						mv.clientX,
						mv.clientY,
						grabCenterOffset,
						orientation
					);
					if (!proj) return;
					pillX = proj.x;
					pillY = proj.y;
					pillW = proj.w;
					pillH = proj.h;
					const curRect = listEl.getBoundingClientRect();
					if (orientation === 'vertical') {
						const rawY =
							mv.clientY - (curRect.top + listEl.clientTop) + listEl.scrollTop - grabCenterOffset;
						const over =
							rawY < minEdgeCenter
								? rawY - minEdgeCenter
								: rawY > maxEdgeCenter
									? rawY - maxEdgeCenter
									: 0;
						pillOverX = 0;
						pillOverY = rubberBand(over, 10, 0.04);
						pillScaleX = 0.95;
						pillScaleY = 1.04;
					} else {
						const rawX =
							mv.clientX -
							(curRect.left + listEl.clientLeft) +
							listEl.scrollLeft -
							grabCenterOffset;
						const over =
							rawX < minEdgeCenter
								? rawX - minEdgeCenter
								: rawX > maxEdgeCenter
									? rawX - maxEdgeCenter
									: 0;
						pillOverX = rubberBand(over, 10, 0.04);
						pillOverY = 0;
						pillScaleX = 1.04;
						pillScaleY = 0.94;
					}
					hasPill = true;
					const hit = items[proj.nearestIdx];
					if (hit && !hit.disabled) previewValue = hit.value;
					// dragging only previews the pill: the section changes once, on release
				}
			},
			(endEvt) => {
				const proj =
					activeDrag && listEl
						? projectSlidingPill(
								listEl,
								btnEls,
								endEvt.clientX,
								endEvt.clientY,
								grabCenterOffset,
								orientation
							)
						: null;
				const hit = proj ? items[proj.nearestIdx] : undefined;
				const commitVal = hit && !hit.disabled ? hit.value : pendingValue;
				pendingValue = null;
				previewValue = '';
				if (activeDrag) {
					dragging = false;
				}
				pillOverX = 0;
				pillOverY = 0;
				pillScaleX = 1;
				pillScaleY = 1;
				// a scroll gesture (or cancel) never changes the selection; a plain tap still does
				const commit =
					!cancelled &&
					endEvt.type !== 'pointercancel' &&
					commitVal !== null &&
					value !== commitVal;
				if (commit) {
					value = commitVal;
				}
				syncPill();
				setTimeout(() => (suppressClick = false), 0);
			}
		);
	}

	function onKeyDown(index: number, e: KeyboardEvent) {
		const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
		const prevKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
		let targetIdx = -1;

		if (e.key === nextKey) {
			targetIdx = nextEnabledIndex(items.length, index, 1, isTabDisabled);
		} else if (e.key === prevKey) {
			targetIdx = nextEnabledIndex(items.length, index, -1, isTabDisabled);
		} else if (e.key === 'Home') {
			targetIdx = firstEnabledIndex(items.length, isTabDisabled);
		} else if (e.key === 'End') {
			targetIdx = lastEnabledIndex(items.length, isTabDisabled);
		} else if (e.key === ' ' || e.key === 'Enter') {
			wob.onkeydown(true);
			return;
		} else {
			return;
		}

		e.preventDefault();
		if (targetIdx >= 0) {
			wob.onkeydown(false);
			value = items[targetIdx].value;
			btnEls[targetIdx]?.focus();
		}
	}
</script>

<div class="ui-tabs {className}">
	<div
		bind:this={listEl}
		class="ui-tab-list ui-tabs-{size}"
		class:is-full={fullWidth}
		class:is-vertical={orientation === 'vertical'}
		class:is-scrollable={isScrollable}
		class:is-dragging={dragging}
		role="tablist"
		aria-orientation={orientation}
		aria-label={label || undefined}
	>
		{#if hasPill}
			<span
				class="ui-tab-indicator"
				class:has-wobble={wob.active}
				style:--pill-x="{pillX}px"
				style:--pill-y="{pillY}px"
				style:--pill-ox="{pillOverX}px"
				style:--pill-oy="{pillOverY}px"
				style:--pill-sx={pillScaleX}
				style:--pill-sy={pillScaleY}
				style:--pill-w="{pillW}px"
				style:--pill-h="{pillH}px"
				aria-hidden="true"
			>
				{#if wob.active}
					<Wobble radius={7} jitter={wobble === 'interact' ? 1.55 : 1.35} />
				{/if}
			</span>
		{/if}

		{#each items as item, i (item.value)}
			{@const selected = activeValue === item.value}
			{@const visualSelected = visualActiveValue === item.value}
			{@const tabId = `${baseId}-tab-${i}`}
			<button
				bind:this={btnEls[i]}
				id={tabId}
				type="button"
				role="tab"
				aria-selected={selected}
				aria-controls={hasPanel && (children || item.content) ? panelId : undefined}
				aria-disabled={item.disabled ? 'true' : undefined}
				tabindex={i === focusableIndex ? 0 : -1}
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
				<span class="ui-tab-label">
					{#if item.icon}
						<Icon name={item.icon} size={14} />
					{/if}
					<span>{item.label}</span>
				</span>
			</button>
		{/each}
	</div>

	{#if hasPanel}
		<div
			id={panelId}
			class="ui-tab-panel"
			role="tabpanel"
			aria-labelledby={activeTabId}
			tabindex={0}
		>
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

	.ui-tab-list.is-scrollable {
		max-width: 100%;
		flex-wrap: nowrap;
		overflow-x: auto;
		scrollbar-width: none;
		overscroll-behavior-x: contain;
		-webkit-overflow-scrolling: touch;
		touch-action: pan-x pan-y;
	}

	.ui-tab-list.is-scrollable::-webkit-scrollbar {
		display: none;
	}

	.ui-tab-list.is-scrollable .ui-tab-btn {
		flex: none;
		white-space: nowrap;
		touch-action: manipulation;
	}

	.ui-tab-list.is-full.is-scrollable .ui-tab-btn {
		flex: 1 0 auto;
	}

	.ui-tab-list.is-full {
		display: flex;
		width: 100%;
	}

	.ui-tab-list.is-vertical {
		flex-direction: column;
		align-items: stretch;
	}

	.ui-tab-list.is-full .ui-tab-btn {
		flex: 1;
	}

	.ui-tab-list.is-vertical .ui-tab-btn {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: flex-start;
		width: 100%;
		height: auto;
		min-height: 36px;
		padding-block: 7px;
		text-align: left;
		line-height: 1.25;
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
		transform: translate3d(
				calc(var(--pill-x, 0px) + var(--pill-ox, 0px)),
				calc(var(--pill-y, 0px) + var(--pill-oy, 0px)),
				0
			)
			scale(var(--pill-sx, 1), var(--pill-sy, 1));
		transform-origin: center center;
		background: var(--fill);
		border-radius: var(--ui-radius-sm, 7px);
		box-shadow: inset 0 0 0 1.5px var(--wobble-stroke);
		pointer-events: none;
		transition:
			transform 0.2s ease-out,
			width 0.2s ease-out,
			height 0.2s ease-out;
		transition:
			transform 0.34s
				linear(
					0,
					0.143 8.3%,
					0.415 16.7%,
					0.672 25%,
					0.858 33.3%,
					0.969 41.7%,
					1.022 50%,
					1.038 58.3%,
					1.035 66.7%,
					1.025 75%,
					1.015 83.3%,
					1.007 91.7%,
					1
				),
			width 0.24s cubic-bezier(0.22, 1, 0.36, 1),
			height 0.24s cubic-bezier(0.22, 1, 0.36, 1);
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
		-webkit-tap-highlight-color: transparent;
		transition: color 0.14s ease;
	}

	@media (max-width: 640px) {
		.ui-tab-list:not(.is-vertical) {
			max-width: 100%;
			flex-wrap: nowrap;
			overflow-x: auto;
			scrollbar-width: none;
			overscroll-behavior-x: contain;
			-webkit-overflow-scrolling: touch;
		}
		.ui-tab-list:not(.is-vertical)::-webkit-scrollbar {
			display: none;
		}
		.ui-tab-list:not(.is-vertical) .ui-tab-btn {
			flex: none;
			white-space: nowrap;
		}
		.ui-tab-list.is-full:not(.is-vertical) .ui-tab-btn {
			flex: 1 0 auto;
		}
	}

	@media (pointer: coarse) {
		.ui-tabs-sm .ui-tab-btn,
		.ui-tabs-md .ui-tab-btn,
		.ui-tabs-lg .ui-tab-btn,
		.ui-tab-list.is-vertical .ui-tab-btn {
			min-height: 44px;
			padding-inline: 14px;
		}
	}

	.ui-tab-label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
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

	.ui-tab-panel:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-tab-copy {
		margin: 0;
		font-size: 0.92rem;
		color: var(--ui-ink, #2b0f54);
		line-height: 1.5;
	}
</style>
