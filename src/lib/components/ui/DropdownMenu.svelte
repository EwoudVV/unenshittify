<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
	import type { Snippet } from 'svelte';
	import Icon, { type PixelIconName } from './Icon.svelte';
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
		torn && menuW && menuH ? outline(menuW, menuH, 63, 0, { jitter: 0, radius: 10, tear: 13 }) : ''
	);

	function toggle() {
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
				toggle();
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

<div class="ui-menu-wrap {className}" bind:this={rootEl}>
	<button
		type="button"
		class="ui-menu-trigger ui-menu-{size}"
		class:is-open={open}
		class:has-wobble={wob.active}
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls="{menuId}-menu"
		onpointerdown={wob.onpointerdown}
		onclick={toggle}
		onkeydown={(e) => {
			if (e.key === ' ' || e.key === 'Enter') wob.onkeydown(true);
			onKeyDown(e);
		}}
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
				<Icon name="chevron-down" size={15} />
			</span>
		{/if}
	</button>

	{#if open}
		<div
			id="{menuId}-menu"
			role="menu"
			class="ui-menu-sheet ui-menu-{placement}"
			class:is-torn={torn}
			class:drawn={Boolean(tearPath)}
			bind:clientWidth={menuW}
			bind:clientHeight={menuH}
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
						href={item.href}
						role="menuitem"
						class="ui-menu-item"
						class:is-danger={item.danger}
						class:is-highlighted={i === highlighted}
						onmouseenter={() => (highlighted = i)}
						onclick={() => pick(item)}
					>
						<span class="ui-menu-left">
							{#if item.icon}
								<Icon name={item.icon} size={15} />
							{/if}
							<span>{item.label}</span>
						</span>
						{#if item.shortcut}
							<kbd class="ui-menu-kbd">{item.shortcut}</kbd>
						{/if}
					</a>
				{:else}
					<button
						type="button"
						role="menuitem"
						disabled={item.disabled}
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
								<Icon name={item.icon} size={15} />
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
	}

	.ui-menu-trigger:hover {
		--fill: var(--ui-surface-muted, #f1e6dc);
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
	}

	.ui-menu-item.is-highlighted:not(:disabled) {
		background: var(--ui-surface-muted, #f1e6dc);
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
