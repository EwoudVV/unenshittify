<script lang="ts">
	import { page } from '$app/state';
	import RsvpForm from '#lib/components/RsvpForm.svelte';
	import RsvpVisualizer from '#lib/components/RsvpVisualizer.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import Accordion, { type AccordionItem } from '#ui/Accordion.svelte';
	import Badge from '#ui/Badge.svelte';
	import Card from '#ui/Card.svelte';
	import Receipt, { type ReceiptLine } from '#ui/Receipt.svelte';
	import Sticker from '#ui/Sticker.svelte';
	import Timeline, { type TimelineItem } from '#ui/Timeline.svelte';
	import '#ui/tokens.css';
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const description =
		'build an open source version of something that got worse on purpose. a hack club ysws.';

	// from outernet, a hack club hackathon in 2023. cc by 4.0, credited in the footer
	const photos = [
		{
			src: '/photos/outernet-65.webp',
			alt: 'a big wooden hall full of teens working at long tables'
		},
		{
			src: '/photos/outernet-61.webp',
			alt: 'someone soldering a tiny circuit board with tweezers'
		},
		{ src: '/photos/outernet-50.webp', alt: 'two teens coding on laptops at a table by a window' },
		{
			src: '/photos/outernet-110.webp',
			alt: 'everyone at outernet in a group photo in front of a barn'
		}
	];

	// real changes, checked against the news. keep them ones teens actually run into
	const worse = [
		{
			name: 'youtube',
			when: 'oct 2023',
			tag: 'software',
			was: 'watch with an ad blocker',
			now: 'allow ads or pay for premium'
		},
		{
			name: 'snapchat',
			when: 'sep 2025',
			tag: 'mobile / cloud',
			was: 'unlimited memories',
			now: '5gb free, then pay'
		},
		{
			name: 'hp printers',
			when: '2023',
			tag: 'hardware / firmware',
			was: 'any ink cartridge',
			now: 'hp ink only'
		}
	];

	const faqItems: AccordionItem[] = [
		{
			value: 'who',
			title: 'who can join?',
			content: 'anyone aged 13 to 18 (verified through hack club auth).'
		},
		{
			value: 'when',
			title: 'when does it start?',
			content: 'jan 2, 2027. it runs for 6 weeks, until feb 13. rsvp to hear first.'
		},
		{
			value: 'ai',
			title: 'can i use ai?',
			content:
				'for code, yes, as long as you say so. it counts for a third of your time. not for hardware design.'
		},
		{
			value: 'solo',
			title: 'can i work with friends?',
			content: 'no, every project is solo.'
		},
		{
			value: 'old',
			title: 'can i keep working on an old project?',
			content: 'yes, but only hours after launch count.'
		}
	];

	let openFaq = $state<string>('who');
	let rsvpRefreshKey = $state(0);

	$effect(() => {
		if (form?.ok) {
			untrack(() => {
				rsvpRefreshKey += 1;
			});
		}
	});

	const howTimeline: TimelineItem[] = [
		{
			id: 'pick',
			title: '1 · pick something made worse on purpose',
			description: 'an app, a website, a gadget, or custom firmware.',
			icon: 'search'
		},
		{
			id: 'build',
			title: '2 · build an open source version',
			description:
				'people could actually switch to it. hackatime tracks your coding hours, and hardware gets a journal.',
			icon: 'code'
		},
		{
			id: 'ship',
			title: '3 · ship it and turn hours into rolls',
			description:
				'after a review, your hours turn into rolls, and rolls turn into parts and prizes.',
			icon: 'gift'
		}
	];

	const sampleReceiptItems: ReceiptLine[] = [
		{ label: 'hackatime coding', value: '10.0 hrs', note: 'ad-free youtube client' },
		{ label: 'tier 3 multiplier', value: '6.5 rolls/hr' },
		{ label: 'declared ai adjustment', value: '-0.0 hrs', tone: 'deflation' }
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
<main class="sheet ui-theme">
	<Wobble tear={28} jitter={2} radius={6} />

	<div class="topbar">
		<a class="flag" href="https://hackclub.com/">
			<img
				src="https://assets.hackclub.com/flag-orpheus-top.svg"
				width="280"
				height="158"
				alt="hack club"
			/>
		</a>
		<nav class="topnav" aria-label="site navigation">
			<a class="docs-ghost" href="/docs">docs</a>
		</nav>
	</div>

	<section class="hero">
		<div class="hero-head">
			<div>
				<h1>unenshittify</h1>
				<p class="kicker">a hack club ysws</p>
			</div>
			<img
				class="mascot"
				src="/mascot.svg"
				width="300"
				height="300"
				fetchpriority="high"
				alt="a toilet paper roll with a cute face"
			/>
		</div>

		<p class="lede">
			ever felt like the internet
			<span class="lede-line"><mark class="hl">isn't the same</mark> as it used to be?</span>
		</p>
		<p class="sublede">
			apps and gadgets keep getting worse on purpose. build an open source version that doesn't, and
			get rolls for every hour you put in.
		</p>
		<RsvpForm
			where="top"
			answer={form}
			user={data.user}
			alreadyRsvped={data.alreadyRsvped}
			hcaEnabled={data.hcaEnabled}
			hcaUrl={data.hcaUrl}
		/>
		<RsvpVisualizer initialStats={data.rsvpStats} refreshKey={rsvpRefreshKey} />
	</section>

	<hr class="perf" />

	<section class="sec">
		<div class="sec-head-row">
			<h2>made worse on purpose</h2>
			<Sticker tilt={-4} variant="accent" wobble="interact">real examples</Sticker>
		</div>

		<div class="worse-grid">
			{#each worse as thing, i (thing.name)}
				<Card layered paper={true} seed={101 + i * 137} padding="md" wobble="always">
					<div class="worse-top">
						<h3>{thing.name}</h3>
						<div class="worse-tags">
							<Badge size="sm">{thing.when}</Badge>
							<Badge size="sm" variant="accent">{thing.tag}</Badge>
						</div>
					</div>
					<p class="worse-diff">
						<s>
							<span class="sr-only">used to be:</span>
							{thing.was}
							<svg class="strike" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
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
				</Card>
			{/each}
		</div>
		<p class="more">
			you probably use something like this every day. pick one and build the version that doesn't.
		</p>
	</section>

	<hr class="perf" />

	<section class="sec">
		<h2>how it works</h2>
		<div class="how-split">
			<Timeline items={howTimeline} label="how it works" />
			<Receipt
				title="ROLL LEDGER SLIP"
				subtitle="example approved ship"
				ticketId="#UN-042"
				items={sampleReceiptItems}
				totalLabel="PAYOUT"
				totalValue="65 ROLLS"
				stamp="APPROVED"
				stampVariant="approved"
			/>
		</div>
		<p class="more">the full rules are in <a href="/docs">the docs</a>.</p>
	</section>

	<hr class="perf" />

	<section class="sec">
		<div class="sec-head-row">
			<h2>this is hack club</h2>
			<Sticker tilt={3} variant="accent" wobble="interact">outernet, 2023</Sticker>
		</div>
		<div class="photos">
			{#each photos as photo, i (photo.src)}
				<!-- tilted a little either way, like photos pinned to a board -->
				<figure class="photo" style:--tilt="{i % 2 ? 1.2 : -1.2}deg">
					<img
						src={photo.src}
						alt={photo.alt}
						width="1200"
						height="800"
						loading="lazy"
						decoding="async"
					/>
				</figure>
			{/each}
		</div>
		<p class="more">
			teens building things at outernet, a hack club hackathon. unenshittify is online, so you build
			from wherever you are.
		</p>
	</section>

	<hr class="perf" />

	<section class="sec">
		<div class="sec-head-row">
			<h2>faq</h2>
			<a href="/docs#faq">more in the docs →</a>
		</div>
		<Accordion items={faqItems} bind:value={openFaq} wobble="always" />
	</section>

	<hr class="perf" />

	<section id="in" class="sec bottom">
		<Card
			variant="default"
			torn
			tornEdges={['top', 'bottom']}
			tornIntensity={18}
			seed={505}
			paper
			padding="lg"
		>
			<h2>in?</h2>
			<p class="in-copy">rsvp to hear when it starts.</p>
			<RsvpForm
				where="bottom"
				answer={form}
				user={data.user}
				alreadyRsvped={data.alreadyRsvped}
				hcaEnabled={data.hcaEnabled}
				hcaUrl={data.hcaUrl}
			/>
		</Card>
	</section>
</main>

<SiteFooter showMascot showPhotoCredit />

<style>
	.sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		--line: 4px;
		--pad: 22px;
		width: min(740px, 100% - 24px);
		/* starts above the screen, so it looks like it hangs off the roll */
		margin: -16px auto 0;
		padding: 16px 0 40px;
	}

	.topbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 8px var(--pad) 8px;
	}

	.flag {
		transform-origin: top left;
		transition: rotate 0.2s;
	}

	.flag:hover {
		background: none;
		rotate: -6deg;
	}

	.flag img {
		width: 88px;
		height: auto;
	}

	.topnav {
		display: flex;
		align-items: center;
		gap: 14px;
		font-family: var(--font-heading);
		font-size: 0.95rem;
	}

	.topnav a {
		text-decoration: none;
	}

	.topnav .docs-ghost {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 32px;
		padding: 0 12px;
		border: 2px solid transparent;
		border-radius: 10px;
		background: transparent;
		color: var(--ui-ink, var(--color-ink));
		transition:
			background-color 0.14s ease,
			border-color 0.14s ease;
	}

	.topnav .docs-ghost:hover {
		background: var(--ui-surface-muted, #f1e6dc);
		border-color: var(--ui-border-soft, rgba(43, 15, 84, 0.28));
	}


	.hero {
		position: relative;
		padding: 12px var(--pad) 34px;
	}

	.hero-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 16px;
	}

	.mascot {
		width: 96px;
		height: auto;
		flex: none;
		rotate: 6deg;
	}

	h1 {
		font-size: 3rem;
		line-height: 1;
		overflow-wrap: anywhere;
	}

	.kicker {
		margin: 6px 0 0;
		color: var(--ui-muted, var(--color-eyes));
	}

	.lede {
		font-family: var(--font-heading);
		margin-bottom: 12px;
		font-size: clamp(0.95rem, 3.7vw, 1.85rem);
		line-height: 1.3;
		color: var(--ui-ink, var(--color-ink));
	}

	.lede-line {
		display: block;
		white-space: nowrap;
	}

	.hl {
		background: linear-gradient(
			transparent 12%,
			var(--ui-accent, var(--color-blush)) 12% 94%,
			transparent 94%
		);
		color: var(--ui-accent-ink, inherit);
		border-radius: 3px 6px 4px 5px;
		padding: 0 5px;
		margin: 0 -2px;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}

	.sublede {
		margin-bottom: 26px;
		font-size: 1rem;
		line-height: 1.5;
		color: var(--ui-muted, var(--color-eyes));
	}

	.sec {
		padding: 34px var(--pad);
	}

	h2 {
		font-size: 1.85rem;
		line-height: 1.2;
		margin-bottom: 18px;
	}

	.sec-head-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 18px;
	}

	.sec-head-row h2 {
		margin-bottom: 0;
	}

	/* the perforation between two squares, drawn like the pills on the mascot */
	.perf {
		height: 10px;
		border: 0;
		margin: 0 6px;
		background-color: #f1e6dc;
		-webkit-mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
		mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
	}

	:global([data-ui-mode='dark']) .perf {
		background-color: var(--ui-border-soft, #33312e);
	}

	/* made worse on purpose */

	.worse-grid {
		display: grid;
		gap: 14px;
	}

	.worse-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 8px;
	}

	.worse-top h3 {
		font-size: 1.05rem;
		margin: 0;
	}

	.worse-tags {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}

	.worse-diff {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}

	/* the old thing, crossed out by hand */
	s {
		position: relative;
		text-decoration: none;
		white-space: nowrap;
		color: var(--ui-muted, var(--color-eyes));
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
		font-weight: 700;
	}

	.arrow {
		display: inline-block;
		width: 24px;
		height: 12px;
		margin: 0 4px;
		vertical-align: middle;
	}

	.strike path,
	.arrow path {
		fill: none;
		stroke: var(--ui-ink, var(--color-ink));
		stroke-width: 2px;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	/* how it works */

	.how-split {
		display: grid;
		gap: 22px;
		align-items: start;
	}

	.more {
		margin-top: 24px;
	}

	.photos {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
		margin-top: 18px;
	}

	.photo {
		margin: 0;
		rotate: var(--tilt);
		overflow: hidden;
		border: 3px solid var(--ui-ink, #2b0f54);
		border-radius: 10px;
		background: var(--ui-beige, #f1e6dc);
		box-shadow: 4px 4px 0 var(--ui-ink, #2b0f54);
	}

	.photo img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
	}

	/* the bottom of the sheet is torn off, so leave room for the teeth */
	.bottom {
		padding-bottom: 48px;
	}

	.in-copy {
		margin-bottom: 18px;
	}

	@media (min-width: 680px) {
		.sheet {
			--pad: 44px;
		}

		.flag img {
			width: 104px;
		}

		.mascot {
			width: 136px;
		}

		h1 {
			font-size: 4rem;
		}

		.sublede {
			font-size: 1.125rem;
		}

		.how-split {
			grid-template-columns: 1.2fr 0.9fr;
		}
	}

	@media (min-width: 1040px) {
		/* room to spare: the mascot hangs off the edge of the sheet */
		.mascot {
			position: absolute;
			top: 16px;
			right: -124px;
			width: 204px;
		}
	}
</style>
