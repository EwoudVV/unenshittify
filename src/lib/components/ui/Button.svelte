<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props extends HTMLButtonAttributes {
		variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		loading?: boolean;
		fullWidth?: boolean;
		wobble?: WobbleMode;
		/** set it and the button is a link (an <a>) that looks the same */
		href?: string;
		target?: string;
		rel?: string;
		children: Snippet;
	}

	let {
		variant = 'primary',
		size = 'md',
		loading = false,
		fullWidth = false,
		wobble = 'off',
		disabled = false,
		type = 'button',
		class: className = '',
		href,
		target,
		rel,
		children,
		...rest
	}: Props = $props();

	const wob = createWobbleState(() => wobble);
</script>

{#snippet content()}
	{#if wob.active && variant !== 'ghost'}
		<Wobble radius={10} jitter={wobble === 'interact' ? 1.7 : 1.4} />
	{/if}
	{#if loading}
		<span class="ui-btn-spinner" aria-hidden="true"></span>
	{/if}
	<span class="ui-btn-label">{@render children()}</span>
{/snippet}

{#if href}
	<a
		{href}
		{target}
		rel={rel ?? (target === '_blank' ? 'noopener' : undefined)}
		class="ui-btn ui-btn-{variant} ui-btn-{size} {fullWidth ? 'ui-btn-full' : ''} {wob.active &&
		variant !== 'ghost'
			? 'has-wobble'
			: ''} {className}"
		onpointerdown={wob.onpointerdown}
		onkeydown={(e) => {
			if (e.key === 'Enter') wob.onkeydown(true);
		}}
		onkeyup={wob.onkeyup}
	>
		{@render content()}
	</a>
{:else}
	<button
		{type}
		disabled={disabled || loading}
		aria-disabled={disabled || loading || undefined}
		aria-busy={loading || undefined}
		class="ui-btn ui-btn-{variant} ui-btn-{size} {fullWidth ? 'ui-btn-full' : ''} {wob.active &&
		variant !== 'ghost'
			? 'has-wobble'
			: ''} {className}"
		onpointerdown={wob.onpointerdown}
		onkeydown={(e) => {
			if (e.key === ' ' || e.key === 'Enter') wob.onkeydown(true);
		}}
		onkeyup={wob.onkeyup}
		{...rest}
	>
		{@render content()}
	</button>
{/if}

<style>
	a.ui-btn {
		text-decoration: none;
	}

	.ui-btn {
		position: relative;
		isolation: isolate;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		font-family: var(--ui-font, inherit);
		font-weight: 600;
		line-height: 1;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 0.16s ease-out,
			background-color 0.15s ease,
			color 0.15s ease;
		transition:
			transform 0.34s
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
				),
			background-color 0.15s ease,
			color 0.15s ease;
		user-select: none;
		white-space: nowrap;
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
	}

	.ui-btn-sm {
		height: 34px;
		padding: 0 12px;
		font-size: 0.875rem;
	}

	.ui-btn-md {
		height: 42px;
		padding: 0 18px;
		font-size: 0.95rem;
	}

	.ui-btn-lg {
		height: 50px;
		padding: 0 24px;
		font-size: 1.05rem;
	}

	.ui-btn-full {
		width: 100%;
	}

	.ui-btn-primary {
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-accent-border, var(--ui-border, #2b0f54));
		background: var(--fill);
		color: var(--ui-accent-ink, #2b0f54);
		border-color: var(--wobble-stroke);
	}
	.ui-btn-primary:hover:not(:disabled) {
		--fill: var(--ui-accent-hover, #f5a9dc);
	}

	.ui-btn-secondary {
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
	}
	.ui-btn-secondary:hover:not(:disabled) {
		--fill: var(--ui-surface-hover, #f7d9e4);
	}

	.ui-btn-outline {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		background: transparent;
		color: var(--ui-ink, #2b0f54);
	}
	.ui-btn-outline:hover:not(:disabled) {
		--fill: var(--ui-surface-muted, #f1e6dc);
		background: var(--fill);
	}

	.ui-btn-ghost {
		background: transparent;
		border-color: transparent;
		color: var(--ui-ink, #2b0f54);
	}
	.ui-btn-ghost:hover:not(:disabled) {
		background: var(--ui-surface-muted, #f1e6dc);
		border-color: var(--ui-border-soft, rgba(43, 15, 84, 0.28));
	}

	.ui-btn-danger {
		--fill: var(--ui-danger, #c62828);
		--wobble-stroke: var(--ui-danger-border, var(--ui-border, #2b0f54));
		background: var(--fill);
		color: #ffffff;
		border-color: var(--wobble-stroke);
	}
	.ui-btn-danger:hover:not(:disabled) {
		filter: brightness(1.08);
	}

	.ui-btn.has-wobble:not(.ui-btn-ghost) {
		background: transparent;
		border-color: transparent;
	}

	.ui-btn:active:not(:disabled):not(.ui-btn-ghost) {
		transform: var(--ui-press-scale, scale(0.96, 0.93));
		transition-duration: 0.08s, 0.15s, 0.15s;
		transition-timing-function: ease-out, ease, ease;
	}

	.ui-btn-ghost:active:not(:disabled) {
		background: var(--ui-surface-muted, #f1e6dc);
		transform: scale(0.97, 0.94);
		transition-duration: 0.08s, 0.15s, 0.15s;
		transition-timing-function: ease-out, ease, ease;
	}

	@media (pointer: coarse) {
		.ui-btn-sm {
			min-height: 44px;
			padding: 0 14px;
		}
		.ui-btn-md {
			min-height: 44px;
		}
		.ui-btn-lg {
			min-height: 50px;
		}
	}

	.ui-btn:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 3px;
	}

	.ui-btn:disabled {
		opacity: 0.52;
		cursor: not-allowed;
	}

	.ui-btn-spinner {
		width: 14px;
		height: 14px;
		border: 2px solid currentColor;
		border-right-color: transparent;
		border-radius: 9999px;
		animation: ui-spin 0.65s linear infinite;
	}

	.ui-btn-label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	@keyframes ui-spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
