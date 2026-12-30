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
	import '#ui/tokens.css';
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const description =
		'build an open source version of something that got worse on purpose. a hack club "you ship, we ship" event.';

	// distinct from the 4 bottom showcase cards (FreeTube, RYD, Immich, Openprinter)
	const heroMosaic = [
		{
			src: '/examples/jellyfin.webp',
			alt: 'Jellyfin open source media streaming dashboard',
			label: 'Jellyfin',
			url: 'https://jellyfin.org/',
			fit: 'cover' as const,
			pos: 'top center',
			bg: '#101010',
			tilt: '-1.5deg'
		},
		{
			src: '/examples/ublock.webp',
			alt: 'uBlock Origin blocking ads and trackers on a webpage',
			label: 'uBlock Origin',
			url: 'https://ublockorigin.com/',
			fit: 'cover' as const,
			pos: 'top right',
			bg: '#f5f5f5',
			tilt: '1.2deg'
		},
		{
			src: '/examples/localsend.webp',
			alt: 'LocalSend transferring files directly over local Wi-Fi',
			label: 'LocalSend',
			url: 'https://localsend.org/',
			fit: 'cover' as const,
			pos: 'center',
			bg: '#e8f1fb',
			tilt: '1deg'
		},
		{
			src: '/examples/excalidraw.webp',
			alt: 'Excalidraw open source hand-drawn whiteboard canvas',
			label: 'Excalidraw',
			url: 'https://excalidraw.com/',
			fit: 'cover' as const,
			pos: 'top center',
			bg: '#ffffff',
			tilt: '-1.2deg'
		}
	];

	type Category = 'all' | 'software' | 'extension' | 'hardware';

	const examples = [
		{
			id: 'freetube',
			category: 'software' as const,
			categoryLabel: 'desktop app',
			problemTitle: 'youtube',
			when: 'oct 2023',
			was: 'watch with an ad blocker',
			now: 'allow ads or pay',
			fixName: 'FreeTube',
			fixSummary:
				'an open source desktop player for youtube with no ads, no tracking, and local subscriptions.',
			fixUrl: 'https://freetubeapp.io/',
			fixRepo: 'https://github.com/FreeTubeApp/FreeTube',
			repoLabel: 'github',
			image: '/examples/freetube.webp',
			imageAlt: 'FreeTube desktop player showing a video with no ads',
			imageFit: 'cover' as const,
			imageBg: '#ffffff'
		},
		{
			id: 'ryd',
			category: 'extension' as const,
			categoryLabel: 'browser extension',
			problemTitle: 'youtube dislikes',
			when: 'nov 2021',
			was: 'check if a tutorial works',
			now: 'dislikes hidden',
			fixName: 'Return YouTube Dislike',
			fixSummary:
				'a tiny browser extension that puts the dislike count right back where it used to be.',
			fixUrl: 'https://returnyoutubedislike.com/',
			fixRepo: 'https://github.com/Anarios/return-youtube-dislike',
			repoLabel: 'github',
			image: '/examples/ryd.webp',
			imageAlt: 'YouTube like and dislike count bar restored by Return YouTube Dislike',
			imageFit: 'contain' as const,
			imageBg: '#0f0f0f'
		},
		{
			id: 'immich',
			category: 'software' as const,
			categoryLabel: 'photos / cloud',
			problemTitle: 'snapchat',
			when: 'sep 2025',
			was: 'unlimited memories',
			now: '5gb free, then pay',
			fixName: 'Immich',
			fixSummary:
				'open source photo and video backup you control, with auto-uploads and memories and no storage cap.',
			fixUrl: 'https://immich.app/',
			fixRepo: 'https://github.com/immich-app/immich',
			repoLabel: 'github',
			image: '/examples/immich.webp',
			imageAlt: 'Immich web and mobile photo backup screens',
			imageFit: 'contain' as const,
			imageBg: '#0d0f14'
		},
		{
			id: 'openprinter',
			category: 'hardware' as const,
			categoryLabel: 'hardware',
			problemTitle: 'hp printers',
			when: '2023',
			was: 'any ink cartridge',
			now: 'hp ink only',
			fixName: 'Openprinter',
			fixSummary:
				'a repairable open hardware inkjet printer with refillable cartridges and zero ink DRM.',
			fixUrl: 'https://www.opentools.studio/',
			fixRepo: 'https://github.com/OpenPrinters',
			repoLabel: 'open files',
			image: '/examples/openprinter.webp',
			imageAlt: 'Openprinter open source inkjet printer sitting on a desk with printed sheets',
			imageFit: 'cover' as const,
			imageBg: '#f6f6f6'
		}
	];

	const filters: { id: Category; label: string }[] = [
		{ id: 'all', label: 'all fixes' },
		{ id: 'extension', label: 'browser extensions' },
		{ id: 'software', label: 'apps & web' },
		{ id: 'hardware', label: 'hardware' }
	];

	let activeFilter = $state<Category>('all');
	const filteredExamples = $derived(
		activeFilter === 'all' ? examples : examples.filter((e) => e.category === activeFilter)
	);

	const ideas = [
		{
			tier: 'tiny & mighty',
			time: '1 to 5 hrs',
			tag: 'great first build',
			tilt: -1.2,
			points: [
				'a browser extension that hides shorts, popups, or cookie banners',
				'a clean recipe page that skips the ten-paragraph story',
				'a simple file converter with zero sketchy download buttons'
			]
		},
		{
			tier: 'weekend build',
			time: '5 to 15 hrs',
			tag: 'level up',
			tilt: 0.8,
			points: [
				'an ad-free frontend for a site you check every day',
				'a lightweight notes or habit tracker with no account wall',
				'a clean RSS reader so you pick your own feed'
			]
		},
		{
			tier: 'go wild',
			time: '15+ hrs',
			tag: 'software or hardware',
			tilt: -0.9,
			points: [
				'custom firmware to unlock a locked-down gadget',
				'an open hardware build with repairable, off-the-shelf parts',
				'a self-hosted replacement for a subscription app'
			]
		}
	];

	const steps = [
		{
			num: '01',
			title: 'pick something annoying',
			copy: 'find an app, site, extension, or gadget that got worse on purpose. small fixes count just as much as big ones.'
		},
		{
			num: '02',
			title: 'build it open source',
			copy: 'make a cleaner version people can actually use and tweak. track coding with hackatime, or keep a quick journal for hardware.'
		},
		{
			num: '03',
			title: 'ship for rolls & prizes',
			copy: 'send your project in for a quick review. your hours turn into rolls that you trade in the shop for parts and prizes.'
		}
	];

	const quickFacts = [
		{ big: '6 weeks', small: 'jan 2 to feb 13, 2027' },
		{ big: '13 to 18', small: 'open to all teen makers' },
		{ big: 'solo builds', small: 'code, web, or hardware' },
		{ big: 'hours → rolls', small: 'redeem for parts & prizes' }
	];

	const checklist = [
		'a laptop, tablet, or workbench (no fancy gear needed)',
		'a public repo on github so anyone can inspect and use your fix',
		'hackatime for code, or a simple build log for hardware',
		'curiosity! beginners are completely welcome here'
	];

	const sampleReceiptItems: ReceiptLine[] = [
		{ label: 'coding time', value: '10 hrs', note: 'ad-free video player' },
		{ label: 'rolls per hour', value: '6.5 rolls', note: 'depends on project scope' },
		{ label: 'ai help used', value: 'none', note: 'optional, counts 1/3 if used' }
	];

	// from outernet, a hack club hackathon in 2023. cc by 4.0, credited in the footer
	const photos = [
		{
			src: '/photos/outernet-65.webp',
			alt: 'a big wooden hall full of teens working at long tables',
			caption: 'late-night building at outernet'
		},
		{
			src: '/photos/outernet-61.webp',
			alt: 'someone soldering a tiny circuit board with tweezers',
			caption: 'hardware tables'
		},
		{
			src: '/photos/outernet-50.webp',
			alt: 'two teens coding on laptops at a table by a window',
			caption: 'pairing up on ideas'
		},
		{
			src: '/photos/outernet-110.webp',
			alt: 'everyone at outernet in a group photo in front of a barn',
			caption: 'the whole crew'
		}
	];

	const faqItems: AccordionItem[] = [
		{
			value: 'who',
			title: 'who can join?',
			content:
				"any teen aged 13 to 18! you'll verify your age through hack club auth before you ship."
		},
		{
			value: 'beginner',
			title: "i'm new to coding. can i still join?",
			content:
				"yes! beginners are super welcome. you don't have to build the next linux. a small browser extension, a simple web app, or a neat script that fixes one annoying thing is a great project."
		},
		{
			value: 'rolls',
			title: "what's a ysws and what are rolls?",
			content:
				'ysws means "you ship, we ship": you build a project, share it, and we ship you prizes. rolls are points you earn for every hour you build, which you trade in the shop for parts, tools, and other cool stuff.'
		},
		{
			value: 'when',
			title: 'when does it run?',
			content:
				"jan 2 to feb 13, 2027 (6 weeks). rsvp above and we'll ping you on slack as soon as it starts."
		},
		{
			value: 'ai',
			title: 'can i use ai?',
			content:
				'for code, yep, just tell us when you ship (ai-assisted hours count for a third of your time so things stay fair). hardware designs need to be your own.'
		},
		{
			value: 'solo',
			title: 'can i work with friends?',
			content:
				"projects are solo this time, but you're totally welcome to hang out, bounce ideas around, and help each other in #unenshittify on slack!"
		},
		{
			value: 'old',
			title: 'what about a project i already started?',
			content: 'bring it along! only the new hours you put in after jan 2 will count.'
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
</script>

<svelte:head>
	<title>unenshittify</title>
	<meta name="description" content={description} />
	<meta property="og:title" content="unenshittify" />
	<meta property="og:description" content={description} />
	<meta property="og:image" content="{page.url.origin}/og.png" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<div class="page-wrap ui-theme">
	<!-- the hanging sheet of toilet paper over the pink tiled bathroom wall -->
	<main class="sheet">
		<Wobble tear={28} jitter={1.8} radius={6} seed={19} />

		<header class="topbar">
			<a class="flag" href="https://hackclub.com/">
				<img
					src="https://assets.hackclub.com/flag-standalone.svg"
					width="526"
					height="184"
					alt="hack club"
				/>
			</a>
			<nav class="topnav" aria-label="site navigation">
				<a class="docs-pill" href="/docs">docs ↗</a>
			</nav>
		</header>

		<!-- HERO SQUARE (Split + Real Fix Mosaic) -->
		<section class="square hero">
			<div class="hero-left">
				<p class="eyebrow">a hack club "you ship, we ship" · jan 2 to feb 13, 2027</p>
				<h1>unenshittify</h1>
				<p class="headline">
					build an open source version of something that got
					<mark class="hl">worse on purpose</mark>.
				</p>
				<p class="hero-sub">
					start with a tiny extension or go all-in on hardware. earn rolls for every hour you build
					and trade them for parts and prizes.
				</p>
				<div class="hero-rsvp">
					<RsvpForm
						where="top"
						answer={form}
						user={data.user}
						alreadyRsvped={data.alreadyRsvped}
						hcaEnabled={data.hcaEnabled}
						hcaUrl={data.hcaUrl}
					/>
					<RsvpVisualizer initialStats={data.rsvpStats} refreshKey={rsvpRefreshKey} />
				</div>
			</div>

			<div class="hero-right">
				<div class="hero-mosaic">
					{#each heroMosaic as m (m.label)}
						<figure class="mosaic-tile" style:--tilt={m.tilt}>
							<a
								class="mosaic-img"
								href={m.url}
								target="_blank"
								rel="noreferrer"
								style:background-color={m.bg}
							>
								<img
									src={m.src}
									alt={m.alt}
									width="960"
									height="600"
									style:object-fit={m.fit}
									style:object-position={m.pos}
								/>
							</a>
							<figcaption>{m.label}</figcaption>
						</figure>
					{/each}
				</div>
				<img
					class="hero-seal"
					src="/mascot.svg"
					width="300"
					height="300"
					fetchpriority="high"
					alt="unenshittify toilet paper mascot"
				/>
			</div>
		</section>

		<hr class="perf" />

		<!-- AT-A-GLANCE STRIP -->
		<section class="square facts" aria-label="event quick facts">
			{#each quickFacts as fact (fact.big)}
				<div class="fact">
					<strong>{fact.big}</strong>
					<span>{fact.small}</span>
				</div>
			{/each}
		</section>

		<hr class="perf" />

		<!-- REAL EXAMPLES SHOWCASE -->
		<section id="examples" class="square">
			<div class="sec-head">
				<div>
					<h2>real fixes people actually built</h2>
					<p class="sec-sub">
						before and after, from a weekend browser extension to an entire open source printer.
					</p>
				</div>
				<div class="filter-bar" role="group" aria-label="filter examples">
					{#each filters as f (f.id)}
						<button
							type="button"
							class={['filter-btn', activeFilter === f.id && 'is-active']}
							aria-pressed={activeFilter === f.id}
							onclick={() => (activeFilter = f.id)}
						>
							{f.label}
						</button>
					{/each}
				</div>
			</div>

			<div class="examples-grid">
				{#each filteredExamples as ex, i (ex.id)}
					<article class="ex-card">
						<a
							class="ex-media"
							href={ex.fixUrl}
							target="_blank"
							rel="noreferrer"
							style:background-color={ex.imageBg}
						>
							<img
								src={ex.image}
								alt={ex.imageAlt}
								width="960"
								height="540"
								loading="lazy"
								decoding="async"
								style:object-fit={ex.imageFit}
								style:object-position={ex.id === 'freetube' ? 'top left' : 'center'}
							/>
							<span class="ex-pill">{ex.categoryLabel}</span>
						</a>

						<div class="ex-body">
							<div class="ex-diff-row">
								<span class="ex-problem">{ex.problemTitle}</span>
								<Badge size="sm">{ex.when}</Badge>
							</div>
							<p class="ex-diff">
								<s>{ex.was}</s>
								<span class="ex-arrow" aria-hidden="true">→</span>
								<strong>{ex.now}</strong>
							</p>

							<div class="ex-fix">
								<h3>
									<a href={ex.fixUrl} target="_blank" rel="noreferrer">{ex.fixName}</a>
								</h3>
								<p>{ex.fixSummary}</p>
							</div>

							<div class="ex-actions">
								<a class="btn-chip is-primary" href={ex.fixUrl} target="_blank" rel="noreferrer">
									visit site ↗
								</a>
								<a class="btn-chip" href={ex.fixRepo} target="_blank" rel="noreferrer">
									{ex.repoLabel} ↗
								</a>
							</div>
						</div>
					</article>
				{/each}
			</div>
			<p class="examples-note">
				yours doesn't have to be anywhere near this big! even a tiny browser extension, a simple
				script, or a cleaner single-page tool counts.
			</p>
		</section>

		<hr class="perf" />

		<!-- BEGINNER IDEAS -->
		<section id="ideas" class="square">
			<div class="sec-head sec-head-ideas">
				<div>
					<h2>not sure where to start?</h2>
					<p class="sec-sub">
						yours doesn't have to be huge. pick whatever size feels fun and fits your week.
					</p>
				</div>
				<Sticker tilt={-3} variant="accent" wobble="interact">any skill level</Sticker>
			</div>

			<div class="ideas-grid">
				{#each ideas as idea (idea.tier)}
					<div class="idea-note" style:--tilt="{idea.tilt}deg">
						<span class="tape" aria-hidden="true"></span>
						<div class="idea-head">
							<h3>{idea.tier}</h3>
							<span class="idea-time">{idea.time}</span>
						</div>
						<p class="idea-tag">{idea.tag}</p>
						<ul>
							{#each idea.points as pt (pt)}
								<li>{pt}</li>
							{/each}
						</ul>
					</div>
				{/each}
			</div>
		</section>

		<hr class="perf" />

		<!-- HOW IT WORKS -->
		<section id="how" class="square">
			<div class="sec-head">
				<div>
					<h2>how it works</h2>
					<p class="sec-sub">three simple steps from "ugh, this app sucks" to prizes at your door.</p>
				</div>
			</div>

			<div class="steps-row">
				{#each steps as step, i (step.num)}
					<div class="step-card">
						<span class="step-num">{step.num}</span>
						<h3>{step.title}</h3>
						<p>{step.copy}</p>
						{#if i < steps.length - 1}
							<span class="step-connector" aria-hidden="true">→</span>
						{/if}
					</div>
				{/each}
			</div>

			<div class="how-bottom">
				<div class="checklist-card">
					<h3>what you'll need</h3>
					<ul>
						{#each checklist as item (item)}
							<li>
								<span class="check" aria-hidden="true">✓</span>
								<span>{item}</span>
							</li>
						{/each}
					</ul>
					<p class="checklist-foot">
						want the full breakdown on rules, tiers, and shipping?
						<a href="/docs">read the docs →</a>
					</p>
				</div>

				<div class="receipt-wrap">
					<Receipt
						title="sample roll slip"
						subtitle="a 10-hour weekend project"
						ticketId="#42"
						items={sampleReceiptItems}
						totalLabel="you get"
						totalValue="65 rolls"
						stamp="SHIPPED!"
						stampVariant="approved"
					/>
				</div>
			</div>
		</section>

		<hr class="perf" />

		<!-- COMMUNITY GALLERY -->
		<section class="square">
			<div class="sec-head">
				<div>
					<h2>this is hack club</h2>
					<p class="sec-sub">
						teens building real stuff together. unenshittify is online, so join from your desk (or
						wherever you are).
					</p>
				</div>
				<Sticker tilt={3} variant="accent" wobble="interact">outernet, 2023</Sticker>
			</div>

			<div class="gallery">
				{#each photos as photo, i (photo.src)}
					<figure
						class="polaroid"
						style:--tilt="{i % 2 ? 1.1 : -1.1}deg"
					>
						<span class="polaroid-tape" aria-hidden="true"></span>
						<img
							src={photo.src}
							alt={photo.alt}
							width="1200"
							height="800"
							loading="lazy"
							decoding="async"
						/>
						<figcaption>{photo.caption}</figcaption>
					</figure>
				{/each}
			</div>
		</section>

		<hr class="perf" />

		<!-- FAQ -->
		<section id="faq" class="square faq-split">
			<div class="faq-aside">
				<h2>got questions?</h2>
				<p>
					no dumb questions here. if you're brand new to hack club or ysws events, check out the
					docs or pop into <a href="https://hackclub.slack.com/archives/C0CLFFLE84B">#unenshittify</a>
					on slack.
				</p>
				<a class="btn-chip is-primary" href="/docs#faq">more in the docs →</a>
			</div>
			<div class="faq-list">
				<Accordion items={faqItems} bind:value={openFaq} wobble="always" />
			</div>
		</section>

		<hr class="perf" />

		<!-- BOTTOM CTA -->
		<section id="in" class="square bottom-cta">
			<Card
				variant="default"
				torn
				tornEdges={['top', 'bottom']}
				tornIntensity={18}
				seed={505}
				paper
				padding="lg"
			>
				<div class="cta-inner">
					<div class="cta-copy">
						<h2>ready to fix something?</h2>
						<p>drop your email and we'll ping you the moment unenshittify opens on jan 2.</p>
						<RsvpForm
							where="bottom"
							answer={form}
							user={data.user}
							alreadyRsvped={data.alreadyRsvped}
							hcaEnabled={data.hcaEnabled}
							hcaUrl={data.hcaUrl}
						/>
					</div>
					<img class="cta-mascot" src="/mascot.svg" width="300" height="300" alt="" />
				</div>
			</Card>
		</section>
	</main>

	<SiteFooter showMascot showPhotoCredit />
</div>

<style>
	.page-wrap {
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
	}

	/* --- Main hanging toilet paper sheet --- */
	.sheet {
		position: relative;
		isolation: isolate;
		z-index: 2;
		--pad: 20px;
		width: min(1040px, 100% - 24px);
		/* starts slightly above the viewport so it hangs naturally over the tiles */
		margin: -16px auto 0;
		padding: 16px 0 48px;
	}

	/* --- Topbar --- */
	.topbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 14px var(--pad) 16px;
		border-bottom: 2px dashed var(--ui-border-soft, #d5c6bd);
	}

	.flag {
		transform-origin: center left;
		transition: rotate 0.2s;
	}

	.flag:hover {
		background: none;
		rotate: -5deg;
	}

	.flag img {
		display: block;
		width: 112px;
		height: auto;
	}

	.topnav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 14px;
		font-family: var(--font-heading);
		font-size: 0.92rem;
	}

	.topnav a {
		text-decoration: none;
		padding: 4px 6px;
		border-radius: 7px;
	}

	.topnav a:hover {
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.topnav .docs-pill {
		padding: 5px 12px;
		border: 2px solid var(--ui-border, #2b0f54);
		border-radius: 999px;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		box-shadow: 2px 2px 0 var(--ui-border, #2b0f54);
	}

	.topnav .docs-pill:hover {
		background: var(--ui-accent-hover, #f5aee0);
		transform: translateY(-1px);
	}

	/* --- Square sections & perforations --- */
	.square {
		padding: 36px var(--pad);
		scroll-margin-top: 20px;
	}

	.perf {
		height: 10px;
		border: 0;
		margin: 0 8px;
		background-color: #f1e6dc;
		-webkit-mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
		mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
	}

	:global([data-ui-mode='dark']) .perf {
		background-color: var(--ui-border-soft, #33312e);
	}

	/* --- Hero (Split + Real Fix Mosaic) --- */
	.hero {
		display: grid;
		gap: 32px;
		align-items: center;
		padding-top: 34px;
		padding-bottom: 42px;
	}

	.eyebrow {
		margin: 0 0 10px;
		font-family: var(--font-heading);
		font-size: 0.9rem;
		color: var(--ui-muted, #6b4718);
	}

	h1 {
		font-size: clamp(2.55rem, 7.5vw, 4.4rem);
		line-height: 0.95;
		letter-spacing: -0.01em;
		margin: 0 0 14px;
		overflow-wrap: anywhere;
	}

	.headline {
		max-width: 40ch;
		font-family: var(--font-heading);
		font-size: clamp(1.1rem, 2.3vw, 1.35rem);
		line-height: 1.36;
		margin: 0 0 12px;
		color: var(--ui-ink, #2b0f54);
	}

	.hero-sub {
		max-width: 48ch;
		margin: 0 0 22px;
		font-size: 0.96rem;
		line-height: 1.5;
		color: var(--ui-muted, #6b4718);
	}

	.hl {
		white-space: nowrap;
		background: linear-gradient(
			transparent 14%,
			var(--ui-accent, #ffbfea) 14% 94%,
			transparent 94%
		);
		color: var(--ui-accent-ink, inherit);
		border-radius: 4px 7px 4px 6px;
		padding: 0 6px;
		margin: 0 -2px;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}

	.hero-rsvp {
		max-width: 480px;
	}

	.hero-right {
		position: relative;
		padding-bottom: 12px;
	}

	.hero-mosaic {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}

	.mosaic-tile {
		margin: 0;
		padding: 6px 6px 8px;
		background: var(--ui-surface, #ffffff);
		border: 2.5px solid var(--ui-border, #2b0f54);
		border-radius: 9px;
		box-shadow: 3px 3px 0 var(--ui-border, #2b0f54);
		rotate: var(--tilt);
		transition:
			transform 0.16s ease,
			rotate 0.16s ease;
	}

	.mosaic-tile:hover {
		transform: translateY(-2px);
		rotate: 0deg;
	}

	.mosaic-img {
		display: block;
		aspect-ratio: 16 / 10;
		overflow: hidden;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	.mosaic-img:hover {
		background: none;
	}

	.mosaic-img img {
		display: block;
		width: 100%;
		height: 100%;
	}

	.mosaic-tile figcaption {
		margin-top: 5px;
		text-align: center;
		font-family: var(--font-heading);
		font-size: 0.78rem;
		color: var(--ui-ink, #2b0f54);
	}

	.hero-seal {
		position: absolute;
		bottom: -16px;
		right: -6px;
		width: 72px;
		height: auto;
		rotate: 10deg;
		pointer-events: none;
		filter: drop-shadow(2px 3px 0 rgba(43, 15, 84, 0.25));
	}

	.tape {
		position: absolute;
		top: -12px;
		left: 50%;
		translate: -50% 0;
		width: 72px;
		height: 22px;
		border-radius: 3px;
		background: color-mix(in srgb, var(--ui-accent, #ffbfea) 72%, rgba(255, 255, 255, 0.55));
		border: 1.5px solid color-mix(in srgb, var(--ui-border, #2b0f54) 30%, transparent);
		rotate: -2deg;
	}

	:global([data-ui-mode='dark']) .tape,
	:global([data-ui-mode='dark']) .polaroid-tape {
		background: color-mix(in srgb, var(--ui-accent, #7655f2) 60%, rgba(255, 255, 255, 0.14));
		border-color: color-mix(in srgb, var(--ui-focus-border, #c2b2ff) 40%, transparent);
	}

	/* --- Quick facts strip --- */
	.facts {
		padding-top: 24px;
		padding-bottom: 24px;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
	}

	.fact {
		padding: 14px 16px;
		border-radius: 10px;
		border: 2px dashed var(--ui-border-soft, #d5c6bd);
		background: color-mix(in srgb, var(--ui-surface, #ffffff) 65%, transparent);
		display: grid;
		gap: 2px;
		text-align: center;
	}

	.fact strong {
		font-family: var(--font-heading);
		font-size: 1.2rem;
		font-weight: normal;
		color: var(--ui-ink, #2b0f54);
	}

	.fact span {
		font-size: 0.84rem;
		color: var(--ui-muted, #6b4718);
	}

	/* --- Shared section headers --- */
	.sec-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 14px 20px;
		margin-bottom: 24px;
	}

	h2 {
		font-size: clamp(1.55rem, 4vw, 2.2rem);
		line-height: 1.15;
		margin: 0 0 6px;
	}

	.sec-sub {
		margin: 0;
		max-width: 56ch;
		font-size: 0.96rem;
		color: var(--ui-muted, #6b4718);
	}

	/* --- Filter buttons --- */
	.filter-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.filter-btn {
		cursor: pointer;
		font-family: var(--font-heading);
		font-size: 0.84rem;
		padding: 6px 12px;
		border-radius: 999px;
		border: 2px solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		transition:
			transform 0.12s ease,
			background-color 0.12s ease;
	}

	.filter-btn:hover {
		background: var(--ui-surface-muted, #f1e6dc);
		transform: translateY(-1px);
	}

	.filter-btn.is-active {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		box-shadow: 2px 2px 0 var(--ui-border, #2b0f54);
	}

	/* --- Examples gallery --- */
	.examples-grid {
		display: grid;
		gap: 20px;
	}

	.ex-card {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border: 3px solid var(--ui-border, #2b0f54);
		border-radius: 12px;
		background: var(--ui-surface, #ffffff);
		box-shadow: 5px 5px 0 var(--ui-border, #2b0f54);
	}

	.ex-media {
		position: relative;
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-bottom: 3px solid var(--ui-border, #2b0f54);
	}

	.ex-media:hover {
		background: none;
	}

	.ex-media img {
		display: block;
		width: 100%;
		height: 100%;
		transition: transform 0.25s ease;
	}

	.ex-media:hover img {
		transform: scale(1.03);
	}

	.ex-pill {
		position: absolute;
		top: 10px;
		left: 10px;
		padding: 3px 10px;
		border-radius: 999px;
		border: 2px solid var(--ui-border, #2b0f54);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--font-heading);
		font-size: 0.74rem;
		box-shadow: 2px 2px 0 var(--ui-border, #2b0f54);
	}

	.ex-body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 16px 18px 18px;
	}

	.ex-diff-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.ex-problem {
		font-family: var(--font-heading);
		font-size: 0.9rem;
		color: var(--ui-muted, #6b4718);
	}

	.ex-diff {
		margin: 0;
		padding: 8px 10px;
		border-radius: 8px;
		background: var(--ui-bg, #fff5ed);
		border: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		font-size: 0.86rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.ex-diff s {
		color: var(--ui-muted, #6b4718);
		text-decoration: line-through 2px;
	}

	.ex-arrow {
		color: var(--ui-ink, #2b0f54);
		font-weight: 700;
	}

	.ex-fix h3 {
		margin: 0 0 4px;
		font-size: 1.25rem;
	}

	.ex-fix h3 a {
		text-decoration: none;
	}

	.ex-fix h3 a:hover {
		text-decoration: underline 2px;
	}

	.ex-fix p {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.48;
		color: var(--ui-muted, #6b4718);
	}

	.ex-actions {
		margin-top: auto;
		padding-top: 6px;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.btn-chip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 6px 12px;
		border-radius: 8px;
		border: 2px solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--font-heading);
		font-size: 0.82rem;
		text-decoration: none;
		box-shadow: 2px 2px 0 var(--ui-border, #2b0f54);
		transition:
			transform 0.12s ease,
			background-color 0.12s ease;
	}

	.btn-chip:hover {
		background: var(--ui-surface-muted, #f1e6dc);
		transform: translateY(-1px);
	}

	.btn-chip.is-primary {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
	}

	.btn-chip.is-primary:hover {
		background: var(--ui-accent-hover, #f5aee0);
	}

	.sec-head-ideas {
		margin-bottom: 32px;
	}

	.examples-note {
		margin: 20px 0 0;
		font-size: 0.94rem;
		color: var(--ui-muted, #6b4718);
	}

	/* --- Ideas sticky notes --- */
	.ideas-grid {
		display: grid;
		gap: 22px;
	}

	.idea-note {
		position: relative;
		display: flex;
		flex-direction: column;
		padding: 24px 20px 20px;
		border: 3px solid var(--ui-border, #2b0f54);
		border-radius: 10px;
		background: var(--ui-surface, #ffffff);
		box-shadow: 4px 4px 0 var(--ui-border, #2b0f54);
		rotate: var(--tilt);
		transition:
			transform 0.16s ease,
			rotate 0.16s ease;
	}

	.idea-note:hover {
		transform: translateY(-3px);
		rotate: 0deg;
	}

	.idea-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 4px;
	}

	.idea-head h3 {
		margin: 0;
		font-size: 1.25rem;
	}

	.idea-time {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.78rem;
		font-weight: 700;
		color: var(--ui-muted, #6b4718);
		white-space: nowrap;
	}

	.idea-tag {
		align-self: flex-start;
		margin: 0 0 12px;
		padding: 2px 9px;
		border-radius: 999px;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-size: 0.76rem;
		font-family: var(--font-heading);
	}

	.idea-note ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 9px;
		font-size: 0.9rem;
		line-height: 1.45;
		color: var(--ui-ink, #2b0f54);
	}

	.idea-note li {
		position: relative;
		padding-left: 16px;
	}

	.idea-note li::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0.45em;
		width: 8px;
		height: 8px;
		border-radius: 2px;
		background: var(--ui-accent, #ffbfea);
		border: 1.5px solid var(--ui-border, #2b0f54);
	}

	/* --- How it works --- */
	.steps-row {
		display: grid;
		gap: 18px;
		margin-bottom: 26px;
	}

	.step-card {
		position: relative;
		display: flex;
		flex-direction: column;
		padding: 18px;
		border: 2.5px solid var(--ui-border, #2b0f54);
		border-radius: 10px;
		background: var(--ui-surface, #ffffff);
		box-shadow: 3px 3px 0 var(--ui-border, #2b0f54);
	}

	.step-connector {
		display: none;
	}

	.step-num {
		align-self: flex-start;
		display: inline-grid;
		place-items: center;
		padding: 2px 10px;
		margin-bottom: 10px;
		border-radius: 6px;
		border: 2px solid var(--ui-border, #2b0f54);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-family: var(--font-heading);
		font-size: 0.85rem;
	}

	.step-card h3 {
		margin: 0 0 6px;
		font-size: 1.15rem;
	}

	.step-card p {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.48;
		color: var(--ui-muted, #6b4718);
	}

	.how-bottom {
		display: grid;
		gap: 24px;
		align-items: center;
	}

	.checklist-card {
		padding: 22px;
		border-radius: 12px;
		border: 2.5px dashed var(--ui-border-soft, #d5c6bd);
		background: color-mix(in srgb, var(--ui-surface, #ffffff) 65%, transparent);
	}

	.checklist-card h3 {
		margin: 0 0 12px;
		font-size: 1.25rem;
	}

	.checklist-card ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 10px;
		font-size: 0.94rem;
		line-height: 1.45;
	}

	.checklist-card li {
		display: flex;
		align-items: flex-start;
		gap: 10px;
	}

	.check {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: 6px;
		border: 2px solid var(--ui-border, #2b0f54);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-size: 0.8rem;
		font-weight: 700;
	}

	.checklist-foot {
		margin: 16px 0 0;
		font-size: 0.9rem;
		color: var(--ui-muted, #6b4718);
	}

	.receipt-wrap {
		display: flex;
		justify-content: center;
		rotate: 1.4deg;
	}

	/* --- Outernet gallery --- */
	.gallery {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
	}

	.polaroid {
		position: relative;
		margin: 0;
		padding: 10px 10px 12px;
		border: 3px solid var(--ui-border, #2b0f54);
		border-radius: 10px;
		background: var(--ui-surface, #ffffff);
		box-shadow: 4px 4px 0 var(--ui-border, #2b0f54);
		rotate: var(--tilt);
		transition:
			transform 0.16s ease,
			rotate 0.16s ease;
	}

	.polaroid:hover {
		transform: translateY(-2px);
		rotate: 0deg;
	}

	.polaroid-tape {
		position: absolute;
		top: -10px;
		left: 50%;
		translate: -50% 0;
		width: 60px;
		height: 18px;
		border-radius: 3px;
		background: color-mix(in srgb, var(--ui-accent, #ffbfea) 72%, rgba(255, 255, 255, 0.55));
		border: 1.5px solid color-mix(in srgb, var(--ui-border, #2b0f54) 30%, transparent);
		rotate: 1.5deg;
	}

	.polaroid img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	.polaroid figcaption {
		margin-top: 8px;
		text-align: center;
		font-size: 0.8rem;
		color: var(--ui-muted, #6b4718);
	}

	/* --- FAQ --- */
	.faq-split {
		display: grid;
		gap: 24px;
		align-items: start;
	}

	.faq-aside p {
		margin: 6px 0 16px;
		font-size: 0.94rem;
		line-height: 1.5;
		color: var(--ui-muted, #6b4718);
	}

	/* --- Bottom CTA --- */
	.bottom-cta {
		padding-bottom: 52px;
	}

	.cta-inner {
		display: grid;
		gap: 20px;
		align-items: center;
	}

	.cta-copy h2 {
		margin-bottom: 8px;
	}

	.cta-copy p {
		margin: 0 0 16px;
		color: var(--ui-muted, #6b4718);
	}

	.cta-mascot {
		width: 120px;
		height: auto;
		justify-self: center;
		rotate: -6deg;
	}

	/* --- Responsive --- */
	@media (min-width: 720px) {
		.sheet {
			--pad: 40px;
		}

		.flag img {
			width: 126px;
		}

		.hero {
			grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
			gap: 36px;
			padding-top: 40px;
			padding-bottom: 46px;
		}

		.hero-right {
			padding-bottom: 0;
		}

		.hero-seal {
			bottom: -24px;
			right: -20px;
			width: 82px;
		}

		.facts {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}

		.examples-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 22px;
		}

		.ideas-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.steps-row {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 28px;
		}

		.step-connector {
			position: absolute;
			top: 50%;
			right: -24px;
			translate: 0 -50%;
			z-index: 2;
			display: grid;
			place-items: center;
			width: 20px;
			height: 20px;
			font-family: var(--font-heading);
			font-size: 1rem;
			color: var(--ui-ink, #2b0f54);
		}

		.how-bottom {
			grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
		}

		.gallery {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 20px;
		}

		.faq-split {
			grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.4fr);
			gap: 32px;
		}

		.cta-inner {
			grid-template-columns: minmax(0, 1.4fr) auto;
		}

		.cta-mascot {
			width: 150px;
		}
	}
</style>
