<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import { animateElementHeight, motionMs, rollNavState } from '#ui/motion.svelte.ts';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let sheetBodyEl = $state<HTMLDivElement | undefined>(undefined);
	let sheetBodyInnerEl = $state<HTMLDivElement | undefined>(undefined);
	let isSheetRolling = $state(false);

	beforeNavigate(({ to }) => {
		if (!to || to.url.pathname.startsWith('/docs') || to.url.pathname === '/' || to.url.pathname.startsWith('/ui')) {
			return;
		}
		if (motionMs(420) <= 0 || !sheetBodyEl) return;
		rollNavState.pendingSheetHeight = Math.round(sheetBodyEl.getBoundingClientRect().height);
	});

	function trackCrossLayoutRoll(el: HTMLElement) {
		const fromH = rollNavState.pendingSheetHeight;
		rollNavState.pendingSheetHeight = null;
		const dur = motionMs(420);
		if (fromH === null || dur <= 0 || !sheetBodyInnerEl) return;
		isSheetRolling = true;
		return animateElementHeight(
			el,
			sheetBodyInnerEl,
			fromH,
			() => {
				isSheetRolling = false;
			},
			dur
		);
	}

	let activeTab = $state('about');
	let isDesktop = $state(true);
	let hashReady = $state(false);
	let introEl: HTMLDivElement | undefined = $state();
	let panelsEl: HTMLDivElement | undefined = $state();
	let panelsInnerEl: HTMLDivElement | undefined = $state();
	let rollCancel: (() => void) | undefined;
	let shownTab: string | undefined;
	let pendingScroll: string | null = null;
	// assumes support on the server, corrected onMount: without it every section is shown at once
	let supportsUntilFound = $state(true);

	const sectionIds = $derived(new Set(data.sections.map((s) => s.id)));
	const tabItems = $derived<TabItem[]>(
		data.sections.map((s) => ({
			value: s.id,
			label: `${s.num}. ${s.title.toLowerCase()}`
		}))
	);
	const resolvedTab = $derived(
		sectionIds.has(activeTab) ? activeTab : (data.sections[0]?.id ?? 'about')
	);
	const allSections = $derived(!supportsUntilFound);

	function handleBeforeMatch(id: string) {
		if (allSections || !sectionIds.has(id)) return;
		rollCancel?.();
		rollCancel = undefined;
		leavingTab = null;
		animating = false;
		shownTab = id;
		displayTab = id;
		activeTab = id;
		setHash(id);
	}

	function setHash(id: string) {
		if (typeof window === 'undefined' || window.location.hash === `#${id}`) return;
		// replaceState doesn't fire hashchange, so this can't feed back into the listeners below
		history.replaceState(null, '', `#${id}`);
	}

	function scrollToSection(id: string) {
		if (typeof document === 'undefined') return;
		requestAnimationFrame(() =>
			document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
		);
	}

	// the section that is actually on the sheet. it lags activeTab while the swap animates, so
	// the old section stays readable while the sheet rolls to the new one's height
	let displayTab = $state('about');
	let leavingTab: string | null = $state(null);
	let animating = $state(false);

	function selectSection(id: string, { scroll = true }: { scroll?: boolean } = {}) {
		if (!sectionIds.has(id)) return;
		if (scroll) pendingScroll = id;
		activeTab = id;
		setHash(id);
	}

	// roll a container from one explicit height to another with the web animations api: unlike a
	// css height transition it animates between the given values no matter when layout happens.
	// returns a cancel function
	function rollHeight(
		container: HTMLElement,
		from: number,
		to: number,
		durationMs: number,
		onDone: () => void
	): () => void {
		if (durationMs <= 0 || Math.abs(to - from) < 2) {
			onDone();
			return () => {};
		}
		const animation = container.animate(
			[{ height: `${from}px` }, { height: `${to}px` }],
			{ duration: durationMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
		);
		// hold the final height while the animation runs, so content is clipped to the roll
		container.style.overflow = 'hidden';
		const finish = () => {
			container.style.overflow = '';
			onDone();
		};
		animation.onfinish = finish;
		animation.oncancel = () => {
			container.style.overflow = '';
		};
		return () => {
			animation.onfinish = null;
			animation.cancel();
		};
	}

	function swapSection(from: string, to: string, scrollTarget: string | null) {
		if (!panelsInnerEl || motionMs(300) <= 0) {
			displayTab = to;
			if (scrollTarget) scrollToSection(scrollTarget);
			return;
		}
		rollCancel?.();
		animating = true;
		const container = panelsInnerEl;
		const fromHeight = Math.round(container.getBoundingClientRect().height);

		// measure the new section offscreen first, so the target height is known before any
		// dom swap: that lets the roll start in the same frame, from the exact current height.
		// only the target section is visible in the clone, or we would measure every section
		const width = container.getBoundingClientRect().width;
		const probe = document.createElement('div');
		probe.style.cssText = `position:absolute;visibility:hidden;left:-9999px;top:0;width:${width}px;`;
		const clone = container.cloneNode(true) as HTMLElement;
		clone.style.height = '';
		for (const el of clone.querySelectorAll<HTMLElement>('section[id]')) {
			const isTarget = el.id === to;
			el.classList.remove('is-leaving');
			if (isTarget) el.removeAttribute('hidden');
			else el.setAttribute('hidden', '');
		}
		// no duplicated ids in the document, even for a moment
		for (const el of clone.querySelectorAll<HTMLElement>('[id]')) el.removeAttribute('id');
		probe.appendChild(clone);
		document.body.appendChild(probe);
		const toHeight = Math.ceil(clone.getBoundingClientRect().height);
		probe.remove();

		leavingTab = from;
		displayTab = to;
		// start the transition on the very next frame, after the dom has the new section
		rollCancel = rollHeight(container, fromHeight, toHeight, motionMs(320), () => {
			leavingTab = null;
			animating = false;
			if (scrollTarget) scrollToSection(scrollTarget);
		});
	}

	// any change of the shown section (sidebar click or drag, pager, in-page links) starts a swap
	$effect.pre(() => {
		const current = resolvedTab;
		if (shownTab === undefined) {
			shownTab = current;
			displayTab = current;
			return;
		}
		if (current === shownTab) return;
		const from = shownTab;
		shownTab = current;
		const scrollTarget = pendingScroll;
		pendingScroll = null;
		if (allSections) {
			displayTab = current;
			if (scrollTarget) scrollToSection(scrollTarget);
			return;
		}
		swapSection(from, current, scrollTarget);
	});

	function attachHashLinks(container: HTMLElement | undefined) {
		if (!container) return;
		const onClick = (e: MouseEvent) => {
			const anchor = (e.target as HTMLElement | null)?.closest('a');
			if (!anchor) return;
			const href = anchor.getAttribute('href');
			if (!href || !href.startsWith('#')) return;
			const targetId = href.slice(1);
			if (!sectionIds.has(targetId)) return;
			e.preventDefault();
			selectSection(targetId, { scroll: true });
		};
		container.addEventListener('click', onClick);
		return () => container.removeEventListener('click', onClick);
	}

	onMount(() => {
		// hidden="until-found" is only implemented in chromium; elsewhere every section is shown
		supportsUntilFound = 'onbeforematch' in HTMLElement.prototype;

		const mq = window.matchMedia('(min-width: 840px)');
		isDesktop = mq.matches;
		const onMediaChange = (e: MediaQueryListEvent) => {
			isDesktop = e.matches;
		};
		mq.addEventListener('change', onMediaChange);

		const syncFromHash = (scroll: boolean) => {
			const id = window.location.hash.slice(1);
			if (id && sectionIds.has(id)) {
				activeTab = id;
				// an in-page link may already have scrolled natively; only follow it ourselves when
				// it came from outside the page (or from a hashchange)
				if (scroll && !supportsUntilFound) {
					scrollToSection(id);
				}
			}
		};

		syncFromHash(Boolean(window.location.hash));
		hashReady = true;

		const onHashChange = () => syncFromHash(true);
		window.addEventListener('hashchange', onHashChange);

		// in all-sections mode the sidebar is a table of contents: highlight whichever section
		// currently sits in the band just below the top of the viewport, and keep the hash with it
		let observer: IntersectionObserver | undefined;
		if (allSections && panelsEl && typeof IntersectionObserver !== 'undefined') {
			const visible = new Set<string>();
			observer = new IntersectionObserver(
				(entries) => {
					for (const entry of entries) {
						const id = entry.target.id;
						if (entry.isIntersecting) visible.add(id);
						else visible.delete(id);
					}
					const current = data.sections.find((s) => visible.has(s.id));
					if (current && current.id !== activeTab) {
						activeTab = current.id;
						setHash(current.id);
					}
				},
				// a band just under the top edge: short sections always cross it, and the sticky
				// sidebar on the left never counts because it is excluded by the root margin
				{ rootMargin: '-20px 0px -60% 0px', threshold: 0 }
			);
			for (const section of data.sections) {
				const el = document.getElementById(section.id);
				if (el) observer.observe(el);
			}
		}

		return () => {
			mq.removeEventListener('change', onMediaChange);
			window.removeEventListener('hashchange', onHashChange);
			rollCancel?.();
			observer?.disconnect();
		};
	});

	$effect(() => {
		if (!hashReady || typeof window === 'undefined') return;
		// in all-sections mode the scroll-spy owns the hash, so the active tab doesn't rewrite it
		if (allSections) return;
		const expected = `#${activeTab}`;
		if (window.location.hash !== expected) {
			history.replaceState(null, '', expected);
		}
	});

	$effect(() => attachHashLinks(introEl));
	$effect(() => attachHashLinks(panelsEl));
</script>

<svelte:head>
	<title>docs · unenshittify</title>
	<meta
		name="description"
		content="the rules, ai policy, hours, shipping and rolls for unenshittify, a hack club ysws."
	/>
</svelte:head>

<!-- the docs are on the same hanging toilet paper sheet, with a sticky section sidebar -->
<div class="docs-stage" class:has-sidebar-gutter={data.signedIn}>
	<main class="sheet ui-theme">
		<Wobble tear={28} jitter={2} radius={6} />

		<div
			bind:this={sheetBodyEl}
			class="sheet-body"
			class:is-rolling={isSheetRolling}
			{@attach (el) => trackCrossLayoutRoll(el)}
		>
			<div
				bind:this={sheetBodyInnerEl}
				class="sheet-body-inner"
				in:fade={{ duration: motionMs(200), delay: motionMs(40), easing: cubicOut }}
			>
				{#if !data.signedIn}
					<div class="topbar">
						<nav class="topnav" aria-label="site navigation">
							<a href="/#in">rsvp</a>
						</nav>
					</div>
				{/if}

		<header class="docs-head">
			<div class="head-copy">
				<div class="title-row">
					<h1>docs</h1>
					<Badge size="sm" variant="accent">{data.sections.length} sections</Badge>
				</div>
				<div class="intro" bind:this={introEl}>{@html data.intro}</div>
			</div>
			<img
				class="mascot"
				src="/mascot.svg"
				width="300"
				height="300"
				alt="a toilet paper roll with a cute face"
			/>
		</header>

		<hr class="perf" />

		<div class="docs-body">
			<aside class="docs-sidebar" aria-label="sections">
				<p class="sidebar-label">{allSections ? 'jump to' : 'on this roll'}</p>
				<Tabs
					orientation={isDesktop ? 'vertical' : 'horizontal'}
					size="md"
					fullWidth={isDesktop}
					wobble="always"
					bind:value={activeTab}
					items={tabItems}
					label={allSections ? 'table of contents' : 'documentation sections'}
				/>
				<p class="sidebar-help">
					stuck? ask in
					<a href="https://hackclub.slack.com/archives/C0CP0037TEX">#unenshittify-help</a>.
				</p>
			</aside>

			<div
				class="docs-panels"
				class:all-sections={allSections}
				class:is-rolling={animating}
				bind:this={panelsEl}
			>
				<div class="docs-panels-inner" bind:this={panelsInnerEl}>
				{#each data.sections as section, i (section.id)}
					{@const isActive = section.id === displayTab}
					{@const isLeaving = section.id === leavingTab}
					{@const prevSection = i > 0 ? data.sections[i - 1] : null}
					{@const nextSection = i < data.sections.length - 1 ? data.sections[i + 1] : null}
					<section
						class="docs-panel"
						class:is-active={isActive && !allSections}
						class:is-leaving={isLeaving}
						id={section.id}
						hidden={isActive || isLeaving || allSections ? undefined : 'until-found'}
						onbeforematch={() => handleBeforeMatch(section.id)}
					>
						<Card paper={true} seed={101 + section.num * 97} padding="lg" wobble="always">
							<div class="sec-head">
								<div class="sec-title">
									<span class="num"><Wobble radius={99} />{section.num}</span>
									<h2>{section.title.toLowerCase()}</h2>
								</div>
								<Badge size="sm">{section.num} / {data.sections.length}</Badge>
							</div>

							{#if section.photo}
								<figure class="sec-photo">
									<img
										src={section.photo.src}
										alt={section.photo.alt}
										width="1200"
										height="800"
										loading="lazy"
										decoding="async"
									/>
									<figcaption>
										at outernet, a hack club hackathon. photo: hack club,
										<a href="https://creativecommons.org/licenses/by/4.0/">cc by 4.0</a>
									</figcaption>
								</figure>
							{/if}

							<div class="prose" in:fade={{ duration: motionMs(160), easing: cubicOut }}>
								{@html section.html}
							</div>

							<hr class="perf inner-perf" />

							<nav class="pager" aria-label="section pagination">
								<div class="pager-slot">
									{#if prevSection}
										<Button
											variant="outline"
											size="md"
											wobble="interact"
											onclick={() => selectSection(prevSection.id)}
										>
											← {prevSection.num}. {prevSection.title.toLowerCase()}
										</Button>
									{/if}
								</div>
								<div class="pager-slot pager-right">
									{#if nextSection}
										<Button
											variant="primary"
											size="md"
											wobble="interact"
											onclick={() => selectSection(nextSection.id)}
										>
											{nextSection.num}. {nextSection.title.toLowerCase()} →
										</Button>
									{:else}
										<Button
											variant="primary"
											size="md"
											wobble="interact"
											onclick={() => void goto('/#in')}
										>
											rsvp / get started →
										</Button>
									{/if}
								</div>
							</nav>
						</Card>
					</section>
				{/each}
				</div>
			</div>
		</div>
	</div>
	</div>
</main>
</div>

<SiteFooter showMascot homeLink={!data.signedIn} />

<style>
	.sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		--line: 4px;
		--pad: 20px;
		width: min(980px, 100% - 24px);
		margin: -16px auto 0;
		padding: 16px 0 48px;
	}

	.sheet-body,
	.sheet-body-inner {
		min-width: 0;
	}

	.sheet-body.is-rolling {
		overflow: hidden;
	}

	.topbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 12px;
		padding: 12px var(--pad) 8px;
	}

	.topnav {
		display: flex;
		align-items: center;
		gap: 10px;
		font-family: var(--font-heading);
		font-size: 0.88rem;
	}

	.topnav a {
		text-decoration: none;
	}


	.docs-head {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 18px var(--pad) 28px;
	}

	.head-copy {
		max-width: 620px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		margin-bottom: 12px;
	}

	h1 {
		font-size: 3rem;
		line-height: 1;
	}

	.intro {
		color: var(--ui-muted, var(--color-eyes));
		font-size: 1.08rem;
	}

	.mascot {
		width: 88px;
		height: auto;
		flex: none;
		rotate: 6deg;
	}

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

	.docs-body {
		display: grid;
		gap: 20px;
		padding: 26px var(--pad) 16px;
	}

	.docs-sidebar {
		display: grid;
		gap: 10px;
	}

	.sidebar-label {
		font-family: var(--font-heading);
		font-size: 0.92rem;
		color: var(--ui-muted, var(--color-eyes));
		padding-left: 2px;
	}

	.sidebar-help {
		font-size: 0.88rem;
		color: var(--ui-muted, var(--color-eyes));
		padding: 2px 4px 0;
	}

	.docs-panels {
		min-width: 0;
	}

	.docs-panels-inner {
		min-width: 0;
	}

	/* while the sheet rolls between sections, the outgoing content must not spill out */
	.docs-panels.is-rolling {
		overflow: hidden;
	}

	/* the old section fades out in place on top, while the sheet rolls to the new height */
	.docs-panels-inner {
		position: relative;
	}

	.docs-panel.is-leaving {
		position: absolute;
		inset: 0 0 auto 0;
		z-index: 1;
		pointer-events: none;
		opacity: 0;
		transition: opacity 220ms ease-out;
	}

	.docs-panel.is-active .prose {
		animation: docs-fade-in 220ms ease-out;
	}

	@keyframes docs-fade-in {
		from {
			opacity: 0;
			translate: 0 6px;
		}
		to {
			opacity: 1;
			translate: 0 0;
		}
	}

	.docs-panels.all-sections {
		display: grid;
		gap: 28px;
	}

	.docs-panel {
		min-width: 0;
		/* clears the sticky sidebar's 20px top offset, so a section never lands under anything */
		scroll-margin-top: 20px;
	}

	/* only when all sections are stacked: a short last section (faq) can't scroll to the top
	   without tail room, so add it after the stack instead of padding the whole sheet */
	.docs-panels.all-sections {
		padding-bottom: 40vh;
	}

	.sec-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 22px;
	}

	.sec-title {
		display: flex;
		align-items: center;
		gap: 14px;
		min-width: 0;
	}

	.num {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-accent, var(--color-blush));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-accent-ink, var(--color-ink));
		--line: 3px;
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		font-family: var(--font-heading);
		font-size: 1.65rem;
		line-height: 1;
	}

	h2 {
		font-size: 1.75rem;
		line-height: 1.15;
	}

	/* rendered markdown prose */

	.sec-photo {
		margin: 4px 0 18px;
	}

	.sec-photo img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
		border: 3px solid var(--ui-ink, #2b0f54);
		border-radius: 10px;
		background: var(--ui-beige, #f1e6dc);
	}

	.sec-photo figcaption {
		margin-top: 6px;
		font-size: 0.85rem;
		color: var(--ui-muted, #6b4718);
	}

	.prose :global(p),
	.prose :global(ul),
	.prose :global(ol),
	.prose :global(table) {
		margin-bottom: 12px;
	}

	.prose :global(ul) {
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
		color: var(--ui-muted, var(--color-eyes));
	}

	/* pixel fonts have no bold, so key phrases get a pink highlighter */
	.prose :global(strong) {
		font-weight: normal;
		background: linear-gradient(transparent 12%, var(--ui-accent, var(--color-blush)) 12% 94%, transparent 94%);
		color: var(--ui-accent-ink, var(--color-ink));
		border-radius: 3px 6px 4px 5px;
		padding: 0 3px;
		margin: 0 -1px;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}

	/* and wavy pen underlines instead of italics */
	.prose :global(em) {
		font-style: normal;
		text-decoration: underline wavy 1.5px;
		text-underline-offset: 4px;
		text-decoration-skip-ink: none;
	}

	.prose :global(code) {
		font-family: inherit;
		background: var(--ui-surface-muted, var(--color-perf));
		border-radius: 4px;
		padding: 0 4px;
	}

	.prose :global(table) {
		display: block;
		max-width: 100%;
		overflow-x: auto;
		border-collapse: collapse;
	}

	.prose :global(th),
	.prose :global(td) {
		border: 2px solid var(--ui-border, var(--color-ink));
		padding: 6px 12px;
		text-align: left;
		vertical-align: top;
	}

	.prose :global(th) {
		font-family: var(--font-heading);
		font-weight: normal;
		background: var(--ui-surface-muted, var(--color-perf));
	}

	.inner-perf {
		margin: 24px 0 18px;
	}

	.pager {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.pager-right {
		margin-left: auto;
	}

	@media (prefers-reduced-motion: no-preference) {
		:global(html) {
			scroll-behavior: smooth;
		}
	}

	@media (min-width: 640px) {
		.sheet {
			--pad: 38px;
			padding-bottom: 56px;
		}

		.mascot {
			width: 128px;
		}

		h1 {
			font-size: 4rem;
		}

		.intro {
			font-size: 1.25rem;
		}

		h2 {
			font-size: 2rem;
		}
	}

	@media (min-width: 840px) {
		.docs-body {
			grid-template-columns: 248px minmax(0, 1fr);
			gap: 28px;
			align-items: start;
		}

		.docs-sidebar {
			position: sticky;
			top: 20px;
		}
	}

	.docs-stage.has-sidebar-gutter {
		padding-left: 72px;
		padding-right: 16px;
		box-sizing: border-box;
	}

	@media (min-width: 1460px) {
		.docs-stage.has-sidebar-gutter {
			padding-left: 0;
			padding-right: 0;
		}
	}

	@media (min-width: 1180px) {
		.mascot {
			position: absolute;
			top: 12px;
			right: -112px;
			width: 196px;
		}
	}
</style>
