<script lang="ts">
	import Avatar from './Avatar.svelte';
	import type { PixelIconName } from './pixelarticons.ts';

	export interface AvatarGroupItem {
		name: string;
		src?: string;
		icon?: PixelIconName;
		status?: 'none' | 'online' | 'busy' | 'offline';
	}

	interface Props {
		items: AvatarGroupItem[];
		max?: number;
		size?: 'sm' | 'md' | 'lg';
		shape?: 'square' | 'rounded' | 'circle';
		showStatus?: boolean;
		label?: string;
		class?: string;
	}

	let {
		items,
		max = 4,
		size = 'md',
		shape = 'rounded',
		showStatus = false,
		label = 'Builders',
		class: className = ''
	}: Props = $props();

	const visible = $derived(items.slice(0, Math.max(1, max)));
	const overflow = $derived(Math.max(0, items.length - visible.length));
</script>

<div class="ui-avatar-group {className}" role="group" aria-label={label}>
	{#each visible as item, idx (item.name)}
		<span class="ui-ag-item ui-ag-tone-{idx % 4}" style:--ag-z={idx + 1}>
			<Avatar
				name={item.name}
				src={item.src}
				icon={item.icon}
				status={showStatus ? item.status : 'none'}
				{size}
				{shape}
			/>
		</span>
	{/each}
	{#if overflow > 0}
		<span
			class="ui-ag-more ui-ag-{size} ui-ag-{shape}"
			style:--ag-z={visible.length + 1}
			title="{overflow} more"
		>
			<span aria-hidden="true">+{overflow}</span>
			<span class="ui-sr-only">{overflow} more</span>
		</span>
	{/if}
</div>

<style>
	.ui-avatar-group {
		display: inline-flex;
		align-items: center;
		isolation: isolate;
	}

	.ui-ag-item {
		position: relative;
		z-index: var(--ag-z, 1);
		display: inline-flex;
		margin-left: -10px;
		transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.ui-ag-item:first-child {
		margin-left: 0;
	}
	.ui-ag-item:hover {
		z-index: 20;
		transform: translateY(-2px);
	}

	.ui-ag-item > :global(.ui-avatar) {
		box-shadow: 0 0 0 2.5px var(--ui-surface, #ffffff);
	}

	.ui-ag-tone-0 > :global(.ui-avatar) {
		--fill: var(--ui-accent, #ffbfea);
	}
	.ui-ag-tone-1 > :global(.ui-avatar) {
		--fill: color-mix(in srgb, var(--ui-accent, #ffbfea) 46%, #c6b8ff 54%);
	}
	.ui-ag-tone-2 > :global(.ui-avatar) {
		--fill: var(--ui-surface-muted, #f1e6dc);
	}
	.ui-ag-tone-3 > :global(.ui-avatar) {
		--fill: color-mix(in srgb, var(--ui-surface, #ffffff) 62%, #b7f0d2 38%);
	}

	:global([data-ui-mode='dark']) .ui-ag-tone-1 > :global(.ui-avatar) {
		--fill: color-mix(in srgb, var(--ui-accent, #7655f2) 68%, #ffbfea 32%);
	}
	:global([data-ui-mode='dark']) .ui-ag-tone-3 > :global(.ui-avatar) {
		--fill: color-mix(in srgb, var(--ui-surface-muted, #26163a) 72%, #3ca67a 28%);
	}

	.ui-ag-more {
		position: relative;
		z-index: var(--ag-z, 5);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		margin-left: -10px;
		padding: 0 8px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		box-shadow: 0 0 0 2.5px var(--ui-surface, #ffffff);
		font-family: var(--ui-font-mono, monospace);
		font-weight: 700;
		line-height: 1;
	}

	.ui-ag-sm {
		height: 32px;
		min-width: 32px;
		font-size: 0.74rem;
	}
	.ui-ag-md {
		height: 42px;
		min-width: 42px;
		font-size: 0.84rem;
	}
	.ui-ag-lg {
		height: 54px;
		min-width: 54px;
		font-size: 0.94rem;
	}

	.ui-ag-square {
		border-radius: 4px;
	}
	.ui-ag-rounded {
		border-radius: var(--ui-radius, 10px);
	}
	.ui-ag-circle {
		border-radius: 9999px;
	}

	.ui-sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-ag-item {
			transition: none;
		}
	}
</style>
