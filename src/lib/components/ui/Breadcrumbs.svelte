<script lang="ts">
	import LazyIcon from './LazyIcon.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_ARROW_RIGHT, ICON_CHEVRON_RIGHT } from './builtin-icons.ts';
	import type { PixelIconName } from './pixelarticons.ts';

	export interface BreadcrumbItem {
		label: string;
		href?: string;
		icon?: PixelIconName;
		id?: string;
	}

	interface Props {
		items: BreadcrumbItem[];
		separator?: 'chevron' | 'arrow' | 'slash';
		framed?: boolean;
		label?: string;
		onNavigate?: (item: BreadcrumbItem, index: number) => void;
		class?: string;
	}

	let {
		items,
		separator = 'chevron',
		framed = false,
		label = 'Breadcrumb',
		onNavigate,
		class: className = ''
	}: Props = $props();
</script>

<nav aria-label={label} class="ui-crumbs {framed ? 'is-framed' : ''} {className}">
	<ol>
		{#each items as item, i (item.id ?? item.label + i)}
			{@const isLast = i === items.length - 1}
			<li>
				{#if isLast}
					<span class="ui-crumb-current" aria-current="page">
						{#if item.icon}
							<LazyIcon name={item.icon} size={14} />
						{/if}
						<span>{item.label}</span>
					</span>
				{:else if item.href}
					<a
						class="ui-crumb-link"
						href={item.href}
						onclick={(e) => {
							if (onNavigate) {
								e.preventDefault();
								onNavigate(item, i);
							}
						}}
					>
						{#if item.icon}
							<LazyIcon name={item.icon} size={14} />
						{/if}
						<span>{item.label}</span>
					</a>
				{:else}
					<button type="button" class="ui-crumb-link" onclick={() => onNavigate?.(item, i)}>
						{#if item.icon}
							<LazyIcon name={item.icon} size={14} />
						{/if}
						<span>{item.label}</span>
					</button>
				{/if}

				{#if !isLast}
					<span class="ui-crumb-sep" aria-hidden="true">
						{#if separator === 'slash'}
							/
						{:else if separator === 'arrow'}
							<SvgIcon def={ICON_ARROW_RIGHT} size={14} />
						{:else}
							<SvgIcon def={ICON_CHEVRON_RIGHT} size={14} />
						{/if}
					</span>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	.ui-crumbs {
		font-family: var(--ui-font, inherit);
		color: var(--ui-ink, #2b0f54);
	}

	.ui-crumbs.is-framed {
		display: inline-block;
		padding: 6px 12px;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
	}

	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.ui-crumb-link {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 6px;
		border: 0;
		border-radius: var(--ui-radius-sm, 7px);
		background: transparent;
		color: var(--ui-muted, #6b4718);
		text-decoration: none;
		font: inherit;
		font-size: 0.88rem;
		cursor: pointer;
	}

	.ui-crumb-link:hover {
		color: var(--ui-ink, #2b0f54);
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.ui-crumb-link:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-crumb-current {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 7px;
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-selected-bg, color-mix(in srgb, #ffbfea 25%, #ffffff));
		color: var(--ui-ink, #2b0f54);
		font-size: 0.88rem;
		font-weight: 600;
	}

	.ui-crumb-sep {
		display: inline-flex;
		align-items: center;
		color: var(--ui-muted, #6b4718);
		opacity: 0.7;
	}
</style>
