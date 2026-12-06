<script lang="ts">
	import { getCodeLangLogoSvg, getFileLogoSvg } from '#lib/codeHighlight.ts';
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import LazyIcon from './LazyIcon.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHEVRON_RIGHT, ICON_FILE, ICON_FOLDER } from './builtin-icons.ts';
	import type { PixelIconName } from './pixelarticons.ts';
	import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';

	export interface TreeNode {
		id: string;
		label: string;
		icon?: PixelIconName;
		lang?: string;
		badge?: string;
		disabled?: boolean;
		children?: TreeNode[];
	}

	interface Props {
		nodes: TreeNode[];
		selected?: string;
		expanded?: string[];
		compact?: boolean;
		guides?: boolean;
		paper?: boolean;
		fileIcons?: 'language' | 'pixel';
		label?: string;
		onSelect?: (node: TreeNode) => void;
		class?: string;
	}

	let {
		nodes,
		selected = $bindable(''),
		expanded = $bindable<string[]>([]),
		compact = false,
		guides = true,
		paper = false,
		fileIcons = 'language',
		label = '',
		onSelect,
		class: className = ''
	}: Props = $props();

	let treeEl: HTMLDivElement | undefined = $state();
	let focusedId = $state('');
	let paperUrl = $state('');

	$effect(() => {
		if (!paper) return;
		paperUrl = getResponsiveCrumpledPaperUrl(612);
	});

	function isExpanded(id: string) {
		return expanded.includes(id);
	}

	function toggleExpand(id: string) {
		if (isExpanded(id)) {
			expanded = expanded.filter((item) => item !== id);
		} else {
			expanded = [...expanded, id];
		}
	}

	function selectNode(node: TreeNode) {
		if (node.disabled) return;
		selected = node.id;
		onSelect?.(node);
		if (node.children && node.children.length > 0 && !isExpanded(node.id)) {
			toggleExpand(node.id);
		}
	}

	interface VisibleTreeEntry {
		node: TreeNode;
		parentId: string | null;
		hasKids: boolean;
		open: boolean;
	}

	const visibleItems = $derived.by(() => {
		const out: VisibleTreeEntry[] = [];
		function walk(list: TreeNode[], parentId: string | null) {
			for (const node of list) {
				const hasKids = Boolean(node.children && node.children.length > 0);
				const open = hasKids && isExpanded(node.id);
				out.push({ node, parentId, hasKids, open });
				if (open && node.children) {
					walk(node.children, node.id);
				}
			}
		}
		walk(nodes, null);
		return out;
	});

	const isEntryDisabled = (idx: number) => Boolean(visibleItems[idx]?.node.disabled);

	const activeFocusedId = $derived.by(() => {
		if (focusedId && visibleItems.some((entry) => entry.node.id === focusedId)) {
			return focusedId;
		}
		if (selected && visibleItems.some((entry) => entry.node.id === selected)) {
			return selected;
		}
		const firstIdx = firstEnabledIndex(visibleItems.length, isEntryDisabled);
		return (firstIdx >= 0 ? visibleItems[firstIdx]?.node.id : visibleItems[0]?.node.id) ?? '';
	});

	function focusNode(id: string) {
		focusedId = id;
		const items = treeEl?.querySelectorAll<HTMLLIElement>('[role="treeitem"]');
		if (!items) return;
		for (const el of items) {
			if (el.dataset.treeId === id) {
				el.focus();
				break;
			}
		}
	}

	function handleRowKey(e: KeyboardEvent, node: TreeNode) {
		const idx = visibleItems.findIndex((entry) => entry.node.id === node.id);
		const entry = idx >= 0 ? visibleItems[idx] : undefined;
		const hasKids = Boolean(node.children && node.children.length > 0);
		const open = hasKids && isExpanded(node.id);

		if (e.key === 'ArrowDown') {
			e.preventDefault();
			e.stopPropagation();
			const next = nextEnabledIndex(visibleItems.length, idx, 1, isEntryDisabled, false);
			if (next >= 0) focusNode(visibleItems[next].node.id);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			e.stopPropagation();
			const prev = nextEnabledIndex(visibleItems.length, idx, -1, isEntryDisabled, false);
			if (prev >= 0) focusNode(visibleItems[prev].node.id);
		} else if (e.key === 'Home') {
			e.preventDefault();
			e.stopPropagation();
			const first = firstEnabledIndex(visibleItems.length, isEntryDisabled);
			if (first >= 0) focusNode(visibleItems[first].node.id);
		} else if (e.key === 'End') {
			e.preventDefault();
			e.stopPropagation();
			const last = lastEnabledIndex(visibleItems.length, isEntryDisabled);
			if (last >= 0) focusNode(visibleItems[last].node.id);
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			e.stopPropagation();
			if (node.disabled) return;
			if (hasKids && !open) {
				toggleExpand(node.id);
			} else if (hasKids && open && node.children?.length) {
				const firstChild = node.children.find((c) => !c.disabled);
				if (firstChild) focusNode(firstChild.id);
			}
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			e.stopPropagation();
			if (!node.disabled && hasKids && open) {
				toggleExpand(node.id);
			} else if (entry?.parentId) {
				focusNode(entry.parentId);
			}
		} else if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			e.stopPropagation();
			selectNode(node);
		}
	}
</script>

{#snippet renderBranch(items: TreeNode[], depth: number)}
	<ul
		class="ui-tree-list"
		class:is-nested={depth > 0}
		class:has-guides={guides && depth > 0}
		role={depth === 0 ? 'none' : 'group'}
	>
		{#each items as node, idx (node.id)}
			{@const hasKids = Boolean(node.children && node.children.length > 0)}
			{@const open = hasKids && isExpanded(node.id)}
			{@const active = selected === node.id}
			{@const isFocused = activeFocusedId === node.id}
			{@const langSvg =
				!hasKids && fileIcons === 'language'
					? node.lang
						? getCodeLangLogoSvg(node.lang)
						: !node.icon
							? getFileLogoSvg(node.label)
							: null
					: null}
			<li
				class="ui-tree-item"
				role="treeitem"
				data-tree-id={node.id}
				tabindex={isFocused ? 0 : -1}
				aria-expanded={hasKids ? open : undefined}
				aria-selected={active}
				aria-disabled={node.disabled ? 'true' : undefined}
				aria-level={depth + 1}
				aria-setsize={items.length}
				aria-posinset={idx + 1}
				onclick={(e) => {
					e.stopPropagation();
					const target = e.target as HTMLElement | null;
					if (target?.closest('.ui-tree-toggle')) {
						if (!node.disabled) {
							focusedId = node.id;
							toggleExpand(node.id);
						}
						return;
					}
					if (!node.disabled) {
						focusedId = node.id;
					}
					selectNode(node);
				}}
				onkeydown={(e) => handleRowKey(e, node)}
			>
				<div class="ui-tree-row" class:is-active={active} class:is-disabled={node.disabled}>
					{#if hasKids}
						<span class="ui-tree-toggle" aria-hidden="true">
							<span class="ui-tree-chev" class:is-open={open}>
								<SvgIcon def={ICON_CHEVRON_RIGHT} size={14} />
							</span>
						</span>
					{:else}
						<span class="ui-tree-spacer" aria-hidden="true"></span>
					{/if}

					<span class="ui-tree-btn">
						{#if langSvg}
							<span class="ui-tree-lang-ico" aria-hidden="true">{@html langSvg}</span>
						{:else if node.icon}
							<LazyIcon name={node.icon} size={compact ? 14 : 15} />
						{:else}
							<SvgIcon def={hasKids ? ICON_FOLDER : ICON_FILE} size={compact ? 14 : 15} />
						{/if}
						<span class="ui-tree-label">{node.label}</span>
						{#if node.badge}
							<span class="ui-tree-badge">{node.badge}</span>
						{/if}
					</span>
				</div>

				{#if hasKids && open && node.children}
					{@render renderBranch(node.children, depth + 1)}
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<div
	bind:this={treeEl}
	class="ui-tree-shell {compact ? 'is-compact' : ''} {className}"
	role="tree"
	aria-label={label || 'Tree view'}
>
	{#if paper && paperUrl}
		<div
			class="ui-tree-paper"
			style:background-image={`url("${paperUrl}")`}
			aria-hidden="true"
		></div>
	{/if}
	<div class="ui-tree-inner">
		{@render renderBranch(nodes, 0)}
	</div>
</div>

<style>
	.ui-tree-shell {
		position: relative;
		isolation: isolate;
		width: 100%;
		padding: 10px;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font, inherit);
		box-sizing: border-box;
		overflow: hidden;
	}

	.ui-tree-paper {
		position: absolute;
		inset: 0;
		z-index: 0;
		background-size: 380px 475px;
		opacity: 0.72;
		pointer-events: none;
	}

	.ui-tree-inner {
		position: relative;
		z-index: 1;
	}

	.ui-tree-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 2px;
	}

	.ui-tree-list.is-nested {
		margin-left: 11px;
		padding-left: 10px;
	}

	.ui-tree-list.has-guides {
		border-left: 1.5px dashed var(--ui-border-soft, #d5c6bd);
	}

	.ui-tree-item {
		outline: none;
	}

	.ui-tree-item:focus-visible > .ui-tree-row {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-tree-row {
		display: flex;
		align-items: center;
		gap: 2px;
		border-radius: var(--ui-radius-sm, 7px);
		border: 1.5px solid transparent;
		cursor: pointer;
		transition:
			background-color 0.12s ease,
			border-color 0.12s ease;
	}

	.ui-tree-row:hover:not(.is-disabled):not(.is-active) {
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 70%, transparent);
	}

	.ui-tree-row.is-active {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		border-color: var(--ui-border, #2b0f54);
	}

	.ui-tree-row.is-disabled {
		opacity: 0.48;
		cursor: not-allowed;
	}

	.ui-tree-toggle,
	.ui-tree-spacer {
		width: 22px;
		height: 28px;
		flex: none;
		display: grid;
		place-items: center;
	}

	.ui-tree-toggle {
		border: 0;
		padding: 0;
		background: transparent;
		color: inherit;
		cursor: pointer;
		border-radius: 5px;
	}

	.ui-tree-toggle:hover {
		background: color-mix(in srgb, currentColor 10%, transparent);
	}

	.ui-tree-chev {
		display: inline-flex;
		transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.ui-tree-chev.is-open {
		transform: rotate(90deg);
	}

	.ui-tree-btn {
		flex: 1;
		min-width: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		font-size: 0.88rem;
		font-weight: 500;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 8px 6px 2px;
		text-align: left;
		cursor: pointer;
	}

	.ui-tree-shell.is-compact .ui-tree-btn {
		font-size: 0.82rem;
		padding: 4px 6px 4px 2px;
	}

	.ui-tree-lang-ico {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 15px;
		height: 15px;
		border-radius: 4px;
		overflow: hidden;
	}

	.ui-tree-lang-ico :global(.md-lang-logo) {
		width: 100%;
		height: 100%;
		display: block;
		border-radius: 4px;
	}

	.ui-tree-shell.is-compact .ui-tree-lang-ico {
		width: 14px;
		height: 14px;
	}

	.ui-tree-shell.is-compact .ui-tree-toggle,
	.ui-tree-shell.is-compact .ui-tree-spacer {
		height: 24px;
		width: 20px;
	}

	.ui-tree-row.is-active .ui-tree-btn {
		font-weight: 600;
	}

	.ui-tree-row.is-disabled .ui-tree-btn {
		cursor: not-allowed;
	}

	.ui-tree-label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.ui-tree-badge {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.7rem;
		padding: 1px 6px;
		border-radius: 9999px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-muted, #6b4718);
		flex: none;
	}

	.ui-tree-row.is-active .ui-tree-badge {
		border-color: var(--ui-border, #2b0f54);
		color: var(--ui-ink, #2b0f54);
		background: var(--ui-surface, #ffffff);
	}
</style>
