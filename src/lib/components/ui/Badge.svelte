<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import type { Snippet } from 'svelte';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		variant?: 'neutral' | 'accent' | 'outline' | 'danger' | 'success';
		size?: 'sm' | 'md';
		dot?: boolean;
		wobble?: WobbleMode;
		class?: string;
		children: Snippet;
	}

	let {
		variant = 'neutral',
		size = 'md',
		dot = false,
		wobble = 'off',
		class: className = '',
		children
	}: Props = $props();

	const wob = createWobbleState(() => wobble);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
	class="ui-badge ui-badge-{variant} ui-badge-{size} {className}"
	class:has-wobble={wob.active}
	onpointerdown={wob.onpointerdown}
>
	{#if wob.active}
		<Wobble radius={99} jitter={wobble === 'interact' ? 0.85 : 0.6} />
	{/if}
	{#if dot}
		<span class="ui-badge-dot" aria-hidden="true"></span>
	{/if}
	<span class="ui-badge-text">{@render children()}</span>
</span>

<style>
	.ui-badge {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: 1.5px;
		--wobble-inset: -0.75px;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-family: var(--ui-font, inherit);
		font-weight: 600;
		line-height: 1;
		border-radius: var(--ui-radius-pill, 9999px);
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
		border: 1.5px solid var(--wobble-stroke);
		background-clip: padding-box;
		white-space: nowrap;
	}

	.ui-badge-sm {
		padding: 4px 8px;
		font-size: 0.75rem;
	}

	.ui-badge-md {
		padding: 5px 11px;
		font-size: 0.84rem;
	}

	.ui-badge-accent {
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-accent-border, var(--ui-border, #2b0f54));
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-badge-outline {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
	}

	.ui-badge-danger {
		--fill: var(--ui-danger, #c62828);
		--wobble-stroke: var(--ui-danger-border, #2b0f54);
		color: #fff5ed;
	}

	.ui-badge-success {
		--fill: var(--ui-success, #1b873f);
		--wobble-stroke: var(--ui-success-border, #2b0f54);
		color: #fff5ed;
	}

	.ui-badge.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-badge-dot {
		position: relative;
		z-index: 1;
		width: 7px;
		height: 7px;
		border-radius: 9999px;
		background: currentColor;
		flex: none;
	}

	.ui-badge-text {
		position: relative;
		z-index: 1;
	}
</style>
