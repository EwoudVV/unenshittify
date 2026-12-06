<script lang="ts">
	import { page } from '$app/state';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import Wobble from '#lib/components/Wobble.svelte';

	const missing = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{missing ? 'nothing here' : 'something broke'} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- errors outside the logged in pages: the same sheet, one square long -->
<main class="sheet">
	<Wobble tear={28} jitter={2} radius={6} />
	<div class="part">
		<a class="home" href="/">
			<svg class="arrow" viewBox="0 0 24 12" aria-hidden="true">
				<path d="M1 6.5C8 5.5 14 7 21 6M16.5 2.5 21 6l-4.5 3.5" />
			</svg>
			unenshittify
		</a>
		<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />
		<h1>{missing ? 'nothing here' : 'something broke'}</h1>
		<p class="lede">
			{missing
				? 'this page doesnt exist.'
				: 'try again in a bit. if it keeps happening, tell us in #unenshittify-help.'}
		</p>
		<div class="actions"><PaperButton href="/">go home</PaperButton></div>
	</div>
</main>

<style>
	.sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--color-paper);
		--line: 4px;
		--pad: 20px;
		width: min(640px, 100% - 32px);
		margin: -16px auto 64px;
		padding: 16px 0 32px;
	}

	.part {
		position: relative;
		padding: 128px var(--pad) 56px;
	}

	.home {
		position: absolute;
		top: 32px;
		left: var(--pad);
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-family: var(--font-heading);
		text-decoration: none;
	}

	.home:hover {
		background: none;
	}

	.arrow {
		width: 24px;
		height: 12px;
		scale: -1 1;
	}

	.arrow path {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2px;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.mascot {
		position: absolute;
		top: 24px;
		right: 12px;
		width: 96px;
		height: auto;
		rotate: 6deg;
	}

	h1 {
		font-size: 3rem;
		line-height: 1;
	}

	.lede {
		margin-top: 16px;
	}

	.actions {
		margin-top: 32px;
	}

	@media (min-width: 640px) {
		.sheet {
			--pad: 48px;
		}

		.mascot {
			top: 40px;
			right: 40px;
			width: 140px;
		}

		h1 {
			font-size: 4rem;
		}

		.lede {
			font-size: 1.5rem;
		}
	}
</style>
