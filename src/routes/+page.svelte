<script lang="ts">
	import { page } from '$app/state';
	import RsvpForm from '#lib/components/RsvpForm.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	const description =
		'build an open source version of something that got worse on purpose. a hack club ysws.';

	// real changes, checked against the news. keep them ones teens actually run into
	const worse = [
		{
			name: 'youtube',
			when: 'oct 2023',
			was: 'watch with an ad blocker',
			now: 'allow ads or pay for premium'
		},
		{ name: 'snapchat', when: 'sep 2025', was: 'unlimited memories', now: '5gb free, then pay' },
		{ name: 'hp printers', when: '2023', was: 'any ink cartridge', now: 'hp ink only' }
	];

	// from duck's docs
	const faq = [
		{ q: 'who can join?', a: 'anyone aged 13 to 18.' },
		{ q: 'when does it start?', a: "soon. the date isn't set yet, so rsvp to hear first." },
		{
			q: 'can i use ai?',
			a: 'for code, yes, as long as you say so. it counts for a third of your time. not for hardware design.'
		},
		{ q: 'can i work with friends?', a: 'no, every project is solo.' },
		{ q: 'can i keep working on an old project?', a: 'yes, but only hours after launch count.' }
	];

	// slightly different pen strokes, so they look hand-drawn
	const strikes = ['M2 6C30 3 60 8 98 4', 'M2 4C35 7 65 3 98 6', 'M2 5C25 7 70 2 98 5'];
</script>

<svelte:head>
	<title>unenshittify</title>
	<meta name="description" content={description} />
	<meta property="og:title" content="unenshittify" />
	<meta property="og:description" content={description} />
	<!-- the picture slack and discord show when someone posts the link -->
	<meta property="og:image" content="{page.url.origin}/og.png" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<!-- the whole page is one sheet of toilet paper, hanging down from the top of the screen -->
<main class="sheet">
	<Wobble tear={28} jitter={2} radius={6} />

	<section class="hero">
		<a class="flag" href="https://hackclub.com/">
			<img
				src="https://assets.hackclub.com/flag-orpheus-top.svg"
				width="280"
				height="158"
				alt="hack club"
			/>
		</a>
		<img
			class="mascot"
			src="/mascot.svg"
			width="300"
			height="300"
			alt="a toilet paper roll with a cute face"
		/>

		<h1>unenshittify</h1>
		<p class="kicker">a hack club ysws</p>
		<p class="lede">
			apps and gadgets keep getting worse on purpose. build an open source version that doesn't, and
			get rolls for every hour you put in.
		</p>
		<RsvpForm where="top" answer={form} />
	</section>

	<hr />

	<section>
		<h2>made worse on purpose</h2>
		<ul class="worse">
			{#each worse as thing, i (thing.name)}
				<li>
					<h3>{thing.name} <span class="when">{thing.when}</span></h3>
					<p>
						<s>
							<span class="sr-only">used to be:</span>
							{thing.was}
							<svg
								class="strike"
								viewBox="0 0 100 10"
								preserveAspectRatio="none"
								aria-hidden="true"
							>
								<path d={strikes[i % strikes.length]} />
							</svg>
						</s>
						<span class="now">
							<svg class="arrow" viewBox="0 0 24 12" aria-hidden="true">
								<path d="M1 6.5C8 5.5 14 7 21 6M16.5 2.5 21 6l-4.5 3.5" />
							</svg>
							<span class="sr-only">now:</span>
							{thing.now}
						</span>
					</p>
				</li>
			{/each}
		</ul>
		<p>
			you probably use something like this every day. pick one and build the version that doesn't.
		</p>
	</section>

	<hr />

	<section>
		<h2>how it works</h2>
		<ol class="steps">
			<li>
				<span class="num"><Wobble radius={99} />1</span>
				<p>pick something that got worse on purpose: an app, a website, a gadget.</p>
			</li>
			<li>
				<span class="num"><Wobble radius={99} />2</span>
				<p>
					build an open source version people could actually switch to. hackatime tracks your coding
					hours, and hardware gets a journal.
				</p>
			</li>
			<li>
				<span class="num"><Wobble radius={99} />3</span>
				<p>
					ship it. after a review, your hours turn into rolls, and rolls turn into parts and prizes.
				</p>
			</li>
		</ol>
		<p class="more">the full rules are in <a href="/docs">the docs</a>.</p>
	</section>

	<hr />

	<section>
		<h2>faq</h2>
		<dl class="faq">
			{#each faq as { q, a } (q)}
				<div>
					<dt>{q}</dt>
					<dd>{a}</dd>
				</div>
			{/each}
		</dl>
		<p class="more">more answers in <a href="/docs#faq">the docs</a>.</p>
	</section>

	<hr />

	<section id="in">
		<h2>in?</h2>
		<p>rsvp to hear when it starts.</p>
		<RsvpForm where="bottom" answer={form} />
	</section>
</main>

<footer>
	<p><a href="/docs">read the docs</a></p>
	<p>mascot by httperry. fonts: pirkkala by otto ojala, pixellari by zacchary dempsey-plante.</p>
	<p>no trackers, no popups, and no cookies unless you log in.</p>
</footer>

<style>
	.sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--color-paper);
		--line: 4px;
		--pad: 20px;
		width: min(640px, 100% - 32px);
		/* starts above the screen, so it looks like it hangs off the roll */
		margin: -16px auto 0;
		padding: 16px 0 32px;
	}

	section {
		padding: 40px var(--pad);
	}

	/* the perforation between two squares, drawn like the pills on the mascot */
	hr {
		height: 10px;
		border: 0;
		background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23f1e6dc'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px;
		background-repeat: round no-repeat;
	}

	h2 {
		font-size: 2rem;
		line-height: 1.25;
		margin-bottom: 24px;
	}

	/* hero */

	.hero {
		position: relative;
		padding-top: 152px;
	}

	.flag {
		position: absolute;
		top: 16px;
		left: var(--pad);
		transform-origin: top left;
		transition: rotate 0.2s;
	}

	.flag:hover {
		background: none;
		rotate: -6deg;
	}

	.flag img {
		width: 96px;
	}

	.mascot {
		position: absolute;
		top: 24px;
		right: 12px;
		width: 120px;
		height: auto;
		rotate: 6deg;
	}

	h1 {
		font-size: 3rem;
		line-height: 1;
		overflow-wrap: anywhere;
	}

	.kicker {
		margin: 8px 0 24px;
		color: var(--color-eyes);
	}

	.lede {
		margin-bottom: 24px;
	}

	/* made worse on purpose */

	.worse {
		display: grid;
		gap: 24px;
		margin-bottom: 32px;
	}

	h3 {
		font-size: 1rem;
	}

	.when {
		font-family: var(--font-body);
		color: var(--color-eyes);
		margin-left: 8px;
	}

	/* the old thing, crossed out by hand */
	s {
		position: relative;
		text-decoration: none;
		white-space: nowrap;
		color: var(--color-eyes);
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

	/* the arrow and what it's like now stay on one line together */
	.now {
		white-space: nowrap;
	}

	.arrow {
		display: inline-block;
		width: 24px;
		height: 12px;
		margin: 0 6px;
		vertical-align: middle;
	}

	.strike path,
	.arrow path {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2px;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	/* how it works */

	.steps {
		display: grid;
		gap: 24px;
	}

	.steps li {
		display: grid;
		grid-template-columns: 48px 1fr;
		gap: 16px;
		align-items: start;
	}

	.num {
		position: relative;
		isolation: isolate;
		--fill: var(--color-blush);
		--line: 3px;
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		font-family: var(--font-heading);
		font-size: 2rem;
		line-height: 1;
	}

	.steps p {
		padding-top: 12px;
	}

	/* "the full rules are in the docs" under a section */
	.more {
		margin-top: 32px;
	}

	/* faq */

	.faq {
		display: grid;
		gap: 20px;
	}

	dt {
		font-family: var(--font-heading);
	}

	dd {
		margin-top: 4px;
	}

	/* the bottom of the sheet is torn off, so leave room for the teeth */
	#in {
		padding-bottom: 48px;
	}

	#in > p {
		margin-bottom: 24px;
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

		.hero {
			padding-top: 112px;
		}

		.flag img {
			width: 112px;
		}

		.mascot {
			top: 40px;
			right: 40px;
			width: 168px;
		}

		h1 {
			font-size: 4rem;
		}

		.lede {
			font-size: 1.5rem;
		}
	}

	@media (min-width: 1040px) {
		/* room to spare: the mascot hangs off the edge of the sheet */
		.mascot {
			top: 72px;
			right: -128px;
			width: 216px;
		}
	}
</style>
