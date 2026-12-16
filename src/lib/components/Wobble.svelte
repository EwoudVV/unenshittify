<!--
	a hand-drawn outline that boils, like the mascot.
	put it first inside an element that has `position: relative` and `isolation: isolate`,
	and it draws itself around that element. the element picks the colors:
	--fill for the inside, --line for how thick the line is.
-->
<script lang="ts">
	import { outline, type TornEdge } from '#lib/wobble.ts';

	interface Props {
		/** how round the corners are, in px. a big number makes a blob */
		radius?: number;
		/** how far the line wobbles, in px */
		jitter?: number;
		/** how tall a torn edge is, in px */
		tear?: number;
		/** which edges are torn when tear > 0 */
		tearEdges?: readonly TornEdge[];
		/** deterministic seed for outline & tear teeth */
		seed?: number;
		/** draw only the border stroke above content (no fill) */
		strokeOnly?: boolean;
	}
	let { radius = 10, jitter = 1.5, tear = 0, tearEdges, seed, strokeOnly = false }: Props =
		$props();

	// so two outlines never wobble the same way
	const fallbackSeed = Math.floor(Math.random() * 2 ** 31);
	const effectiveSeed = $derived(seed ?? fallbackSeed);
	// room around the box for the line and the wobble
	const pad = 8;

	let width = $state(0);
	let height = $state(0);
	const frames = $derived(
		width && height
			? [0, 1, 2].map((frame) =>
					outline(width, height, effectiveSeed, frame, { radius, jitter, tear, tearEdges })
				)
			: []
	);

	const hasBottomTearFallback = $derived(
		tear > 0 &&
			(!tearEdges ||
				tearEdges.length === 0 ||
				(tearEdges.length === 1 && tearEdges[0] === 'bottom'))
	);

	// Deterministic jagged bottom path for immediate SSR/pre-hydration paint (960x28 viewBox)
	const SSR_TEAR_STROKE =
		'M960 0L960 12L936 4L911 22L883 7L858 24L831 5L804 20L779 8L750 25L724 6L696 22L669 4L642 23L616 7L588 21L561 5L535 24L508 6L481 20L454 5L427 23L401 7L374 22L347 4L320 24L293 6L267 21L239 5L212 23L186 7L158 20L132 6L104 24L77 5L51 22L24 8L0 15L0 0';
	const SSR_TEAR_FILL = `${SSR_TEAR_STROKE}Z`;
</script>

<span
	class="wobble"
	class:drawn={frames.length > 0}
	class:stroke-only={strokeOnly}
	class:torn-bottom-fallback={frames.length === 0 && hasBottomTearFallback}
	style:--tear="{tear}px"
	style:--fallback-radius="{radius}px"
	bind:clientWidth={width}
	bind:clientHeight={height}
	{@attach (el) => {
		const sync = () => {
			if (el.clientWidth && el.clientHeight) {
				width = el.clientWidth;
				height = el.clientHeight;
			}
		};
		sync();
		const ro = new ResizeObserver(sync);
		ro.observe(el);
		if (el.parentElement) ro.observe(el.parentElement);
		return () => ro.disconnect();
	}}
	aria-hidden="true"
>
	{#if frames.length}
		<svg
			class="boil-svg"
			width={width + pad * 2}
			height={height + pad * 2}
			viewBox="{-pad} {-pad} {width + pad * 2} {height + pad * 2}"
		>
			{#each frames as d, i (i)}
				<path {d} style:animation-delay="calc(var(--frame) * {i})" />
			{/each}
		</svg>
	{:else if hasBottomTearFallback}
		<span class="fallback-body"></span>
		<svg class="fallback-tear" viewBox="0 0 960 28" preserveAspectRatio="none">
			<path class="fallback-tear-fill" d={SSR_TEAR_FILL} />
			<path class="fallback-tear-stroke" d={SSR_TEAR_STROKE} />
		</svg>
	{/if}
</span>

<style>
	.wobble {
		/* how long each of the 3 frames shows. the boil takes 3 of these */
		--frame: 0.12s;
		position: absolute;
		inset: var(--wobble-inset, 0px);
		z-index: -1;
		pointer-events: none;
		/* until the outline is drawn (or with javascript off): a plain box in the same colors */
		border-radius: 10px;
		background: linear-gradient(var(--fill), var(--fill)) top / 100% calc(100% - var(--tear))
			no-repeat;
		box-shadow: inset 0 0 0 var(--line, 3px)
			var(--wobble-stroke, var(--ui-border, var(--color-ink)));
	}

	.wobble.stroke-only {
		z-index: 10;
		--fill: transparent;
		background: none;
	}

	.wobble.stroke-only .fallback-body {
		background: transparent;
	}

	.wobble.torn-bottom-fallback {
		border-radius: 0;
		background: none;
		box-shadow: none;
	}

	.fallback-body {
		position: absolute;
		inset: 0 0 var(--tear) 0;
		background: var(--fill);
		border-top: var(--line, 3px) solid var(--wobble-stroke, var(--ui-border, var(--color-ink)));
		border-left: var(--line, 3px) solid var(--wobble-stroke, var(--ui-border, var(--color-ink)));
		border-right: var(--line, 3px) solid var(--wobble-stroke, var(--ui-border, var(--color-ink)));
		border-top-left-radius: var(--fallback-radius, 10px);
		border-top-right-radius: var(--fallback-radius, 10px);
	}

	.fallback-tear {
		position: absolute;
		left: calc(var(--line, 3px) / 2);
		right: calc(var(--line, 3px) / 2);
		bottom: 0;
		width: calc(100% - var(--line, 3px));
		height: var(--tear);
		overflow: visible;
	}

	.fallback-tear-fill {
		fill: var(--fill, none);
		stroke: none;
	}

	.fallback-tear-stroke {
		fill: none;
		stroke: var(--wobble-stroke, var(--ui-border, var(--color-ink)));
		stroke-width: var(--line, 3px);
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.drawn {
		background: none;
		box-shadow: none;
	}

	.boil-svg {
		position: absolute;
		left: -8px;
		top: -8px;
		overflow: visible;
	}

	.boil-svg path {
		fill: var(--fill, none);
		stroke: var(--wobble-stroke, var(--ui-border, var(--color-ink)));
		stroke-width: var(--line, 3px);
		stroke-linejoin: round;
		/* the 3 frames take turns, a little slower than the mascot's 0.1s so it feels calmer */
		visibility: hidden;
		animation: boil calc(var(--frame) * 3) steps(1, end) infinite;
	}

	@keyframes boil {
		0% {
			visibility: visible;
		}
		33.333%,
		100% {
			visibility: hidden;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.boil-svg path {
			animation: none;
		}
		.boil-svg path:first-child {
			visibility: visible;
		}
	}

	:global([data-ui-motion='reduced']) .boil-svg path,
	:global([data-ui-wobble='off']) .boil-svg path {
		animation: none;
	}

	:global([data-ui-motion='reduced']) .boil-svg path:first-child,
	:global([data-ui-wobble='off']) .boil-svg path:first-child {
		visibility: visible;
	}
</style>
