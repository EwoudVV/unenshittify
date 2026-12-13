<!-- text crossed out by hand, like the "used to be" side of the landing page -->
<script lang="ts">
	interface Props {
		text: string;
		/** picks one of the hand-drawn lines, so a list doesn't repeat the same one */
		seed?: number;
	}

	let { text, seed = 0 }: Props = $props();

	// the landing page's three strokes
	const strikes = ['M2 6C30 3 60 8 98 4', 'M2 4C35 7 65 3 98 6', 'M2 5C25 7 70 2 98 5'];
</script>

<s>
	{text}
	<svg class="strike" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
		<path d={strikes[Math.abs(seed) % strikes.length]} />
	</svg>
</s>

<style>
	s {
		position: relative;
		text-decoration: none;
	}

	.strike {
		position: absolute;
		left: -3px;
		top: 50%;
		width: calc(100% + 6px);
		height: 10px;
		translate: 0 -55%;
		overflow: visible;
	}

	path {
		fill: none;
		stroke: var(--ui-ink, var(--color-ink));
		stroke-width: 2px;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}
</style>
