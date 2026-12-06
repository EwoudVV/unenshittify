<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>docs · unenshittify</title>
	<meta
		name="description"
		content="the rules, ai policy, hours, shipping and rolls for unenshittify, a hack club ysws."
	/>
</svelte:head>

<!-- the docs are the rest of the roll: one long sheet, a square per section, torn off at the end -->
<main class="sheet">
	<Wobble tear={28} jitter={2} radius={6} />

	<header id="index">
		<a class="home" href="/">
			<svg class="arrow" viewBox="0 0 24 12" aria-hidden="true">
				<path d="M1 6.5C8 5.5 14 7 21 6M16.5 2.5 21 6l-4.5 3.5" />
			</svg>
			unenshittify
		</a>
		<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />

		<h1>docs</h1>
		<div class="intro">{@html data.intro}</div>

		<nav aria-label="sections">
			<p class="label">on this roll</p>
			<ol class="index">
				{#each data.sections as section (section.id)}
					<li>
						<a href="#{section.id}"><span class="n">{section.num}</span>{section.title}</a>
					</li>
				{/each}
			</ol>
		</nav>
	</header>

	{#each data.sections as section (section.id)}
		<hr />
		<section id={section.id}>
			<h2><span class="num"><Wobble radius={99} />{section.num}</span>{section.title}</h2>
			<div class="prose">{@html section.html}</div>
			<a class="up" href="#index">
				<svg viewBox="0 0 12 16" aria-hidden="true">
					<path d="M6 15C6.5 10 5.5 6 6 1.5M2 5.5 6 1.5l4 4" />
				</svg>
				back to the index
			</a>
		</section>
	{/each}
</main>

<footer>
	<p>mascot by httperry. fonts: pirkkala by otto ojala, pixellari by zacchary dempsey-plante.</p>
	<p>no trackers, no popups, and no cookies unless you log in.</p>
</footer>

<style>
	/* the same sheet as the landing page */
	.sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--color-paper);
		--line: 4px;
		--pad: 20px;
		width: min(640px, 100% - 32px);
		margin: -16px auto 0;
		padding: 16px 0 32px;
	}

	header,
	section {
		padding: 40px var(--pad);
	}

	header {
		position: relative;
		padding-top: 128px;
	}

	/* jumping to a section leaves a little paper above its title */
	section {
		scroll-margin-top: 8px;
	}

	/* the torn bottom of the sheet needs room */
	section:last-of-type {
		padding-bottom: 56px;
	}

	/* the perforation between two squares, drawn like the pills on the mascot */
	hr {
		height: 10px;
		border: 0;
		background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23f1e6dc'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px;
		background-repeat: round no-repeat;
	}

	/* top of the roll */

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
		/* the landing page's arrow, turned around */
		scale: -1 1;
		transition: translate 0.15s;
	}

	.home:hover .arrow {
		translate: -4px 0;
	}

	svg path {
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

	.intro {
		margin: 16px 0 32px;
	}

	.label {
		font-family: var(--font-heading);
		margin-bottom: 8px;
	}

	.index {
		display: grid;
		gap: 4px 32px;
	}

	.index a {
		display: flex;
		gap: 12px;
		padding: 2px 0;
	}

	.n {
		width: 2ch;
		text-align: right;
		font-family: var(--font-heading);
		color: var(--color-eyes);
	}

	/* sections */

	h2 {
		display: flex;
		align-items: center;
		gap: 16px;
		font-size: 2rem;
		line-height: 1.25;
		margin-bottom: 24px;
	}

	/* the number in a hand-drawn circle, like "how it works" on the landing page */
	.num {
		position: relative;
		isolation: isolate;
		--fill: var(--color-blush);
		--line: 3px;
		flex: none;
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		font-size: 2rem;
		line-height: 1;
	}

	.up {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-top: 16px;
		color: var(--color-eyes);
	}

	.up svg {
		width: 12px;
		height: 16px;
	}

	/* the text from docs.md. it's html made at build time, so the styles reach in with :global */

	.prose :global(p),
	.prose :global(ul),
	.prose :global(ol),
	.prose :global(table) {
		margin-bottom: 12px;
	}

	.prose :global(ul) {
		/* square bullets fit the pixel fonts */
		list-style: square;
		padding-left: 24px;
	}

	.prose :global(ol) {
		list-style: decimal;
		padding-left: 32px;
	}

	.prose :global(ol ol) {
		list-style: lower-alpha;
		margin: 8px 0 0;
	}

	.prose :global(li) {
		padding-left: 4px;
		margin-bottom: 8px;
	}

	.prose :global(li > p) {
		margin-bottom: 8px;
	}

	.prose :global(li::marker) {
		font-family: var(--font-heading);
		color: var(--color-eyes);
	}

	/* pixel fonts have no bold, and fake bold smears, so key phrases get a highlighter instead */
	.prose :global(strong) {
		font-weight: normal;
		background: linear-gradient(transparent 12%, var(--color-blush) 12% 94%, transparent 94%);
		border-radius: 3px 6px 4px 5px;
		padding: 0 3px;
		margin: 0 -1px;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}

	/* and no italics either: a wavy underline, like a pen */
	.prose :global(em) {
		font-style: normal;
		text-decoration: underline wavy 1.5px;
		text-underline-offset: 4px;
		text-decoration-skip-ink: none;
	}

	.prose :global(code) {
		font-family: inherit;
		background: var(--color-perf);
		border-radius: 4px;
		padding: 0 4px;
	}

	/* tables scroll sideways on a phone instead of squashing */
	.prose :global(table) {
		display: block;
		max-width: 100%;
		overflow-x: auto;
		border-collapse: collapse;
	}

	.prose :global(th),
	.prose :global(td) {
		border: 2px solid var(--color-ink);
		padding: 6px 12px;
		text-align: left;
		vertical-align: top;
	}

	.prose :global(th) {
		font-family: var(--font-heading);
		font-weight: normal;
		background: var(--color-perf);
	}

	@media (prefers-reduced-motion: no-preference) {
		:global(html) {
			scroll-behavior: smooth;
		}
	}

	footer {
		padding: 40px 16px 64px;
		text-align: center;
	}

	footer p {
		display: inline;
		background: var(--color-blush);
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
		padding: 2px 6px;
		line-height: 2;
	}

	footer p + p::before {
		content: '\A';
		white-space: pre;
	}

	@media (min-width: 640px) {
		.sheet {
			--pad: 48px;
		}

		header {
			padding-top: 112px;
		}

		.mascot {
			top: 40px;
			right: 40px;
			width: 140px;
		}

		h1 {
			font-size: 4rem;
		}

		.intro {
			font-size: 1.5rem;
		}

		.index {
			grid-template-columns: 1fr 1fr;
		}
	}

	@media (min-width: 1040px) {
		/* room to spare: the mascot hangs off the edge of the sheet, like on the landing page */
		.mascot {
			top: 64px;
			right: -128px;
			width: 216px;
		}
	}
</style>
