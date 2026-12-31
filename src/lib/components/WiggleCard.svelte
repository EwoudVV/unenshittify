<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { paperTexture } from '#lib/paper.ts';
	import { prefersReducedMotion } from '#ui/motion.svelte.ts';
	import type { Snippet } from 'svelte';

	interface Props {
		seed: number;
		tilt?: number;
		padding?: 'sm' | 'md';
		paper?: boolean;
		tape?: 'none' | 'pink';
		tapeWidth?: number;
		tapeHeight?: number;
		tapeTilt?: number;
		shadow?: string;
		class?: string;
		children: Snippet;
	}

	let {
		seed,
		tilt = 0,
		padding = 'md',
		paper = true,
		tape = 'none',
		tapeWidth = 68,
		tapeHeight = 20,
		tapeTilt = -2,
		shadow = '4px 4px 0 var(--ui-border, #2b0f54)',
		class: className = '',
		children
	}: Props = $props();

	let active = $state(false);
	let hoverFine = false;

	function canHover() {
		if (typeof window === 'undefined' || prefersReducedMotion()) return false;
		hoverFine = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
		return hoverFine;
	}

	function onEnter() {
		if (canHover()) active = true;
	}

	function onLeave() {
		active = false;
	}

	function onDown() {
		if (!prefersReducedMotion()) active = true;
	}

	function onUp() {
		if (!hoverFine) active = false;
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class={['wiggle-card', `pad-${padding}`, active && 'is-active', className]}
	style:--tilt="{tilt}deg"
	style:--card-shadow={shadow}
	onpointerenter={onEnter}
	onpointerleave={onLeave}
	onpointerdown={onDown}
	onpointerup={onUp}
	onpointercancel={onLeave}
>
	{#if tape === 'pink'}
		<span
			class="wc-tape"
			style:--tw="{tapeWidth}px"
			style:--th="{tapeHeight}px"
			style:--tt="{tapeTilt}deg"
			aria-hidden="true"
		></span>
	{/if}

	<div class={['wc-pivot', tape === 'pink' && 'is-taped']}>
		<div class={['wc-surface', active && 'has-wobble']}>
			{#if active}
				<Wobble strokeOnly radius={10} jitter={1.35} {seed} />
			{/if}

			{#if paper}
				<canvas
					class="wc-paper"
					use:paperTexture={{ seed, tileWidth: 420, tileHeight: 525, centered: true }}
					aria-hidden="true"
				></canvas>
			{/if}

			<div class="wc-body">
				{@render children()}
			</div>
		</div>
	</div>
</div>

<style>
	.wiggle-card {
		position: relative;
		box-sizing: border-box;
		display: flex;
		width: 100%;
		min-width: 0;
		height: 100%;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	.wc-tape {
		position: absolute;
		top: calc(var(--th, 20px) * -0.52);
		left: 50%;
		translate: -50% 0;
		z-index: 4;
		pointer-events: none;
		width: var(--tw, 68px);
		height: var(--th, 20px);
		border-radius: 3px;
		background: color-mix(in srgb, var(--ui-accent, #ffbfea) 72%, rgba(255, 255, 255, 0.55));
		border: 1.5px solid color-mix(in srgb, var(--ui-border, #2b0f54) 30%, transparent);
		rotate: var(--tt, -2deg);
		transition: background-color 160ms ease;
	}

	@media (hover: hover) and (pointer: fine) {
		.wiggle-card:hover .wc-tape {
			background: color-mix(in srgb, var(--ui-accent, #ffbfea) 92%, rgba(255, 255, 255, 0.35));
		}
	}

	:global([data-ui-mode='dark']) .wc-tape {
		background: color-mix(in srgb, var(--ui-accent, #7655f2) 60%, rgba(255, 255, 255, 0.14));
		border-color: color-mix(in srgb, var(--ui-focus-border, #c2b2ff) 40%, transparent);
	}

	.wc-pivot {
		display: flex;
		width: 100%;
		min-width: 0;
		height: 100%;
		transform-origin: 50% 50%;
		transform: rotate(var(--tilt, 0deg));
	}

	.wc-pivot.is-taped {
		transform-origin: 50% -2px;
	}

	/* Calm paper surface: ink border quietly comes alive with cel-boil on hover/press (zero shake, zero lift) */
	.wc-surface {
		position: relative;
		isolation: isolate;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		width: 100%;
		min-width: 0;
		height: 100%;
		--line: 2.5px;
		--wobble-inset: -1.25px;
		--wobble-stroke: var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		border: 2.5px solid var(--ui-border, #2b0f54);
		border-radius: 10px;
		box-shadow: var(--card-shadow);
		transform: scale(1);
		transition:
			transform 320ms ease-out,
			background-color 150ms ease,
			border-color 150ms ease;
		transition-timing-function: linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1), ease, ease;
	}

	.wiggle-card:active .wc-surface {
		transform: scale(0.985, 0.97);
		transition:
			transform 80ms ease-out,
			background-color 150ms ease,
			border-color 150ms ease;
	}

	.wc-surface.has-wobble {
		border-color: transparent;
		box-shadow: none;
		filter: drop-shadow(3px 3px 0 var(--ui-border, #2b0f54));
	}

	.wc-paper {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		z-index: 0;
		border-radius: 8px;
		opacity: 0.9;
		pointer-events: none;
	}

	:global([data-ui-mode='dark']) .wc-paper {
		opacity: 0.42;
	}

	.wc-body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		height: 100%;
	}

	.pad-sm .wc-body {
		padding: 10px 10px 12px;
	}

	.pad-md .wc-body {
		padding: 22px 20px 20px;
	}

	@media (max-width: 480px) {
		.pad-md .wc-body {
			padding: 18px 16px 16px;
		}
	}

	:global([data-ui-motion='reduced']) .wc-tape,
	:global([data-ui-motion='reduced']) .wc-surface {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.wc-tape,
		.wc-surface {
			transition: none;
		}
	}
</style>
