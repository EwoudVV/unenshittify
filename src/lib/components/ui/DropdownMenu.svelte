<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
	import { tick, type Snippet } from 'svelte';
	import LazyIcon from './LazyIcon.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHEVRON_DOWN } from './builtin-icons.ts';
	import type { PixelIconName } from './pixelarticons.ts';
	import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	export interface DropdownMenuItem {
		id: string;
		label?: string;
		icon?: PixelIconName;
		shortcut?: string;
		danger?: boolean;
		disabled?: boolean;
		separator?: boolean;
		href?: string;
	}

	interface Props {
		label?: string;
		items: DropdownMenuItem[];
		placement?: 'bottom-start' | 'bottom-end';
		size?: 'sm' | 'md';
		torn?: boolean;
		wobble?: WobbleMode;
		onSelect?: (item: DropdownMenuItem) => void;
		trigger?: Snippet;
		class?: string;
	}

	let {
		label = 'Actions',
		items,
		placement = 'bottom-start',
		size = 'md',
		torn = true,
		wobble = 'off',
		onSelect,
		trigger,
		class: className = ''
	}: Props = $props();

	let open = $state(false);
	let highlighted = $state(-1);
	let rootEl: HTMLDivElement | undefined = $state();
	let triggerEl: HTMLButtonElement | undefined = $state();
	let itemEls: (HTMLElement | undefined)[] = $state([]);
	let menuW = $state(0);
	let menuH = $state(0);
	const menuId = $props.id();
	const triggerId = `${menuId}-trigger`;
	const sheetId = `${menuId}-menu`;
	const wob = createWobbleState(() => wobble);

	const isItemDisabled = (index: number) => {
		const item = items[index];
		return !item || Boolean(item.separator || item.disabled);
	};

	const tearPath = $derived(
		torn && menuW && menuH ? outline(menuW, menuH, 63, 0, { jitter: 0, radius: 10, tear: 13 }) : ''
	);

	async function focusItem(index: number) {
		if (index < 0) return;
		highlighted = index;
		await tick();
		if (!open || highlighted !== index) return;
		itemEls[index]?.focus();
	}

	function openMenu(initialIndex = firstEnabledIndex(items.length, isItemDisabled)) {
		open = true;
		highlighted = initialIndex;
		if (initialIndex >= 0) {
			void focusItem(initialIndex);
		}
	}

	function closeMenu(restoreFocus = false) {
		open = false;
		highlighted = -1;
		if (restoreFocus) triggerEl?.focus();
	}

	function toggle() {
		if (open) {
			closeMenu(false);
		} else {
			openMenu();
		}
	}

	function pick(item: DropdownMenuItem) {
		if (item.disabled || item.separator) return;
		closeMenu(!item.href);
		onSelect?.(item);
	}

	function onTriggerKeyDown(e: KeyboardEvent) {
		if (e.key === ' ' || e.key === 'Enter') {
			wob.onkeydown(true);
		}
		if (e.key === 'Escape' && open) {
			e.preventDefault();
			e.stopPropagation();
			closeMenu(true);
			return;
		}
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (!open) {
				openMenu(firstEnabledIndex(items.length, isItemDisabled));
			} else {
				focusItem(nextEnabledIndex(items.length, highlighted, 1, isItemDisabled));
			}
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			if (!open) {
				openMenu(lastEnabledIndex(items.length, isItemDisabled));
			} else {
				focusItem(nextEnabledIndex(items.length, highlighted, -1, isItemDisabled));
			}
		}
	}

	function onMenuKeyDown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			closeMenu(true);
			return;
		}
		if (e.key === 'Tab') {
			closeMenu(false);
			return;
		}
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			focusItem(nextEnabledIndex(items.length, highlighted, 1, isItemDisabled));
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			focusItem(nextEnabledIndex(items.length, highlighted, -1, isItemDisabled));
		} else if (e.key === 'Home') {
			e.preventDefault();
			focusItem(firstEnabledIndex(items.length, isItemDisabled));
		} else if (e.key === 'End') {
			e.preventDefault();
			focusItem(lastEnabledIndex(items.length, isItemDisabled));
		} else if (e.key === ' ' && highlighted >= 0 && items[highlighted]) {
			e.preventDefault();
			const el = itemEls[highlighted];
			if (el?.tagName === 'A') {
				el.click();
			} else {
				pick(items[highlighted]);
			}
		} else if (
			e.key === 'Enter' &&
			e.target === e.currentTarget &&
			highlighted >= 0 &&
			items[highlighted]
		) {
			e.preventDefault();
			pick(items[highlighted]);
		}
	}

	$effect(() => {
		if (!open) return;
		const onDocClick = (e: MouseEvent) => {
			if (rootEl && !rootEl.contains(e.target as Node)) closeMenu(false);
		};
		const onFocusIn = (e: FocusEvent) => {
			if (rootEl && !rootEl.contains(e.target as Node)) closeMenu(false);
		};
		document.addEventListener('mousedown', onDocClick);
		document.addEventListener('focusin', onFocusIn);
		return () => {
			document.removeEventListener('mousedown', onDocClick);
			document.removeEventListener('focusin', onFocusIn);
		};
	});
</script>

<div class="ui-menu-wrap {className}" bind:this={rootEl}>
	<button
		bind:this={triggerEl}
		id={triggerId}
		type="button"
		class="ui-menu-trigger ui-menu-{size}"
		class:is-open={open}
		class:has-wobble={wob.active}
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls={sheetId}
		onpointerdown={wob.onpointerdown}
		onclick={toggle}
		onkeydown={onTriggerKeyDown}
		onkeyup={wob.onkeyup}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 0.95 : 0.7} />
		{/if}
		{#if trigger}
			{@render trigger()}
		{:else}
			<span>{label}</span>
			<span class="ui-menu-chev" aria-hidden="true">
				<SvgIcon def={ICON_CHEVRON_DOWN} size={15} />
			</span>
		{/if}
	</button>

	{#if open}
		<div
			id={sheetId}
			role="menu"
			aria-labelledby={triggerId}
			tabindex="-1"
			class="ui-menu-sheet ui-menu-{placement}"
			class:is-torn={torn}
			class:drawn={Boolean(tearPath)}
			bind:clientWidth={menuW}
			bind:clientHeight={menuH}
			onkeydown={onMenuKeyDown}
		>
			{#if tearPath}
				<svg
					class="ui-menu-outline"
					width={menuW}
					height={menuH}
					viewBox="0 0 {menuW} {menuH}"
					aria-hidden="true"
				>
					<path d={tearPath} />
				</svg>
			{/if}

			{#each items as item, i (item.id)}
				{#if item.separator}
					<div class="ui-menu-sep" role="separator"></div>
				{:else if item.href && !item.disabled}
					<a
						bind:this={itemEls[i]}
						href={item.href}
						role="menuitem"
						tabindex={i === highlighted ? 0 : -1}
						class="ui-menu-item"
						class:is-danger={item.danger}
						class:is-highlighted={i === highlighted}
						onmouseenter={() => (highlighted = i)}
						onclick={() => pick(item)}
					>
						<span class="ui-menu-left">
							{#if item.icon}
								<LazyIcon name={item.icon} size={15} />
							{/if}
							<span>{item.label}</span>
						</span>
						{#if item.shortcut}
							<kbd class="ui-menu-kbd">{item.shortcut}</kbd>
						{/if}
					</a>
				{:else}
					<button
						bind:this={itemEls[i]}
						type="button"
						role="menuitem"
						tabindex={i === highlighted ? 0 : -1}
						disabled={item.disabled}
						aria-disabled={item.disabled ? 'true' : undefined}
						class="ui-menu-item"
						class:is-danger={item.danger}
						class:is-highlighted={i === highlighted}
						onmouseenter={() => {
							if (!item.disabled) highlighted = i;
						}}
						onclick={() => pick(item)}
					>
						<span class="ui-menu-left">
							{#if item.icon}
								<LazyIcon name={item.icon} size={15} />
							{/if}
							<span>{item.label}</span>
						</span>
						{#if item.shortcut}
							<kbd class="ui-menu-kbd">{item.shortcut}</kbd>
						{/if}
					</button>
				{/if}
			{/each}
		</div>
	{/if}
</div>

<style>
	.ui-menu-wrap {
		position: relative;
		display: inline-block;
		font-family: var(--ui-font, inherit);
	}

	.ui-menu-trigger {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font: inherit;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.16s ease-out;
		transition: transform 0.32s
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
			);
	}

	.ui-menu-trigger:active {
		transform: var(--ui-press-scale, scale(0.96, 0.93));
		transition-duration: 0.08s;
		transition-timing-function: ease-out;
	}

	.ui-menu-trigger:hover {
		--fill: var(--ui-surface-muted, #f1e6dc);
	}

	.ui-menu-trigger:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 3px;
	}

	.ui-menu-trigger.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-menu-sm {
		height: 34px;
		padding: 0 11px;
		font-size: 0.85rem;
	}
	.ui-menu-md {
		height: 40px;
		padding: 0 14px;
		font-size: 0.92rem;
	}

	.ui-menu-chev {
		display: inline-flex;
		transition: transform 0.14s ease;
	}
	.ui-menu-trigger.is-open .ui-menu-chev {
		transform: rotate(180deg);
	}

	.ui-menu-sheet {
		position: absolute;
		top: calc(100% + 6px);
		min-width: 210px;
		max-width: calc(100dvw - 16px);
		max-height: 70dvh;
		overflow-y: auto;
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
		z-index: 45;
		isolation: isolate;
		padding: 6px;
		display: grid;
		gap: 2px;
		background: var(--ui-surface, #ffffff);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius, 10px);
		filter: drop-shadow(0 10px 20px rgba(0, 0, 0, 0.18));
	}

	.ui-menu-sheet.is-torn {
		padding-bottom: 18px;
	}

	.ui-menu-bottom-start {
		left: 0;
	}
	.ui-menu-bottom-end {
		right: 0;
	}

	.ui-menu-sheet.drawn {
		background: none;
		border-color: transparent;
	}

	.ui-menu-outline {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-menu-outline path {
		fill: var(--ui-surface, #ffffff);
		stroke: var(--ui-border, #2b0f54);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-menu-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		width: 100%;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		font: inherit;
		font-size: 0.9rem;
		text-align: left;
		padding: 8px 10px;
		border-radius: var(--ui-radius-sm, 7px);
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	@media (max-width: 640px), (pointer: coarse) {
		.ui-menu-sm,
		.ui-menu-md {
			font-size: max(16px, 0.92rem);
		}
		.ui-menu-item {
			font-size: max(16px, 0.9rem);
		}
	}

	@media (pointer: coarse) {
		.ui-menu-sm,
		.ui-menu-md {
			min-height: 44px;
		}
		.ui-menu-item {
			min-height: 44px;
			padding: 10px 12px;
		}
	}

	.ui-menu-item.is-highlighted:not(:disabled) {
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.ui-menu-item:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: -2px;
	}

	.ui-menu-item.is-danger {
		color: var(--ui-danger, #c62828);
	}

	.ui-menu-item:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.ui-menu-left {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.ui-menu-kbd {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.72rem;
		padding: 1px 5px;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		color: var(--ui-muted, #6b4718);
		background: var(--ui-bg, #fff5ed);
	}

	.ui-menu-sep {
		height: 0;
		margin: 4px 6px;
		border-top: 1.5px dashed var(--ui-border-soft, #d5c6bd);
	}
</style>
