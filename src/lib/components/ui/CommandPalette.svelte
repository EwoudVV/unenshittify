<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { fade, fly } from 'svelte/transition';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import LazyIcon from './LazyIcon.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CLOSE, ICON_SEARCH } from './builtin-icons.ts';
	import { motionMs } from './motion.svelte.ts';
	import type { PixelIconName } from './pixelarticons.ts';
	import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { focusTrap } from './focusTrap.ts';

	export interface CommandItem {
		id: string;
		label: string;
		group?: string;
		icon?: PixelIconName;
		shortcut?: string;
		keywords?: string;
	}

	interface Props {
		open?: boolean;
		query?: string;
		items: CommandItem[];
		placeholder?: string;
		emptyText?: string;
		enableShortcut?: boolean;
		onSelect?: (item: CommandItem) => void;
		class?: string;
	}

	let {
		open = $bindable(false),
		query = $bindable(''),
		items,
		placeholder = 'Type a command or search...',
		emptyText = 'Nothing matches that command.',
		enableShortcut = false,
		onSelect,
		class: className = ''
	}: Props = $props();

	const cmdId = $props.id();
	const listboxId = `${cmdId}-listbox`;

	let highlighted = $state(0);
	let inputEl: HTMLInputElement | undefined = $state();
	let optionEls: (HTMLButtonElement | undefined)[] = $state([]);

	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return items;
		return items.filter(
			(it) =>
				it.label.toLowerCase().includes(q) ||
				(it.group && it.group.toLowerCase().includes(q)) ||
				(it.keywords && it.keywords.toLowerCase().includes(q))
		);
	});

	const grouped = $derived.by(() => {
		const map = new Map<string, CommandItem[]>();
		for (const item of filtered) {
			const g = item.group ?? 'Commands';
			const list = map.get(g) ?? [];
			list.push(item);
			map.set(g, list);
		}
		return Array.from(map.entries());
	});

	const activeOptionId = $derived(
		filtered.length > 0 && highlighted >= 0 && highlighted < filtered.length
			? `${cmdId}-opt-${highlighted}`
			: undefined
	);

	$effect(() => {
		if (open) {
			highlighted = 0;
			queueMicrotask(() => inputEl?.focus());
		}
	});

	function moveHighlight(next: number) {
		if (next < 0 || next >= filtered.length) return;
		highlighted = next;
		optionEls[next]?.scrollIntoView({ block: 'nearest' });
	}

	function select(item: CommandItem) {
		open = false;
		onSelect?.(item);
	}

	function onKeyDown(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && enableShortcut) {
			e.preventDefault();
			open = !open;
			return;
		}
		if (!open) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			open = false;
			return;
		}
		if (e.key === 'ArrowDown') {
			if (filtered.length === 0) return;
			e.preventDefault();
			moveHighlight(nextEnabledIndex(filtered.length, highlighted, 1));
			return;
		}
		if (e.key === 'ArrowUp') {
			if (filtered.length === 0) return;
			e.preventDefault();
			moveHighlight(nextEnabledIndex(filtered.length, highlighted, -1));
			return;
		}
		if (e.key === 'Home') {
			if (filtered.length === 0) return;
			e.preventDefault();
			moveHighlight(firstEnabledIndex(filtered.length));
			return;
		}
		if (e.key === 'End') {
			if (filtered.length === 0) return;
			e.preventDefault();
			moveHighlight(lastEnabledIndex(filtered.length));
			return;
		}
		if (e.key === 'Enter' && filtered[highlighted]) {
			e.preventDefault();
			select(filtered[highlighted]);
		}
	}
</script>

<svelte:window onkeydown={onKeyDown} />

{#if open}
	<div class="ui-cmd-backdrop ui-theme" transition:fade={{ duration: motionMs(150), easing: cubicOut }}>
		<button
			type="button"
			class="ui-cmd-backbtn"
			aria-label="Close command palette"
			tabindex="-1"
			onclick={() => (open = false)}
		></button>

		<div
			class="ui-cmd {className}"
			role="dialog"
			aria-modal="true"
			aria-label="Command palette"
			tabindex="-1"
			in:fly={{ y: -10, duration: motionMs(180), easing: cubicOut }}
			out:fade={{ duration: motionMs(110) }}
			use:focusTrap
		>
			<div class="ui-cmd-search">
				<SvgIcon def={ICON_SEARCH} size={18} />
				<input
					bind:this={inputEl}
					type="text"
					role="combobox"
					aria-expanded={open}
					aria-controls={listboxId}
					aria-autocomplete="list"
					aria-activedescendant={activeOptionId}
					bind:value={query}
					{placeholder}
					aria-label="Search commands"
					oninput={() => (highlighted = 0)}
				/>
				{#if query}
					<button
						type="button"
						class="ui-cmd-clear"
						onclick={() => {
							query = '';
							highlighted = 0;
							inputEl?.focus();
						}}
						aria-label="Clear search"
					>
						<SvgIcon def={ICON_CLOSE} size={14} />
					</button>
				{/if}
			</div>

			<div id={listboxId} class="ui-cmd-list" role="listbox" aria-label="Commands">
				{#if filtered.length === 0}
					<div class="ui-cmd-empty">{emptyText}</div>
				{:else}
					{#each grouped as [groupName, groupItems], gi (groupName)}
						<div class="ui-cmd-group-wrap" role="group" aria-labelledby="{cmdId}-grp-{gi}">
							<div id="{cmdId}-grp-{gi}" class="ui-cmd-group" role="presentation">
								{groupName}
							</div>
							{#each groupItems as item (item.id)}
								{@const idx = filtered.indexOf(item)}
								<button
									bind:this={optionEls[idx]}
									id="{cmdId}-opt-{idx}"
									type="button"
									role="option"
									tabindex="-1"
									aria-selected={idx === highlighted}
									class="ui-cmd-item"
									class:is-highlighted={idx === highlighted}
									onmouseenter={() => (highlighted = idx)}
									onclick={() => select(item)}
								>
									<span class="ui-cmd-left">
										{#if item.icon}
											<LazyIcon name={item.icon} size={16} />
										{/if}
										<span><EmojiText text={item.label} /></span>
									</span>
									{#if item.shortcut}
										<kbd class="ui-cmd-kbd">{item.shortcut}</kbd>
									{/if}
								</button>
							{/each}
						</div>
					{/each}
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.ui-cmd-backdrop {
		position: fixed;
		inset: 0;
		z-index: 85;
		display: grid;
		align-items: start;
		justify-items: center;
		padding: min(14vh, 96px) 16px 24px;
		background: rgba(15, 7, 29, 0.56);
		font-family: var(--ui-font, inherit);
	}

	.ui-cmd-backbtn {
		position: fixed;
		inset: 0;
		border: 0;
		padding: 0;
		background: transparent;
		cursor: pointer;
	}

	.ui-cmd {
		position: relative;
		z-index: 1;
		width: min(520px, 100%);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius, 10px);
		overflow: hidden;
		filter: drop-shadow(0 18px 34px rgba(0, 0, 0, 0.28));
	}

	.ui-cmd-search {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px 14px;
		border-bottom: 1.5px dashed var(--ui-border-soft, #d5c6bd);
	}

	.ui-cmd-search input {
		flex: 1;
		min-width: 0;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		font-size: 0.98rem;
		outline: none;
	}

	.ui-cmd-search input:focus-visible {
		outline: none;
	}

	.ui-cmd-search input::placeholder {
		color: var(--ui-muted, #6b4718);
	}

	.ui-cmd-clear {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border: 0;
		border-radius: 6px;
		background: var(--ui-surface-muted, #f1e6dc);
		color: var(--ui-ink, #2b0f54);
		cursor: pointer;
	}

	.ui-cmd-clear:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-cmd-list {
		max-height: 300px;
		overflow-y: auto;
		padding: 8px;
		display: grid;
		gap: 2px;
	}

	.ui-cmd-group-wrap {
		display: contents;
	}

	.ui-cmd-group {
		padding: 6px 8px 3px;
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--ui-muted, #6b4718);
	}

	.ui-cmd-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		width: 100%;
		border: 0;
		border-radius: var(--ui-radius-sm, 7px);
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		font-size: 0.92rem;
		padding: 8px 10px;
		text-align: left;
		cursor: pointer;
	}

	.ui-cmd-item.is-highlighted {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-weight: 600;
	}

	.ui-cmd-left {
		display: inline-flex;
		align-items: center;
		gap: 9px;
	}

	.ui-cmd-kbd {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.72rem;
		padding: 2px 6px;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-muted, #6b4718);
	}

	.ui-cmd-empty {
		padding: 20px 12px;
		text-align: center;
		font-size: 0.9rem;
		color: var(--ui-muted, #6b4718);
	}
</style>
