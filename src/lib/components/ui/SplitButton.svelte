<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
	import type { DropdownMenuItem } from './DropdownMenu.svelte';
	import Icon, { type PixelIconName } from './Icon.svelte';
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
	let menuW = $state(0);
	let menuH = $state(0);
	const menuId = $props.id();
	const wob = createWobbleState(() => wobble);

	const selectableIndices = $derived(
		items.reduce<number[]>((acc, item, i) => {
			if (!item.separator && !item.disabled) acc.push(i);
			return acc;
		}, [])
	);

	const tearPath = $derived(
		torn && menuW && menuH ? outline(menuW, menuH, 71, 0, { jitter: 0, radius: 10, tear: 13 }) : ''
	);

	function toggleMenu() {
		if (disabled || loading) return;
		open = !open;
		if (open) {
			highlighted = selectableIndices[0] ?? -1;
		}
	}

	function pick(item: DropdownMenuItem) {
		if (item.disabled || item.separator) return;
		open = false;
		onSelect?.(item);
	}

	function onKeyDown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			open = false;
			return;
		}
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!open) {
				toggleMenu();
				return;
			}
			if (selectableIndices.length === 0) return;
			const curPos = selectableIndices.indexOf(highlighted);
			const dir = e.key === 'ArrowDown' ? 1 : -1;
			const nextPos =
				curPos === -1
					? 0
					: (curPos + dir + selectableIndices.length) % selectableIndices.length;
			highlighted = selectableIndices[nextPos];
			return;
		}
		if (e.key === 'Enter' && open && highlighted >= 0 && items[highlighted]) {
			e.preventDefault();
			pick(items[highlighted]);
		}
	}

	$effect(() => {
		if (!open) return;
		const onDocClick = (e: MouseEvent) => {
			if (rootEl && !rootEl.contains(e.target as Node)) open = false;
		};
		document.addEventListener('mousedown', onDocClick);
		return () => document.removeEventListener('mousedown', onDocClick);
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
			onpointerdown={wob.onpointerdown}
			onclick={() => {
				if (!disabled && !loading) onPrimaryClick?.();
			}}
		>
			{#if loading}
				<span class="ui-sb-spinner" aria-hidden="true"></span>
			{:else if icon}
				<Icon name={icon} size={size === 'sm' ? 14 : size === 'lg' ? 18 : 16} />
			{/if}
			<span>{label}</span>
		</button>

		<span class="ui-sb-divider" aria-hidden="true"></span>

		<button
			type="button"
			class="ui-sb-toggle"
			class:is-open={open}
			disabled={disabled || loading}
			aria-haspopup="menu"
			aria-expanded={open}
			aria-controls="{menuId}-menu"
			aria-label="More options"
			onpointerdown={wob.onpointerdown}
			onclick={toggleMenu}
			onkeydown={(e) => {
				if (e.key === ' ' || e.key === 'Enter') wob.onkeydown(true);
				onKeyDown(e);
			}}
			onkeyup={wob.onkeyup}
		>
			<span class="ui-sb-chev" aria-hidden="true">
				<Icon name="chevron-down" size={size === 'sm' ? 14 : 16} />
			</span>
		</button>
	</div>

	{#if open}
		<div
			id="{menuId}-menu"
			role="menu"
			class="ui-sb-sheet ui-sb-{placement}"
			class:is-torn={torn}
			class:drawn={Boolean(tearPath)}
			bind:clientWidth={menuW}
			bind:clientHeight={menuH}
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
						href={item.href}
						role="menuitem"
						class="ui-sb-item"
						class:is-danger={item.danger}
						class:is-highlighted={i === highlighted}
						onmouseenter={() => (highlighted = i)}
						onclick={() => pick(item)}
					>
						<span class="ui-sb-left">
							{#if item.icon}
								<Icon name={item.icon} size={15} />
							{/if}
							<span>{item.label}</span>
						</span>
						{#if item.shortcut}
							<kbd class="ui-sb-kbd">{item.shortcut}</kbd>
						{/if}
					</a>
				{:else}
					<button
						type="button"
						role="menuitem"
						disabled={item.disabled}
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
								<Icon name={item.icon} size={15} />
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
		--fill: var(--ui-border, #2b0f54);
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
		--sb-div: color-mix(in srgb, var(--ui-border, #2b0f54) 30%, transparent);
	}

	.ui-sb-danger {
		--fill: var(--ui-danger, #c62828);
		--sb-fg: #fff5ed;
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
