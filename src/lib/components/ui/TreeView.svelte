<script lang="ts">
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import Icon, { type PixelIconName } from './Icon.svelte';

	export interface TreeNode {
		id: string;
		label: string;
		icon?: PixelIconName;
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
		onSelect,
		class: className = ''
	}: Props = $props();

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

	function handleRowKey(e: KeyboardEvent, node: TreeNode) {
		if (node.disabled) return;
		const hasKids = Boolean(node.children && node.children.length > 0);
		if (e.key === 'ArrowRight' && hasKids && !isExpanded(node.id)) {
			e.preventDefault();
			toggleExpand(node.id);
		} else if (e.key === 'ArrowLeft' && hasKids && isExpanded(node.id)) {
			e.preventDefault();
			toggleExpand(node.id);
		} else if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			selectNode(node);
		}
	}
</script>

{#snippet renderBranch(items: TreeNode[], depth: number)}
	<ul
		class="ui-tree-list"
		class:is-nested={depth > 0}
		class:has-guides={guides && depth > 0}
		role={depth === 0 ? undefined : 'group'}
	>
		{#each items as node (node.id)}
			{@const hasKids = Boolean(node.children && node.children.length > 0)}
			{@const open = hasKids && isExpanded(node.id)}
			{@const active = selected === node.id}
			<li
				class="ui-tree-item"
				role="treeitem"
				aria-expanded={hasKids ? open : undefined}
				aria-selected={active}
			>
				<div class="ui-tree-row" class:is-active={active} class:is-disabled={node.disabled}>
					{#if hasKids}
						<button
							type="button"
							class="ui-tree-toggle"
							aria-label={open ? `Collapse ${node.label}` : `Expand ${node.label}`}
							onclick={(e) => {
								e.stopPropagation();
								toggleExpand(node.id);
							}}
						>
							<span class="ui-tree-chev" class:is-open={open} aria-hidden="true">
								<Icon name="chevron-right" size={14} />
							</span>
						</button>
					{:else}
						<span class="ui-tree-spacer" aria-hidden="true"></span>
					{/if}

					<button
						type="button"
						class="ui-tree-btn"
						disabled={node.disabled}
						onclick={() => selectNode(node)}
						onkeydown={(e) => handleRowKey(e, node)}
					>
						<Icon name={node.icon ?? (hasKids ? 'folder' : 'file')} size={compact ? 14 : 15} />
						<span class="ui-tree-label">{node.label}</span>
						{#if node.badge}
							<span class="ui-tree-badge">{node.badge}</span>
						{/if}
					</button>
				</div>

				{#if hasKids && open && node.children}
					{@render renderBranch(node.children, depth + 1)}
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<div class="ui-tree-shell {compact ? 'is-compact' : ''} {className}" role="tree">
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

	.ui-tree-row {
		display: flex;
		align-items: center;
		gap: 2px;
		border-radius: var(--ui-radius-sm, 7px);
		border: 1.5px solid transparent;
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

	.ui-tree-shell.is-compact .ui-tree-toggle,
	.ui-tree-shell.is-compact .ui-tree-spacer {
		height: 24px;
		width: 20px;
	}

	.ui-tree-row.is-active .ui-tree-btn {
		font-weight: 600;
	}

	.ui-tree-btn:disabled {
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
