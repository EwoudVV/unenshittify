<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
	import { tick } from 'svelte';
	import type { DropdownMenuItem } from './DropdownMenu.svelte';
	import LazyIcon from './LazyIcon.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHEVRON_DOWN } from './builtin-icons.ts';
	import type { PixelIconName } from './pixelarticons.ts';
	import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		label?: string;
		icon?: PixelIconName;
		items: DropdownMenuItem[];
		variant?: 'primary' | 'secondary' | 'accent' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		placement?: 'bottom-start' | 'bottom-end';
		torn?: boolean;
		disabled?: boolean;
		loading?: boolean;
		wobble?: WobbleMode;
		onPrimaryClick?: () => void;
		onSelect?: (item: DropdownMenuItem) => void;
		class?: string;
	}

	let {
		label = 'Submit pitch',
		icon,
		items,
		variant = 'primary',
		size = 'md',
		placement = 'bottom-end',
		torn = true,
		disabled = false,
		loading = false,
		wobble = 'off',
		onPrimaryClick,
		onSelect,
		class: className = ''
	}: Props = $props();

	let open = $state(false);
	let highlighted = $state(-1);
	let rootEl: HTMLDivElement | undefined = $state();
	let toggleEl: HTMLButtonElement | undefined = $state();
	let itemEls: (HTMLElement | undefined)[] = $state([]);
	let menuW = $state(0);
	let menuH = $state(0);
	const menuId = $props.id();
	const toggleId = `${menuId}-toggle`;
	const sheetId = `${menuId}-menu`;
	const wob = createWobbleState(() => wobble);

	const isItemDisabled = (index: number) => {
		const item = items[index];
		return !item || Boolean(item.separator || item.disabled);
	};

	const tearPath = $derived(
		torn && menuW && menuH ? outline(menuW, menuH, 71, 0, { jitter: 0, radius: 10, tear: 13 }) : ''
	);

	async function focusItem(index: number) {
		if (index < 0) return;
		highlighted = index;
		await tick();
		if (!open || highlighted !== index) return;
		itemEls[index]?.focus();
	}

	function openMenu(initialIndex = firstEnabledIndex(items.length, isItemDisabled)) {
		if (disabled || loading) return;
		open = true;
		highlighted = initialIndex;
		if (initialIndex >= 0) {
			void focusItem(initialIndex);
		}
	}

	function closeMenu(restoreFocus = false) {
		open = false;
		highlighted = -1;
		if (restoreFocus) toggleEl?.focus();
	}

	function toggleMenu() {
		if (disabled || loading) return;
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

	function onToggleKeyDown(e: KeyboardEvent) {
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

<div class="ui-sb-wrap {className}" bind:this={rootEl}>
	<div
		class="ui-sb-group ui-sb-{variant} ui-sb-{size}"
		class:is-disabled={disabled || loading}
		class:has-wobble={wob.active}
		role="group"
		aria-label={label}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 0.95 : 0.7} />
		{/if}

		<button
			type="button"
			class="ui-sb-main"
			disabled={disabled || loading}
			aria-busy={loading || undefined}
			onpointerdown={wob.onpointerdown}
			onclick={() => {
				if (!disabled && !loading) onPrimaryClick?.();
			}}
		>
			{#if loading}
				<span class="ui-sb-spinner" aria-hidden="true"></span>
			{:else if icon}
				<LazyIcon name={icon} size={size === 'sm' ? 14 : size === 'lg' ? 18 : 16} />
			{/if}
			<span>{label}</span>
		</button>

		<span class="ui-sb-divider" aria-hidden="true"></span>

		<button
			bind:this={toggleEl}
			id={toggleId}
			type="button"
			class="ui-sb-toggle"
			class:is-open={open}
			disabled={disabled || loading}
			aria-haspopup="menu"
			aria-expanded={open}
			aria-controls={sheetId}
			aria-label={label ? `More ${label} options` : 'More options'}
			onpointerdown={wob.onpointerdown}
			onclick={toggleMenu}
			onkeydown={onToggleKeyDown}
			onkeyup={wob.onkeyup}
		>
			<span class="ui-sb-chev" aria-hidden="true">
				<SvgIcon def={ICON_CHEVRON_DOWN} size={size === 'sm' ? 14 : 16} />
			</span>
		</button>
	</div>

	{#if open}
		<div
			id={sheetId}
			role="menu"
			aria-labelledby={toggleId}
			tabindex="-1"
			class="ui-sb-sheet ui-sb-{placement}"
			class:is-torn={torn}
			class:drawn={Boolean(tearPath)}
			bind:clientWidth={menuW}
			bind:clientHeight={menuH}
			onkeydown={onMenuKeyDown}
		>
			{#if tearPath}
				<svg
					class="ui-sb-outline"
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
					<div class="ui-sb-sep" role="separator"></div>
				{:else if item.href && !item.disabled}
					<a
						bind:this={itemEls[i]}
						href={item.href}
						role="menuitem"
						tabindex={i === highlighted ? 0 : -1}
						class="ui-sb-item"
						class:is-danger={item.danger}
						class:is-highlighted={i === highlighted}
						onmouseenter={() => (highlighted = i)}
						onclick={() => pick(item)}
					>
						<span class="ui-sb-left">
							{#if item.icon}
								<LazyIcon name={item.icon} size={15} />
							{/if}
							<span>{item.label}</span>
						</span>
						{#if item.shortcut}
							<kbd class="ui-sb-kbd">{item.shortcut}</kbd>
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
						class="ui-sb-item"
						class:is-danger={item.danger}
						class:is-highlighted={i === highlighted}
						onmouseenter={() => {
							if (!item.disabled) highlighted = i;
						}}
						onclick={() => pick(item)}
					>
						<span class="ui-sb-left">
							{#if item.icon}
								<LazyIcon name={item.icon} size={15} />
							{/if}
							<span>{item.label}</span>
						</span>
						{#if item.shortcut}
							<kbd class="ui-sb-kbd">{item.shortcut}</kbd>
						{/if}
					</button>
				{/if}
			{/each}
		</div>
	{/if}
</div>

<style>
	.ui-sb-wrap {
		position: relative;
		display: inline-block;
		max-width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-sb-group {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-ink, #2b0f54);
		--sb-fg: var(--ui-ink-inverse, #fff5ed);
		--sb-div: color-mix(in srgb, currentColor 28%, transparent);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: inline-flex;
		align-items: stretch;
		background: var(--fill);
		color: var(--sb-fg);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		overflow: hidden;
		max-width: 100%;
		box-sizing: border-box;
	}

	.ui-sb-secondary {
		--fill: var(--ui-surface, #ffffff);
		--sb-fg: var(--ui-ink, #2b0f54);
		--sb-div: var(--ui-border-soft, #d5c6bd);
	}

	.ui-sb-accent {
		--fill: var(--ui-accent, #ffbfea);
		--sb-fg: var(--ui-accent-ink, #2b0f54);
		--wobble-stroke: var(--ui-accent-border, var(--ui-border, #2b0f54));
		--sb-div: color-mix(
			in srgb,
			var(--ui-accent-border, var(--ui-border, #2b0f54)) 45%,
			transparent
		);
	}

	.ui-sb-danger {
		--fill: var(--ui-danger, #c62828);
		--sb-fg: #fff5ed;
		--wobble-stroke: var(--ui-danger-border, var(--ui-border, #2b0f54));
		--sb-div: rgba(255, 245, 237, 0.34);
	}

	.ui-sb-group.has-wobble {
		background: transparent;
		border-color: transparent;
		overflow: visible;
	}

	.ui-sb-group.is-disabled {
		opacity: 0.52;
	}

	.ui-sb-main,
	.ui-sb-toggle {
		position: relative;
		z-index: 1;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		font-weight: 600;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		cursor: pointer;
		transition: background-color 0.14s ease;
	}

	.ui-sb-main:hover:not(:disabled),
	.ui-sb-toggle:hover:not(:disabled) {
		background: color-mix(in srgb, currentColor 12%, transparent);
	}

	/* the ring sits inside the fill, so draw it in the label color: --ui-ring matches
	   the primary fill in light mode and is too faint on cream in dark mode */
	.ui-sb-main:focus-visible,
	.ui-sb-toggle:focus-visible {
		outline: 2px dashed var(--sb-fg, var(--ui-ring, #2b0f54));
		outline-offset: -4px;
	}

	.ui-sb-main:disabled,
	.ui-sb-toggle:disabled {
		cursor: not-allowed;
	}

	.ui-sb-sm .ui-sb-main {
		height: 34px;
		padding: 0 12px;
		font-size: 0.85rem;
	}
	.ui-sb-sm .ui-sb-toggle {
		height: 34px;
		width: 32px;
	}

	.ui-sb-md .ui-sb-main {
		height: 40px;
		padding: 0 15px;
		font-size: 0.92rem;
	}
	.ui-sb-md .ui-sb-toggle {
		height: 40px;
		width: 36px;
	}

	.ui-sb-lg .ui-sb-main {
		height: 46px;
		padding: 0 18px;
		font-size: 1rem;
	}
	.ui-sb-lg .ui-sb-toggle {
		height: 46px;
		width: 42px;
	}

	.ui-sb-divider {
		position: relative;
		z-index: 1;
		width: var(--ui-border-width, 2px);
		background: var(--sb-div);
		flex: none;
	}

	.ui-sb-chev {
		display: inline-flex;
		transition: transform 0.15s ease;
	}
	.ui-sb-toggle.is-open .ui-sb-chev {
		transform: rotate(180deg);
	}

	.ui-sb-spinner {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		border: 2px solid color-mix(in srgb, currentColor 35%, transparent);
		border-top-color: currentColor;
		animation: ui-sb-spin 0.7s linear infinite;
	}

	@keyframes ui-sb-spin {
		to {
			transform: rotate(360deg);
		}
	}

	.ui-sb-sheet {
		position: absolute;
		top: calc(100% + 6px);
		min-width: 215px;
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

	.ui-sb-sheet.is-torn {
		padding-bottom: 18px;
	}

	.ui-sb-bottom-start {
		left: 0;
	}
	.ui-sb-bottom-end {
		right: 0;
	}

	.ui-sb-sheet.drawn {
		background: none;
		border-color: transparent;
	}

	.ui-sb-outline {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-sb-outline path {
		fill: var(--ui-surface, #ffffff);
		stroke: var(--ui-border, #2b0f54);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-sb-item {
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
	}

	.ui-sb-item.is-highlighted:not(:disabled) {
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.ui-sb-item:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: -2px;
	}

	.ui-sb-item.is-danger {
		color: var(--ui-danger, #c62828);
	}

	.ui-sb-item:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.ui-sb-left {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.ui-sb-kbd {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.72rem;
		padding: 1px 5px;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		color: var(--ui-muted, #6b4718);
		background: var(--ui-bg, #fff5ed);
	}

	.ui-sb-sep {
		height: 0;
		margin: 4px 6px;
		border-top: 1.5px dashed var(--ui-border-soft, #d5c6bd);
	}
</style>
