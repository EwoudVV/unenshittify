<script lang="ts">
	import { page } from '$app/state';
	import RealFixCard from '#lib/components/RealFixCard.svelte';
	import RsvpForm from '#lib/components/RsvpForm.svelte';
	import RsvpVisualizer from '#lib/components/RsvpVisualizer.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import WiggleCard from '#lib/components/WiggleCard.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import Accordion, { type AccordionItem } from '#ui/Accordion.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import { motionMs, observeSmoothHeight, prefersReducedMotion } from '#ui/motion.svelte.ts';
	import Receipt, { type ReceiptLine } from '#ui/Receipt.svelte';
	import Sticker from '#ui/Sticker.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import '#ui/tokens.css';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { fly } from 'svelte/transition';
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const description =
		'build an open source version of something that got worse on purpose. a hack club "you ship, we ship" event.';

	// distinct from the 4 bottom showcase cards (FreeTube, RYD, Immich, Ploopy Headphones)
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
			id: 'ploopy',
			category: 'hardware' as const,
			categoryLabel: 'hardware',
			problemTitle: 'wireless headphones',
			when: '2020s',
			was: 'repairable & wired',
			now: 'glued shut, dead battery',
			fixName: 'Ploopy Headphones',
			fixSummary: 'open-source 3D-printed headphones with a repairable RP2040 board and no glue.',
			fixUrl: 'https://ploopy.co/headphones/',
			fixRepo: 'https://github.com/ploopyco/headphones',
			repoLabel: 'open files',
			image: '/examples/ploopy.webp',
			imageAlt: 'Ploopy Headphones open-source 3D-printed red headphones resting on a desk stand',
			imageFit: 'cover' as const,
			imageBg: '#f6f6f6'
		}
	];

	const filterTabs: TabItem[] = [
		{ value: 'all', label: 'all fixes' },
		{ value: 'extension', label: 'browser extensions' },
		{ value: 'software', label: 'apps & web' },
		{ value: 'hardware', label: 'hardware' }
	];

	let activeFilter = $state<string>('all');
	const filteredExamples = $derived(
		activeFilter === 'all' ? examples : examples.filter((e) => e.category === activeFilter)
	);

	let armed = $state<Record<string, boolean>>({});
	let revealed = $state<Record<string, boolean>>({});

	// reactive guarded scroll-reveal attachment: skips reduced-motion & already-visible blocks
	function scrollReveal(key: string, threshold = 0.16) {
		return (el: HTMLElement) => {
			if (typeof IntersectionObserver === 'undefined' || prefersReducedMotion()) {
				return;
			}
			const rect = el.getBoundingClientRect();
			if (rect.top < window.innerHeight * 0.92) {
				return;
			}
			armed[key] = true;
			const io = new IntersectionObserver(
				(entries) => {
					if (entries.some((entry) => entry.isIntersecting)) {
						revealed[key] = true;
						io.disconnect();
					}
				},
				{ threshold }
			);
			io.observe(el);
			return () => io.disconnect();
		};
	}

	const ideas = [
		{
			tier: 'small & simple',
			time: '1 to 5 hrs',
			tag: 'good first build',
			tilt: -1.2,
			points: [
				'a browser extension that hides shorts, popups, or cookie banners',
				'a clean recipe page that skips the ten-paragraph story',
				'a simple file converter with zero sketchy download buttons'
			]
		},
		{
			tier: 'weekend project',
			time: '5 to 15 hrs',
			tag: 'a bit bigger',
			tilt: 0.8,
			points: [
				'an ad-free frontend for a site you check every day',
				'a lightweight notes or habit tracker with no account wall',
				'a clean RSS reader so you pick your own feed'
			]
		},
		{
			tier: 'bigger build',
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
		{ big: 'open source', small: 'build, share & remix' },
		{ big: '13 to 18', small: 'open to all teen makers' },
		{ big: 'solo builds', small: 'code, web, or hardware' },
		{ big: 'hours → rolls', small: 'redeem for parts & prizes' }
	];

	const checklist = [
		'a laptop, tablet, or workbench (no fancy gear needed)',
		'a public repo on github so anyone can inspect and use your fix',
		'hackatime for code, or a simple build log for hardware',
		'no prior experience needed — beginners are welcome here'
	];

	const sampleReceiptItems: ReceiptLine[] = [
		{ label: 'coding time', value: '10 hrs', note: 'ad-free video player' },
		{ label: 'rolls per hour', value: '5 rolls', note: 'depends on project scope' },
		{ label: 'ai help used', value: 'none', note: 'optional, counts 1/3 if used' }
	];

	// from outernet, a hack club hackathon in 2023. cc by 4.0, credited in the footer
	const photos = [
		{
			src: '/photos/outernet-65.webp',
			alt: 'a bright wooden lodge full of teens eating and hanging out at tables',
			caption: 'lunch break in the lodge'
		},
		{
			src: '/photos/outernet-61.webp',
			alt: 'two teens closely soldering a small green circuit board together',
			caption: 'soldering a circuit board'
		},
		{
			src: '/photos/outernet-50.webp',
			alt: 'teens working on laptops and checking a phone around an orange-covered table by a window',
			caption: 'tinkering by the window'
		},
		{
			src: '/photos/outernet-110.webp',
			alt: 'a big group photo of everyone at outernet in front of a wooden cabin',
			caption: 'the outernet group photo'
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
				"we're still locking in the exact dates (6 weeks total). rsvp above and we'll ping you on slack once it opens."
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
			content: 'bring it along! only the new hours you put in after the event starts will count.'
		}
	];

	let openFaq = $state<string>('who');
	let rsvpRefreshKey = $state(0);
	let galleryEl: HTMLDivElement | undefined = $state();
	let activePhoto = $state(0);
	let galleryRaf = 0;

	function syncActivePhoto() {
		if (!galleryEl) return;
		const slides = Array.from(galleryEl.children) as HTMLElement[];
		if (!slides.length) return;
		const center = galleryEl.scrollLeft + galleryEl.clientWidth / 2;
		let closest = 0;
		let best = Infinity;
		for (let i = 0; i < slides.length; i++) {
			const slideCenter = slides[i].offsetLeft + slides[i].offsetWidth / 2;
			const dist = Math.abs(slideCenter - center);
			if (dist < best) {
				best = dist;
				closest = i;
			}
		}
		if (closest !== activePhoto) activePhoto = closest;
	}

	function onGalleryScroll() {
		if (galleryRaf) return;
		galleryRaf = requestAnimationFrame(() => {
			galleryRaf = 0;
			syncActivePhoto();
		});
	}

	function scrollToPhoto(index: number) {
		if (!galleryEl) return;
		const slide = galleryEl.children[index] as HTMLElement | undefined;
		if (!slide) return;
		activePhoto = index;
		const targetLeft = slide.offsetLeft - (galleryEl.clientWidth - slide.offsetWidth) / 2;
		galleryEl.scrollTo({
			left: Math.max(0, targetLeft),
			behavior: prefersReducedMotion() ? 'auto' : 'smooth'
		});
	}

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
				<Button href="/docs" variant="primary" size="sm" wobble="interact">docs ↗</Button>
			</nav>
		</header>

		<!-- HERO SQUARE (Split + Real Fix Mosaic) -->
		<section class="square hero">
			<div class="hero-left">
				<p class="eyebrow">a hack club "you ship, we ship" · dates tbd</p>
				<img
					class="hero-mobile-mascot"
					src="/mascot.svg"
					width="300"
					height="300"
					fetchpriority="high"
					alt="unenshittify toilet paper mascot"
				/>
				<h1>unenshittify</h1>
				<p class="headline">
					build an open source version of something that got
					<mark class="hl">worse on purpose</mark>.
				</p>
				<p class="hero-sub">
					build a small extension or spend a few weeks on hardware. earn rolls for the hours you put
					in and trade them for parts and prizes.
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
					{#each heroMosaic as m, i (m.label)}
						<div class="mosaic-deal" style:--deal="{80 + i * 75}ms">
							<figure class="mosaic-tile" style:--tilt={m.tilt}>
								<Card paper seed={211 + i * 53} padding="sm" wobble="interact" class="tile-card">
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
								</Card>
							</figure>
						</div>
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
		<section
			class={['square facts', armed.facts && 'js-reveal-armed', revealed.facts && 'is-in']}
			aria-label="event quick facts"
			{@attach scrollReveal('facts', 0.2)}
		>
			{#each quickFacts as fact, i (fact.big)}
				<div class="fact" style:--stagger="{i * 60}ms">
					<strong>{fact.big}</strong>
					<span>{fact.small}</span>
				</div>
			{/each}
		</section>

		<hr class="perf" />

		<!-- REAL EXAMPLES SHOWCASE -->
		<section
			id="examples"
			class={['square', armed.examples && 'js-reveal-armed', revealed.examples && 'is-in']}
			{@attach scrollReveal('examples', 0.1)}
		>
			<div class="sec-head">
				<div>
					<h2>real fixes people actually built</h2>
					<p class="sec-sub">
						before and after, from a small browser extension to 3D-printed open hardware headphones.
					</p>
				</div>
				<Tabs
					items={filterTabs}
					bind:value={activeFilter}
					label="filter examples"
					size="sm"
					wobble="interact"
					class="filter-tabs"
				/>
			</div>

			<div
				class="examples-shell"
				{@attach (container) => {
					const inner = container.firstElementChild as HTMLElement | null;
					return inner ? observeSmoothHeight(container, inner, 280) : undefined;
				}}
			>
				<div class="examples-grid">
					{#each filteredExamples as ex, i (ex.id)}
						<div
							class="ex-card-slot"
							animate:flip={{ duration: motionMs(260), easing: cubicOut }}
							in:fly={{ y: 10, duration: motionMs(220), delay: motionMs(i * 45), easing: cubicOut }}
						>
							<RealFixCard example={ex} seed={101 + i * 137} />
						</div>
					{/each}
				</div>
			</div>
			<p class="examples-note">
				yours doesn't have to be anywhere near this big. a small extension, a script, or a
				single-page tool counts.
			</p>
		</section>

		<hr class="perf" />

		<!-- BEGINNER IDEAS -->
		<section
			id="ideas"
			class={['square', armed.ideas && 'js-reveal-armed', revealed.ideas && 'is-in']}
			{@attach scrollReveal('ideas', 0.15)}
		>
			<div class="sec-head sec-head-ideas">
				<div>
					<h2>not sure where to start?</h2>
					<p class="sec-sub">pick whatever size sounds fun and fits your week.</p>
				</div>
				<Sticker tilt={-3} variant="accent" wobble="interact">any skill level</Sticker>
			</div>

			<div class="ideas-grid">
				{#each ideas as idea, i (idea.tier)}
					<div class="idea-slot" style:--stagger="{i * 95}ms">
						<WiggleCard
							seed={313 + i * 97}
							tilt={idea.tilt}
							padding="md"
							tape="pink"
							tapeWidth={70}
							tapeHeight={20}
							tapeTilt={i % 2 ? 2 : -2}
							shadow="4px 4px 0 var(--ui-border, #2b0f54)"
						>
							<div class="idea-head">
								<h3>{idea.tier}</h3>
								<span class="idea-time">{idea.time}</span>
							</div>
							<p class="idea-tag">{idea.tag}</p>
							<ul class="idea-list">
								{#each idea.points as pt (pt)}
									<li>{pt}</li>
								{/each}
							</ul>
						</WiggleCard>
					</div>
				{/each}
			</div>
		</section>

		<hr class="perf" />

		<!-- HOW IT WORKS -->
		<section
			id="how"
			class={['square', armed.how && 'js-reveal-armed', revealed.how && 'is-in']}
			{@attach scrollReveal('how', 0.18)}
		>
			<div class="sec-head">
				<div>
					<h2>how it works</h2>
					<p class="sec-sub">
						three simple steps from "ugh, this app sucks" to prizes at your door.
					</p>
				</div>
			</div>

			<div class="steps-row">
				{#each steps as step, i (step.num)}
					<div class="step-card" style:--stagger="{i * 90}ms">
						<WiggleCard
							seed={421 + i * 71}
							padding="md"
							shadow="3px 3px 0 var(--ui-border, #2b0f54)"
							class="step-wc"
						>
							<span class="step-num">{step.num}</span>
							<h3>{step.title}</h3>
							<p>{step.copy}</p>
						</WiggleCard>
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
						{#each checklist as item, i (item)}
							<li style:--check-delay="{140 + i * 65}ms">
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
					<div class="receipt-print">
						<Receipt
							title="sample roll slip"
							subtitle="a 10-hour weekend project"
							ticketId="#42"
							items={sampleReceiptItems}
							totalLabel="you get"
							totalValue="50 rolls"
							stamp="SHIPPED!"
							stampVariant="approved"
						/>
					</div>
				</div>
			</div>
		</section>

		<hr class="perf" />

		<!-- COMMUNITY GALLERY -->
		<section
			id="gallery"
			class={['square', armed.gallery && 'js-reveal-armed', revealed.gallery && 'is-in']}
			{@attach scrollReveal('gallery', 0.14)}
		>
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

			<div class="gallery-carousel" role="region" aria-roledescription="carousel" aria-label="outernet 2023 photos">
				<div class="gallery" bind:this={galleryEl} onscroll={onGalleryScroll}>
					{#each photos as photo, i (photo.src)}
						<figure
							class="polaroid"
							style:--stagger="{i * 85}ms"
							aria-roledescription="slide"
							aria-label="{i + 1} of {photos.length}"
						>
							<WiggleCard
								seed={511 + i * 67}
								tilt={i % 2 ? 1.1 : -1.1}
								padding="sm"
								tape="pink"
								tapeWidth={60}
								tapeHeight={18}
								tapeTilt={i % 2 ? -1.5 : 1.5}
								shadow="4px 4px 0 var(--ui-border, #2b0f54)"
							>
								<img
									src={photo.src}
									alt={photo.alt}
									width="1200"
									height="800"
									loading="lazy"
									decoding="async"
								/>
								<figcaption>{photo.caption}</figcaption>
							</WiggleCard>
						</figure>
					{/each}
				</div>
				<nav class="gallery-dots" aria-label="choose a photo">
					{#each photos as photo, i (photo.src)}
						<button
							type="button"
							class={['gallery-dot', activePhoto === i && 'is-active']}
							aria-label="photo {i + 1} of {photos.length}: {photo.caption}"
							aria-current={activePhoto === i ? 'true' : undefined}
							onclick={() => scrollToPhoto(i)}
						></button>
					{/each}
				</nav>
			</div>
		</section>

		<hr class="perf" />

		<!-- FAQ -->
		<section
			id="faq"
			class={['square faq-split', armed.faq && 'js-reveal-armed', revealed.faq && 'is-in']}
			{@attach scrollReveal('faq', 0.14)}
		>
			<div class="faq-aside">
				<h2>got questions?</h2>
				<p>
					no dumb questions here. if you're brand new to hack club or ysws events, check out the
					docs or pop into <a href="https://hackclub.slack.com/archives/C0CLFFLE84B">
						#unenshittify
					</a>
					on slack.
				</p>
				<Button href="/docs#faq" variant="primary" size="sm" wobble="interact">
					more in the docs →
				</Button>
			</div>
			<div class="faq-list">
				<Accordion items={faqItems} bind:value={openFaq} wobble="always" />
			</div>
		</section>

		<hr class="perf" />

		<!-- BOTTOM CTA -->
		<section
			id="in"
			class={['square bottom-cta', armed.cta && 'js-reveal-armed', revealed.cta && 'is-in']}
			{@attach scrollReveal('cta', 0.18)}
		>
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
						<p>drop your email and we'll ping you when unenshittify opens.</p>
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
		--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
		--ease-out-quint: cubic-bezier(0.23, 1, 0.32, 1);
		--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
		--ease-stamp: cubic-bezier(0.34, 1.56, 0.64, 1);
		box-sizing: border-box;
		overflow-x: clip;
		color: var(--ui-ink, var(--color-ink));
	}

	/* Clean tactile buttons: smooth color hover + springy scale(0.95) press detent (zero shake) */
	.topnav :global(.ui-btn),
	.faq-aside :global(.ui-btn) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		filter: drop-shadow(2px 2px 0 var(--ui-border, #2b0f54));
		transition:
			transform 300ms ease-out,
			filter 140ms ease-out,
			background-color 150ms ease;
		transition-timing-function: linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1), ease-out, ease;
	}

	.topnav :global(.ui-btn:active:not(:disabled)),
	.faq-aside :global(.ui-btn:active:not(:disabled)) {
		transform: scale(0.95);
		filter: drop-shadow(1px 1px 0 var(--ui-border, #2b0f54));
		transition:
			transform 80ms ease-out,
			filter 80ms ease-out,
			background-color 150ms ease;
	}

	/* --- Main hanging toilet paper sheet --- */
	.sheet {
		position: relative;
		isolation: isolate;
		z-index: 2;
		box-sizing: border-box;
		--pad: 16px;
		width: min(1040px, 100% - 16px);
		/* starts slightly above the viewport so it hangs naturally over the tiles */
		margin: -16px auto 0;
		padding: 16px 0 48px;
	}

	/* --- Topbar --- */
	.topbar {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 12px var(--pad) 14px;
		border-bottom: 2px dashed var(--ui-border-soft, #d5c6bd);
	}

	.flag {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		flex-shrink: 0;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transform-origin: center left;
		transition: transform 180ms ease;
	}

	@media (hover: hover) and (pointer: fine) {
		.flag:hover {
			background: none;
			transform: rotate(-3deg);
		}
	}

	.flag img {
		display: block;
		width: 96px;
		height: auto;
	}

	.topnav {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		flex-shrink: 0;
		gap: 8px 14px;
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: 0.92rem;
	}

	.topnav :global(.ui-btn) {
		min-height: 44px;
		padding-inline: 14px;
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

	/* --- Hero (Split + Real Fix Mosaic) with risograph opening sequence --- */
	.hero {
		display: grid;
		gap: 28px;
		align-items: center;
		padding-top: 28px;
		padding-bottom: 36px;
	}

	.hero-left,
	.hero-right {
		min-width: 0;
	}

	.eyebrow {
		margin: 0 0 10px;
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.88rem;
		color: var(--ui-muted, #6b4718);
		text-wrap: pretty;
		animation: ink-rise 260ms var(--ease-out-expo) backwards;
	}

	h1 {
		font-size: clamp(2rem, 8.8vw, 4.4rem);
		line-height: 0.95;
		letter-spacing: -0.01em;
		margin: 0 0 14px;
		overflow-wrap: break-word;
		text-wrap: balance;
		will-change: transform;
		animation: press-mask 380ms var(--ease-out-expo) 40ms backwards;
	}

	@keyframes press-mask {
		from {
			clip-path: inset(100% 0 0 0);
			transform: translate3d(0, 6px, 0);
		}
		to {
			clip-path: inset(0 0 0 0);
			transform: translate3d(0, 0, 0);
		}
	}

	@keyframes ink-rise {
		from {
			opacity: 0;
			transform: translate3d(0, 6px, 0);
		}
		to {
			opacity: 1;
			transform: translate3d(0, 0, 0);
		}
	}

	.headline {
		max-width: 40ch;
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: clamp(1.1rem, 2.3vw, 1.35rem);
		line-height: 1.36;
		margin: 0 0 12px;
		color: var(--ui-ink, #2b0f54);
		animation: ink-rise 280ms var(--ease-out-expo) 110ms backwards;
	}

	.hero-sub {
		max-width: 48ch;
		margin: 0 0 22px;
		font-size: 0.96rem;
		line-height: 1.5;
		color: var(--ui-muted, #6b4718);
		text-wrap: pretty;
		animation: ink-rise 280ms var(--ease-out-expo) 160ms backwards;
	}

	.hl {
		white-space: normal;
		background: linear-gradient(
			transparent 14%,
			var(--ui-accent, #ffbfea) 14% 94%,
			transparent 94%
		);
		color: var(--ui-accent-ink, inherit);
		border-radius: 4px 7px 4px 6px;
		padding: 0 6px;
		margin: 0 -2px;
		background-repeat: no-repeat;
		background-position: left center;
		background-size: 100% 100%;
		animation: hl-wipe 380ms var(--ease-out-expo) 180ms backwards;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}

	@keyframes hl-wipe {
		from {
			background-size: 0% 100%;
		}
		to {
			background-size: 100% 100%;
		}
	}

	.hero-rsvp {
		max-width: 480px;
		min-width: 0;
		animation: ink-rise 280ms var(--ease-out-expo) 220ms backwards;
	}

	.hero-mobile-mascot {
		display: block;
		width: 76px;
		height: auto;
		margin: 6px 0 4px;
		transform: rotate(-6deg);
		will-change: transform;
		filter: drop-shadow(2px 3px 0 rgba(43, 15, 84, 0.22));
		animation: mobile-mascot-settle 300ms var(--ease-out-expo) 60ms backwards;
		transition: transform 280ms ease-out;
		transition-timing-function: linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1);
	}

	.hero-mobile-mascot:active {
		transform: rotate(-2deg) scale(0.92, 0.89);
		transition: transform 80ms ease-out;
	}

	@keyframes mobile-mascot-settle {
		from {
			opacity: 0;
			transform: scale(0.92) rotate(-10deg);
		}
		to {
			opacity: 1;
			transform: scale(1) rotate(-6deg);
		}
	}

	.hero-right {
		display: none;
		position: relative;
		padding-bottom: 12px;
	}

	.hero-mosaic {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}

	/* Brisk scale(0.95) entrance on mount (never scale(0)), kept separate from hover */
	.mosaic-deal {
		min-width: 0;
		will-change: transform, opacity;
		animation: card-settle 280ms var(--ease-out-expo) var(--deal, 80ms) backwards;
	}

	@keyframes card-settle {
		from {
			opacity: 0;
			transform: scale(0.95) translate3d(0, 8px, 0);
		}
		to {
			opacity: 1;
			transform: scale(1) translate3d(0, 0, 0);
		}
	}

	.mosaic-tile {
		position: relative;
		min-width: 0;
		margin: 0;
		transform: rotate(var(--tilt)) translate3d(0, 0, 0);
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		filter: drop-shadow(3px 3px 0 var(--ui-border, #2b0f54));
		transition:
			transform 320ms ease-out,
			filter 180ms var(--ease-out-expo);
		transition-timing-function: linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1), var(--ease-out-expo);
	}

	@media (hover: hover) and (pointer: fine) {
		.mosaic-tile:hover {
			z-index: 2;
			transform: rotate(calc(var(--tilt) * 0.35)) translate3d(0, 0, 0);
			filter: drop-shadow(6px 6px 0 var(--ui-border, #2b0f54));
		}

		.mosaic-tile:hover .mosaic-img img {
			transform: scale(1.04);
		}
	}

	.mosaic-img img {
		transition: transform 240ms var(--ease-out-expo);
	}

	.mosaic-tile:active {
		transform: rotate(calc(var(--tilt) * 0.35)) scale(0.96, 0.94);
		filter: drop-shadow(1px 1px 0 var(--ui-border, #2b0f54));
		transition:
			transform 80ms ease-out,
			filter 80ms ease-out;
	}

	.mosaic-tile :global(.tile-card .ui-card) {
		padding: 7px 7px 9px;
	}

	.mosaic-tile :global(.tile-card .ui-card-body) {
		display: grid;
		gap: 6px;
		min-width: 0;
	}

	.mosaic-img {
		display: block;
		aspect-ratio: 16 / 10;
		overflow: hidden;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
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
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.8rem;
		color: var(--ui-ink, #2b0f54);
	}

	.hero-seal {
		position: absolute;
		bottom: -14px;
		right: -2px;
		width: 60px;
		height: auto;
		transform: rotate(10deg);
		will-change: transform;
		filter: drop-shadow(2px 3px 0 rgba(43, 15, 84, 0.25));
		transition: transform 200ms var(--ease-out-quint);
		animation: seal-settle 300ms var(--ease-out-expo) 260ms backwards;
	}

	@media (hover: hover) and (pointer: fine) {
		.hero-seal:hover {
			transform: rotate(10deg) scale(1.06);
		}
	}

	@keyframes seal-settle {
		from {
			opacity: 0;
			transform: scale(0.92) rotate(4deg);
		}
		to {
			opacity: 1;
			transform: scale(1) rotate(10deg);
		}
	}

	/* --- Quick facts strip --- */
	.facts {
		padding-top: 22px;
		padding-bottom: 22px;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}

	.fact {
		min-width: 0;
		padding: 12px 10px;
		border-radius: 10px;
		border: 2px dashed var(--ui-border-soft, #d5c6bd);
		background: color-mix(in srgb, var(--ui-surface, #ffffff) 65%, transparent);
		display: grid;
		gap: 2px;
		text-align: center;
		transition:
			border-color 150ms ease,
			background-color 150ms ease;
	}

	@media (hover: hover) and (pointer: fine) {
		.fact:hover {
			border-color: var(--ui-border, #2b0f54);
			background: var(--ui-surface, #ffffff);
		}
	}

	.facts.js-reveal-armed:not(.is-in) .fact {
		opacity: 0;
		transform: scale(0.96);
	}

	.facts.js-reveal-armed.is-in .fact {
		animation: card-settle 240ms var(--ease-out-expo) var(--stagger, 0ms) backwards;
	}

	.fact strong {
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: clamp(1rem, 3.8vw, 1.2rem);
		font-weight: normal;
		color: var(--ui-ink, #2b0f54);
		overflow-wrap: break-word;
	}

	.fact span {
		font-size: 0.82rem;
		color: var(--ui-muted, #6b4718);
		text-wrap: pretty;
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

	.sec-head > div {
		min-width: 0;
	}

	h2 {
		font-size: clamp(1.5rem, 4vw, 2.2rem);
		line-height: 1.15;
		margin: 0 0 6px;
		text-wrap: balance;
	}

	.sec-sub {
		margin: 0;
		max-width: 56ch;
		font-size: 0.96rem;
		color: var(--ui-muted, #6b4718);
		text-wrap: pretty;
	}

	/* --- Filter tab switcher --- */
	:global(.filter-tabs) {
		width: auto;
		flex: none;
		max-width: 100%;
		min-width: 0;
	}

	:global(.filter-tabs .ui-tab-list) {
		max-width: 100%;
		box-sizing: border-box;
		flex-wrap: wrap;
	}

	/* --- Examples gallery --- */
	.examples-shell {
		width: 100%;
		min-width: 0;
	}

	.examples-grid {
		display: grid;
		gap: 20px;
		min-width: 0;
	}

	.ex-card-slot {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.sec-head-ideas {
		margin-bottom: 32px;
	}

	.examples-note {
		margin: 20px 0 0;
		font-size: 0.94rem;
		color: var(--ui-muted, #6b4718);
		text-wrap: pretty;
	}

	/* --- Ideas sticky notes --- */
	.ideas-grid {
		display: grid;
		gap: 22px;
	}

	.idea-slot {
		display: flex;
		min-width: 0;
	}

	#ideas.js-reveal-armed:not(.is-in) .idea-slot {
		opacity: 0;
		transform: scale(0.96);
	}

	#ideas.js-reveal-armed.is-in .idea-slot {
		animation: card-settle 260ms var(--ease-out-expo) var(--stagger, 0ms) backwards;
	}

	.idea-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 4px 8px;
		margin-bottom: 4px;
	}

	.idea-head h3 {
		margin: 0;
		font-size: 1.25rem;
	}

	.idea-time {
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.8rem;
		font-weight: normal;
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
		font-size: 0.78rem;
		font-family: var(--ui-font-body, var(--font-body));
	}

	.idea-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 9px;
		font-size: 0.9rem;
		line-height: 1.45;
		color: var(--ui-ink, #2b0f54);
	}

	.idea-list li {
		position: relative;
		padding-left: 16px;
	}

	.idea-list li::before {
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

	/* --- Real fixes scroll reveal (on shell so tab switches run flip/fly cleanly) --- */
	#examples.js-reveal-armed:not(.is-in) .examples-shell {
		opacity: 0;
	}

	#examples.js-reveal-armed.is-in .examples-shell {
		animation: ink-rise 260ms var(--ease-out-expo) both;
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
		min-width: 0;
	}

	@media (hover: hover) and (pointer: fine) {
		.step-card:hover .step-num {
			background: var(--ui-ink, #2b0f54);
			color: var(--ui-ink-inverse, #fff5ed);
		}

		.step-card:hover .step-connector {
			transform: translateX(3px);
		}
	}

	.step-card :global(.step-wc .wc-body) {
		padding: 18px;
	}

	.step-connector {
		display: none;
		transition: transform 160ms var(--ease-out-expo);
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
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: 0.85rem;
		transition:
			background-color 150ms ease,
			color 150ms ease;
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
		text-wrap: pretty;
	}

	.how-bottom {
		display: grid;
		gap: 24px;
		align-items: center;
	}

	.checklist-card {
		box-sizing: border-box;
		min-width: 0;
		padding: 18px;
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
		font-weight: normal;
	}

	.checklist-foot {
		margin: 16px 0 0;
		font-size: 0.9rem;
		color: var(--ui-muted, #6b4718);
	}

	.receipt-wrap {
		display: flex;
		justify-content: center;
		min-width: 0;
		max-width: 100%;
		transform: rotate(0.6deg);
	}

	.receipt-print {
		display: flex;
		justify-content: center;
		width: 100%;
		max-width: 360px;
		transform-origin: center;
	}

	/* Guarded scroll choreography for #how: crisp thermal-printer unroll + single rubber-stamp settle */
	#how.js-reveal-armed:not(.is-in) .step-card {
		opacity: 0;
		transform: scale(0.96);
	}

	#how.js-reveal-armed.is-in .step-card {
		animation: card-settle 260ms var(--ease-out-expo) var(--stagger, 0ms) backwards;
	}

	#how.js-reveal-armed:not(.is-in) .check {
		opacity: 0;
		transform: scale(0.9);
	}

	#how.js-reveal-armed.is-in .check {
		animation: check-pop 200ms var(--ease-out-expo) var(--check-delay, 140ms) backwards;
	}

	@keyframes check-pop {
		from {
			opacity: 0;
			transform: scale(0.9);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	#how.js-reveal-armed:not(.is-in) .receipt-print {
		clip-path: inset(0 0 100% 0);
	}

	#how.js-reveal-armed.is-in .receipt-print {
		animation: receipt-unroll 460ms var(--ease-out-expo) 100ms backwards;
	}

	@keyframes receipt-unroll {
		from {
			clip-path: inset(0 0 100% 0);
		}
		to {
			clip-path: inset(0 0 0% 0);
		}
	}

	#how.js-reveal-armed:not(.is-in) .receipt-wrap :global(.ui-receipt-stamp) {
		opacity: 0;
		transform: scale(1.24) rotate(-9deg);
	}

	#how.js-reveal-armed.is-in .receipt-wrap :global(.ui-receipt-stamp) {
		animation: stamp-slam 240ms var(--ease-stamp) 480ms backwards;
	}

	@keyframes stamp-slam {
		0% {
			opacity: 0;
			transform: scale(1.24) rotate(-9deg);
		}
		100% {
			opacity: 1;
			transform: scale(1) rotate(-4deg);
		}
	}

	/* --- Outernet gallery (horizontal swipe carousel on mobile, 2x2 grid on desktop) --- */
	.gallery-carousel {
		min-width: 0;
	}

	.gallery {
		position: relative;
		display: flex;
		gap: 14px;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		scroll-padding-inline: var(--pad);
		margin-inline: calc(var(--pad) * -1);
		padding: 14px var(--pad) 12px;
		touch-action: manipulation;
		scrollbar-width: none;
		-webkit-overflow-scrolling: touch;
	}

	.gallery::-webkit-scrollbar {
		display: none;
	}

	@media (prefers-reduced-motion: no-preference) {
		.gallery {
			scroll-behavior: smooth;
		}
	}

	.polaroid {
		position: relative;
		margin: 0;
		flex: 0 0 80%;
		max-width: 310px;
		scroll-snap-align: center;
		scroll-snap-stop: always;
		min-width: 0;
	}

	.gallery-dots {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		margin-top: 6px;
	}

	.gallery-dot {
		position: relative;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 0;
		background: transparent;
		display: inline-grid;
		place-items: center;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	.gallery-dot::before {
		content: '';
		width: 8px;
		height: 8px;
		border-radius: 999px;
		border: 1.5px solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		transition:
			width 200ms var(--ease-out-expo),
			background-color 150ms ease;
	}

	.gallery-dot.is-active::before {
		width: 20px;
		background: var(--ui-accent, #ffbfea);
	}

	.gallery-dot:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: -2px;
		border-radius: 6px;
	}

	#gallery.js-reveal-armed:not(.is-in) .polaroid {
		opacity: 0;
		transform: scale(0.96);
	}

	#gallery.js-reveal-armed.is-in .polaroid {
		animation: card-settle 260ms var(--ease-out-expo) var(--stagger, 0ms) backwards;
	}

	.polaroid img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		transition: filter 180ms ease;
	}

	@media (hover: hover) and (pointer: fine) {
		.polaroid:hover img {
			filter: saturate(1.08) contrast(1.03);
		}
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

	.faq-aside,
	.faq-list {
		min-width: 0;
	}

	.faq-list :global(.ui-acc-trigger) {
		min-height: 48px;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 240ms ease-out;
		transition-timing-function: linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1);
	}

	.faq-list :global(.ui-acc-trigger:active:not(:disabled)) {
		transform: scale(0.99);
		transition: transform 70ms ease-out;
	}

	#faq.js-reveal-armed:not(.is-in) .faq-aside,
	#faq.js-reveal-armed:not(.is-in) .faq-list {
		opacity: 0;
	}

	#faq.js-reveal-armed.is-in .faq-aside {
		animation: ink-rise 260ms var(--ease-out-expo) both;
	}

	#faq.js-reveal-armed.is-in .faq-list {
		animation: ink-rise 260ms var(--ease-out-expo) 60ms both;
	}

	.faq-aside p {
		margin: 6px 0 16px;
		font-size: 0.94rem;
		line-height: 1.5;
		color: var(--ui-muted, #6b4718);
		text-wrap: pretty;
	}

	/* --- Bottom CTA --- */
	.bottom-cta {
		padding-bottom: 52px;
	}

	#in.js-reveal-armed:not(.is-in) {
		opacity: 0;
		transform: scale(0.97);
	}

	#in.js-reveal-armed.is-in {
		animation: card-settle 280ms var(--ease-out-expo) both;
	}

	.cta-inner {
		display: grid;
		gap: 20px;
		align-items: center;
	}

	.cta-copy {
		min-width: 0;
	}

	.cta-copy h2 {
		margin-bottom: 8px;
	}

	.cta-copy p {
		margin: 0 0 16px;
		color: var(--ui-muted, #6b4718);
		text-wrap: pretty;
	}

	.cta-mascot {
		width: 120px;
		height: auto;
		justify-self: center;
		transform: rotate(-6deg);
		transition: transform 200ms var(--ease-out-quint);
	}

	@media (hover: hover) and (pointer: fine) {
		.cta-mascot:hover {
			transform: rotate(-6deg) scale(1.05);
		}
	}

	@media (max-width: 480px) {
		.sec-head {
			align-items: stretch;
		}

		.faq-list :global(.ui-acc-trigger) {
			padding: 13px 14px;
		}

		.faq-list :global(.ui-acc-title) {
			font-size: 1.02rem;
		}

		.bottom-cta :global(.ui-card.ui-card-pad-lg) {
			padding-inline: 16px;
		}
	}

	@media (max-width: 719px) {
		:global(.filter-tabs) {
			width: 100%;
		}

		:global(.filter-tabs .ui-tab-list) {
			width: 100%;
			flex-wrap: wrap;
		}
	}

	@media (pointer: coarse) {
		:global(.filter-tabs .ui-tab-btn) {
			min-height: 44px;
			height: auto;
			padding: 8px 12px;
		}

		.faq-aside :global(.ui-btn) {
			min-height: 44px;
		}

		.gallery-dot {
			width: 36px;
			height: 36px;
		}
	}

	:global([data-ui-motion='reduced']) .eyebrow,
	:global([data-ui-motion='reduced']) h1,
	:global([data-ui-motion='reduced']) .headline,
	:global([data-ui-motion='reduced']) .hero-sub,
	:global([data-ui-motion='reduced']) .hl,
	:global([data-ui-motion='reduced']) .hero-rsvp,
	:global([data-ui-motion='reduced']) .mosaic-deal,
	:global([data-ui-motion='reduced']) .hero-mobile-mascot,
	:global([data-ui-motion='reduced']) .hero-seal,
	:global([data-ui-motion='reduced']) .fact,
	:global([data-ui-motion='reduced']) .idea-slot,
	:global([data-ui-motion='reduced']) .examples-shell,
	:global([data-ui-motion='reduced']) .step-card,
	:global([data-ui-motion='reduced']) .check,
	:global([data-ui-motion='reduced']) .receipt-print,
	:global([data-ui-motion='reduced']) .receipt-wrap :global(.ui-receipt-stamp),
	:global([data-ui-motion='reduced']) .polaroid,
	:global([data-ui-motion='reduced']) .faq-aside,
	:global([data-ui-motion='reduced']) .faq-list,
	:global([data-ui-motion='reduced']) #in {
		animation: none;
		transition: none;
	}

	:global([data-ui-motion='reduced']) .topnav :global(.ui-btn),
	:global([data-ui-motion='reduced']) .faq-aside :global(.ui-btn),
	:global([data-ui-motion='reduced']) .faq-list :global(.ui-acc-trigger),
	:global([data-ui-motion='reduced']) .flag,
	:global([data-ui-motion='reduced']) .mosaic-tile,
	:global([data-ui-motion='reduced']) .mosaic-img img,
	:global([data-ui-motion='reduced']) .step-connector,
	:global([data-ui-motion='reduced']) .step-num,
	:global([data-ui-motion='reduced']) .gallery-dot::before,
	:global([data-ui-motion='reduced']) .polaroid img,
	:global([data-ui-motion='reduced']) .cta-mascot {
		transition: none;
	}

	:global([data-ui-motion='reduced']) .gallery {
		scroll-behavior: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.eyebrow,
		h1,
		.headline,
		.hero-sub,
		.hl,
		.hero-rsvp,
		.mosaic-deal,
		.hero-mobile-mascot,
		.hero-seal,
		.fact,
		.idea-slot,
		.examples-shell,
		.step-card,
		.check,
		.receipt-print,
		.receipt-wrap :global(.ui-receipt-stamp),
		.polaroid,
		.faq-aside,
		.faq-list,
		#in {
			animation: none;
			transition: none;
		}
		.topnav :global(.ui-btn),
		.faq-aside :global(.ui-btn),
		.faq-list :global(.ui-acc-trigger),
		.flag,
		.mosaic-tile,
		.mosaic-img img,
		.step-connector,
		.step-num,
		.gallery-dot::before,
		.polaroid img,
		.cta-mascot {
			transition: none;
		}
	}

	/* --- Responsive --- */
	@media (min-width: 480px) {
		.sheet {
			--pad: 20px;
			width: min(1040px, 100% - 24px);
		}

		.topbar {
			padding: 14px var(--pad) 16px;
		}

		.flag img {
			width: 112px;
		}

		.hero-mosaic {
			gap: 12px;
		}

		.facts {
			gap: 14px;
		}

		.fact {
			padding: 14px 16px;
		}

		.checklist-card {
			padding: 22px;
		}
	}

	@media (min-width: 720px) and (pointer: fine) {
		.topnav :global(.ui-btn) {
			min-height: 34px;
			padding-inline: 12px;
		}
	}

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

		.hero-mobile-mascot {
			display: none;
		}

		.hero-right {
			display: block;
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
			font-family: var(--ui-font-heading, var(--font-heading));
			font-size: 1rem;
			color: var(--ui-ink, #2b0f54);
		}

		.how-bottom {
			grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
		}

		.receipt-wrap {
			transform: rotate(1.4deg);
		}

		.gallery {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 20px;
			overflow: visible;
			margin-inline: 0;
			padding: 0;
			scroll-snap-type: none;
		}

		.polaroid {
			flex: none;
			max-width: none;
			scroll-snap-align: none;
			scroll-snap-stop: normal;
		}

		.gallery-dots {
			display: none;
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
