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
	}
	let { radius = 10, jitter = 1.5, tear = 0, tearEdges, seed }: Props = $props();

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
</script>

<span
	class="wobble"
	class:drawn={frames.length > 0}
	style:--tear="{tear}px"
	bind:clientWidth={width}
	bind:clientHeight={height}
	aria-hidden="true"
>
	{#if frames.length}
		<svg
			width={width + pad * 2}
			height={height + pad * 2}
			viewBox="{-pad} {-pad} {width + pad * 2} {height + pad * 2}"
		>
			{#each frames as d, i (i)}
				<path {d} style:animation-delay="calc(var(--frame) * {i})" />
			{/each}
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

	.drawn {
		background: none;
		box-shadow: none;
	}

	svg {
		position: absolute;
		left: -8px;
		top: -8px;
		overflow: visible;
	}

	path {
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
		path {
			animation: none;
		}
		path:first-child {
			visibility: visible;
		}
	}

	:global([data-ui-motion='reduced']) path {
		animation: none;
	}

	:global([data-ui-motion='reduced']) path:first-child {
		visibility: visible;
	}
</style>
