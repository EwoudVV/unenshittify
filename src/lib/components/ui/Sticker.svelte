<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import type { Snippet } from 'svelte';
	import { findHackClubSticker } from './hackclub-stickers.ts';
	import LazyIcon from './LazyIcon.svelte';
	import type { PixelIconName } from './pixelarticons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		/** Hack Club sticker name, slug classifier (e.g. 'trashbeard', 'boba-drops'), or catalog ID */
		name?: string | number;
		/** Custom image URL override for die-cut sticker mode */
		src?: string;
		alt?: string;
		/** Image width/height box in px when rendering a die-cut sticker */
		size?: number;
		/** Holographic sheen sweep on image stickers (defaults to catalog `shiny` when using `name`) */
		shiny?: boolean;
		variant?: 'accent' | 'paper' | 'dark' | 'warning';
		tape?: 'top' | 'corners' | 'none';
		tilt?: number;
		icon?: PixelIconName;
		paper?: boolean;
		decorative?: boolean;
		wobble?: WobbleMode;
		children?: Snippet;
		class?: string;
	}

	let {
		name,
		src = '',
		alt = '',
		size = 112,
		shiny,
		variant = 'accent',
		tape,
		tilt = -3,
		icon,
		paper = false,
		decorative = false,
		wobble = 'off',
		children,
		class: className = ''
	}: Props = $props();

	let paperUrl = $state('');
	const wob = createWobbleState(() => wobble);

	const catalogEntry = $derived(
		name !== undefined && name !== '' ? findHackClubSticker(name) : undefined
	);
	const resolvedSrc = $derived(src || catalogEntry?.cdnUrl || '');
	const resolvedAlt = $derived(alt || catalogEntry?.name || 'Sticker');
	const resolvedShiny = $derived(shiny ?? catalogEntry?.shiny ?? false);
	const resolvedTape = $derived(tape ?? (resolvedSrc ? 'none' : 'top'));

	$effect(() => {
		if (!paper) return;
		paperUrl = getResponsiveCrumpledPaperUrl(911);
	});
</script>

{#if resolvedSrc}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="ui-sticker-diecut {resolvedShiny ? 'is-shiny' : ''} {className}"
		style:--tilt="{tilt}deg"
		style:--stk-size="{size}px"
		aria-hidden={decorative ? 'true' : undefined}
		onpointerdown={wob.onpointerdown}
	>
		{#if resolvedTape === 'top'}
			<span class="ui-tape is-top is-diecut-tape" aria-hidden="true"></span>
		{/if}
		<div class="ui-diecut-frame">
			<img src={resolvedSrc} alt={decorative ? '' : resolvedAlt} loading="lazy" />
			{#if resolvedShiny}
				<span class="ui-foil-gleam" style:--mask-url={`url("${resolvedSrc}")`} aria-hidden="true"
				></span>
			{/if}
		</div>
	</div>
{:else}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="ui-sticker ui-sticker-{variant} {wob.active ? 'has-wobble' : ''} {className}"
		style:--tilt="{tilt}deg"
		role={!decorative && !children ? 'img' : undefined}
		aria-label={!decorative && !children ? resolvedAlt : undefined}
		aria-hidden={decorative ? 'true' : undefined}
		onpointerdown={wob.onpointerdown}
	>
		{#if wob.active}
			<Wobble radius={8} jitter={wobble === 'interact' ? 0.95 : 0.7} />
		{/if}

		{#if paper && paperUrl}
			<div
				class="ui-sticker-paper"
				style:background-image={`url("${paperUrl}")`}
				aria-hidden="true"
			></div>
		{/if}

		{#if resolvedTape === 'top'}
			<span class="ui-tape is-top" aria-hidden="true"></span>
		{:else if resolvedTape === 'corners'}
			<span class="ui-tape is-tl" aria-hidden="true"></span>
			<span class="ui-tape is-br" aria-hidden="true"></span>
		{/if}

		<span class="ui-sticker-body">
			{#if icon}
				<span class="ui-sticker-icon" aria-hidden="true">
					<LazyIcon name={icon} size={16} />
				</span>
			{/if}
			{#if children}
				<span>{@render children()}</span>
			{/if}
		</span>
	</div>
{/if}

<style>
	/* Die-cut PNG sticker (Hack Club Catalog style) */
	.ui-sticker-diecut {
		position: relative;
		display: inline-grid;
		place-items: center;
		width: var(--stk-size, 112px);
		height: var(--stk-size, 112px);
		max-width: 100%;
		box-sizing: border-box;
		padding: 6px;
		transform: rotate(var(--tilt, -3deg));
		transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
		cursor: grab;
	}

	.ui-sticker-diecut:hover {
		transform: rotate(0deg) scale(1.06) translateY(-3px);
	}

	.ui-diecut-frame {
		position: relative;
		width: 100%;
		height: 100%;
		display: grid;
		place-items: center;
		overflow: visible;
	}

	.ui-diecut-frame img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		display: block;
		/* Crisp die-cut white vinyl outline + lifted drop shadow */
		filter: drop-shadow(1.5px 0 0 #ffffff) drop-shadow(-1.5px 0 0 #ffffff)
			drop-shadow(0 1.5px 0 #ffffff) drop-shadow(0 -1.5px 0 #ffffff)
			drop-shadow(0 6px 10px rgba(35, 11, 71, 0.24));
	}

	.ui-foil-gleam {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: linear-gradient(
			115deg,
			transparent 24%,
			rgba(255, 191, 234, 0.45) 42%,
			rgba(194, 178, 255, 0.55) 50%,
			rgba(255, 255, 255, 0.65) 56%,
			transparent 74%
		);
		background-size: 260% 100%;
		background-position: 100% 0;
		mix-blend-mode: screen;
		opacity: 0;
		mask-image: var(--mask-url);
		-webkit-mask-image: var(--mask-url);
		mask-size: contain;
		-webkit-mask-size: contain;
		mask-repeat: no-repeat;
		-webkit-mask-repeat: no-repeat;
		mask-position: center;
		-webkit-mask-position: center;
		transition:
			background-position 0.65s cubic-bezier(0.22, 1, 0.36, 1),
			opacity 0.2s ease;
	}

	.ui-sticker-diecut:hover .ui-foil-gleam {
		opacity: 1;
		background-position: 0% 0;
	}

	.is-diecut-tape {
		top: -4px;
	}

	/* Paper callout sticker */
	.ui-sticker {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: inline-flex;
		align-items: center;
		padding: 10px 15px;
		border-radius: var(--ui-radius-sm, 7px);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font, inherit);
		font-size: 0.9rem;
		font-weight: 600;
		transform: rotate(var(--tilt, -3deg));
		transition: transform 0.16s ease;
	}

	.ui-sticker:hover {
		transform: rotate(0deg) translateY(-1px);
	}

	.ui-sticker-accent {
		--fill: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-sticker-paper {
		--fill: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
	}

	.ui-sticker-dark {
		--fill: var(--ui-purple, #2b0f54);
		--wobble-stroke: var(--ui-accent, #ffbfea);
		color: var(--ui-ink-inverse, #fff5ed);
	}

	.ui-sticker-warning {
		--fill: #ffe28a;
		--wobble-stroke: #2b0f54;
		color: #2b0f54;
	}

	.ui-sticker.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-sticker-paper[aria-hidden='true'] {
		position: absolute;
		inset: 0;
		z-index: 0;
		border-radius: calc(var(--ui-radius-sm, 7px) - 2px);
		background-size: 320px 400px;
		opacity: 0.72;
		pointer-events: none;
	}

	.ui-sticker-body {
		position: relative;
		z-index: 1;
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.ui-sticker-icon {
		display: inline-flex;
		align-items: center;
	}

	.ui-tape {
		position: absolute;
		z-index: 2;
		background: color-mix(in srgb, #f1e6dc 78%, transparent);
		border: 1.5px solid color-mix(in srgb, var(--ui-border, #2b0f54) 45%, transparent);
		pointer-events: none;
	}

	.ui-tape.is-top {
		top: -9px;
		left: 50%;
		width: 44px;
		height: 14px;
		transform: translateX(-50%) rotate(2deg);
	}

	.ui-tape.is-tl {
		top: -6px;
		left: -6px;
		width: 24px;
		height: 11px;
		transform: rotate(-32deg);
	}

	.ui-tape.is-br {
		bottom: -6px;
		right: -6px;
		width: 24px;
		height: 11px;
		transform: rotate(-32deg);
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-sticker-diecut,
		.ui-foil-gleam,
		.ui-sticker {
			transition: none;
		}
	}
</style>
