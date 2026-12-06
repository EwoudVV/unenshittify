<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import { outline, type TornEdge } from '#lib/wobble.ts';
	import type { Snippet } from 'svelte';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		title?: string;
		subtitle?: string;
		variant?: 'default' | 'muted' | 'outline' | 'accent';
		padding?: 'sm' | 'md' | 'lg';
		bg?: string;
		backdrop?: string;
		borderColor?: string;
		textColor?: string;
		torn?: boolean;
		tornEdges?: TornEdge[];
		tornIntensity?: number;
		seed?: number;
		paper?: boolean;
		layered?: boolean;
		wobble?: WobbleMode;
		class?: string;
		header?: Snippet;
		footer?: Snippet;
		children: Snippet;
	}

	let {
		title = '',
		subtitle = '',
		variant = 'default',
		padding = 'md',
		bg = '',
		backdrop = '',
		borderColor = '',
		textColor = '',
		torn = false,
		tornEdges = ['bottom'],
		tornIntensity = 12,
		seed = 77,
		paper = false,
		layered = false,
		wobble = 'off',
		class: className = '',
		header,
		footer,
		children
	}: Props = $props();

	const titleId = $props.id();
	let cardW = $state(0);
	let cardH = $state(0);
	let paperUrl = $state('');
	const wob = createWobbleState(() => wobble);

	$effect(() => {
		if (!paper) return;
		paperUrl = getResponsiveCrumpledPaperUrl(707);
	});

	const clampedTear = $derived(Math.min(28, Math.max(3, Math.round(tornIntensity))));
	const activeTornEdges = $derived<TornEdge[]>(
		torn ? (tornEdges.length > 0 ? tornEdges : ['bottom']) : []
	);

	const shapePath = $derived(
		torn && cardW && cardH
			? outline(cardW, cardH, Math.round(seed) || 77, 0, {
					jitter: 0,
					radius: 10,
					tear: clampedTear,
					tearEdges: activeTornEdges
				})
			: ''
	);

	const tearPath = $derived(torn && !wob.active ? shapePath : '');
</script>

<div
	class="ui-card-wrap {className}"
	class:is-layered={layered}
	class:has-backdrop={Boolean(backdrop)}
	style:background={backdrop || undefined}
>
	{#if layered}
		<span
			class="ui-card-sheet sheet-back-2"
			style:border-color={borderColor || undefined}
			aria-hidden="true"
		></span>
		<span
			class="ui-card-sheet sheet-back-1"
			style:border-color={borderColor || undefined}
			aria-hidden="true"
		></span>
	{/if}

	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<section
		class="ui-card ui-card-{variant} ui-card-pad-{padding}"
		class:is-torn={torn}
		class:is-torn-top={activeTornEdges.includes('top')}
		class:is-torn-right={activeTornEdges.includes('right')}
		class:is-torn-bottom={activeTornEdges.includes('bottom')}
		class:is-torn-left={activeTornEdges.includes('left')}
		class:has-drawn-tear={Boolean(tearPath)}
		class:has-wobble={wob.active}
		style:--fill={bg || undefined}
		style:--wobble-stroke={borderColor || undefined}
		style:--card-ink={textColor || undefined}
		style:--tear-pad="{Math.max(18, clampedTear + 10)}px"
		aria-labelledby={title && !header ? titleId : undefined}
		bind:clientWidth={cardW}
		bind:clientHeight={cardH}
		onpointerdown={wob.onpointerdown}
	>
		{#if wob.active}
			<Wobble
				radius={10}
				jitter={wobble === 'interact' ? 0.95 : 0.7}
				tear={torn ? clampedTear : 0}
				tearEdges={activeTornEdges}
				{seed}
			/>
		{:else if tearPath}
			<svg
				class="ui-card-tear-svg"
				width={cardW}
				height={cardH}
				viewBox="0 0 {cardW} {cardH}"
				aria-hidden="true"
			>
				<path class="ui-card-tear-fill" d={tearPath} />
				<path class="ui-card-tear-stroke" d={tearPath} />
			</svg>
		{/if}

		{#if paper && paperUrl}
			<div
				class="ui-card-paper"
				style:background-image={`url("${paperUrl}")`}
				style:clip-path={torn && shapePath ? `path('${shapePath}')` : undefined}
				aria-hidden="true"
			></div>
		{/if}

		{#if header}
			<header class="ui-card-head">
				{@render header()}
			</header>
		{:else if title || subtitle}
			<header class="ui-card-head">
				{#if title}<h3 id={titleId} class="ui-card-title">{title}</h3>{/if}
				{#if subtitle}<p class="ui-card-sub">{subtitle}</p>{/if}
			</header>
		{/if}

		<div class="ui-card-body">
			{@render children()}
		</div>

		{#if footer}
			<footer class="ui-card-foot">
				{@render footer()}
			</footer>
		{/if}
	</section>
</div>

<style>
	.ui-card-wrap {
		position: relative;
		width: 100%;
		isolation: isolate;
	}

	.ui-card-wrap.has-backdrop {
		border-radius: var(--ui-radius, 10px);
	}

	.ui-card-wrap.is-layered {
		padding: 0 10px 10px 0;
	}

	.ui-card-sheet {
		position: absolute;
		inset: 0 10px 10px 0;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		pointer-events: none;
	}

	.ui-card-sheet.sheet-back-1 {
		z-index: 0;
		background: var(--ui-surface-muted, #f1e6dc);
		transform: translate(5px, 5px);
	}

	.ui-card-sheet.sheet-back-2 {
		z-index: -1;
		background: var(--ui-accent, #ffbfea);
		transform: translate(10px, 10px);
	}

	.ui-card {
		position: relative;
		z-index: 1;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--card-ink: var(--ui-ink, #2b0f54);
		--card-sub: var(--ui-muted, #6b4718);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: grid;
		gap: 12px;
		width: 100%;
		background: var(--fill);
		color: var(--card-ink);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		font-family: var(--ui-font, inherit);
	}

	/* Default: crisp surface */
	.ui-card-default {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
	}

	/* Muted: warm recessed kraft paper with softened rim */
	.ui-card-muted {
		--fill: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 84%, var(--ui-muted, #6b4718) 16%);
		--wobble-stroke: var(--ui-border-soft, #b8a496);
	}

	/* Outline: transparent card letting stage paper/surface show through */
	.ui-card-outline {
		--fill: transparent;
		--wobble-stroke: var(--ui-border, #2b0f54);
	}

	/* Accent: vivid mascot pink (light) / violet (dark) with matching ink rim */
	.ui-card-accent {
		--fill: color-mix(in srgb, var(--ui-accent, #ffbfea) 72%, var(--ui-paper, #fff5ed));
		--wobble-stroke: var(--ui-accent-border, var(--ui-border, #2b0f54));
		--card-ink: var(--ui-accent-ink, var(--ui-ink, #2b0f54));
	}

	:global([data-ui-mode='dark']) .ui-card-accent {
		--fill: color-mix(in srgb, var(--ui-accent, #7655f2) 38%, var(--ui-surface, #1c1c1c));
		--wobble-stroke: var(--ui-accent-border, #c2b2ff);
	}

	.ui-card-pad-sm {
		padding: 12px 14px;
	}
	.ui-card-pad-md {
		padding: 16px 18px;
	}
	.ui-card-pad-lg {
		padding: 22px 24px;
	}

	.ui-card.is-torn-top {
		padding-top: var(--tear-pad, 22px);
	}
	.ui-card.is-torn-right {
		padding-right: var(--tear-pad, 22px);
	}
	.ui-card.is-torn-bottom {
		padding-bottom: var(--tear-pad, 22px);
	}
	.ui-card.is-torn-left {
		padding-left: var(--tear-pad, 22px);
	}

	.ui-card.has-drawn-tear,
	.ui-card.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-card-tear-svg {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-card-tear-fill {
		fill: var(--fill);
		stroke: none;
	}

	.ui-card-tear-stroke {
		fill: none;
		stroke: var(--wobble-stroke);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-card-paper {
		position: absolute;
		inset: 0;
		z-index: 0;
		border-radius: calc(var(--ui-radius, 10px) - var(--ui-border-width, 2px));
		background-size: 420px 525px;
		background-position: center;
		opacity: 0.9;
		pointer-events: none;
	}

	.ui-card.has-drawn-tear .ui-card-paper,
	.ui-card.has-wobble .ui-card-paper {
		border-radius: 0;
	}

	:global([data-ui-mode='dark']) .ui-card-paper {
		opacity: 0.48;
	}

	.ui-card-head,
	.ui-card-body,
	.ui-card-foot {
		position: relative;
		z-index: 1;
	}

	.ui-card-head {
		display: grid;
		gap: 3px;
	}

	.ui-card-title {
		margin: 0;
		font-family: var(--ui-font-heading, inherit);
		font-size: 1.08rem;
		font-weight: var(--ui-heading-weight, normal);
		color: var(--card-ink);
		line-height: 1.3;
	}

	.ui-card-sub {
		margin: 0;
		font-size: 0.85rem;
		color: color-mix(in srgb, var(--card-ink) 68%, transparent);
	}

	.ui-card-body {
		font-size: 0.92rem;
		line-height: 1.45;
	}

	.ui-card-foot {
		padding-top: 10px;
		border-top: 1.5px solid var(--ui-border-soft, #d5c6bd);
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
	}
</style>
