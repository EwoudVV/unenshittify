<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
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
	let rolling = $state(false);
	let previousTab = $state('about');
	let rollCancel: (() => void) | undefined;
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

	function selectSection(id: string, { scroll = true }: { scroll?: boolean } = {}) {
		if (!sectionIds.has(id)) return;
		// roll the sheet to the next section's height instead of snapping
		if (!allSections && panelsEl && panelsInnerEl && previousTab !== id && motionMs(300) > 0) {
			const fromHeight = Math.round(panelsEl.getBoundingClientRect().height);
			rolling = true;
			const cancel = animateElementHeight(
				panelsEl,
				panelsInnerEl,
				fromHeight,
				() => {
					rolling = false;
					if (scroll) scrollToSection(id);
				},
				motionMs(300)
			);
			rollCancel = cancel;
		} else if (scroll) {
			scrollToSection(id);
		}
		previousTab = id;
		activeTab = id;
		setHash(id);
	}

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
				<div class="topbar">
					<nav class="topnav" aria-label="site navigation">
						{#if data.signedIn}
							<a href="/projects">projects</a>
						{/if}
						<a href="/#in">rsvp</a>
						<a class="nav-pill" href="/account">{data.signedIn ? 'account' : 'log in'}</a>
					</nav>
				</div>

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
				class:is-rolling={rolling}
				bind:this={panelsEl}
			>
				<div class="docs-panels-inner" bind:this={panelsInnerEl}>
				{#each data.sections as section, i (section.id)}
					{@const isActive = section.id === resolvedTab}
					{@const prevSection = i > 0 ? data.sections[i - 1] : null}
					{@const nextSection = i < data.sections.length - 1 ? data.sections[i + 1] : null}
					<section
						class="docs-panel"
						id={section.id}
						hidden={isActive || allSections ? undefined : 'until-found'}
						{@attach (el) => {
							const onBeforeMatch = () => {
								activeTab = section.id;
							};
							el.addEventListener('beforematch', onBeforeMatch);
							return () => el.removeEventListener('beforematch', onBeforeMatch);
						}}
					>
						<Card paper={true} seed={101 + section.num * 97} padding="lg" wobble="always">
							<div class="sec-head">
								<div class="sec-title">
									<span class="num"><Wobble radius={99} />{section.num}</span>
									<h2>{section.title.toLowerCase()}</h2>
								</div>
								<Badge size="sm">{section.num} / {data.sections.length}</Badge>
							</div>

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

<footer>
	<p><a href="/">back to home</a></p>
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

	.topnav .nav-pill {
		padding: 4px 10px;
		border: 2px solid var(--color-ink);
		border-radius: 7px;
		background: var(--ui-surface, #ffffff);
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
		color: var(--color-eyes);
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
		background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23f1e6dc'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px;
		background-repeat: round no-repeat;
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
		color: var(--color-eyes);
		padding-left: 2px;
	}

	.sidebar-help {
		font-size: 0.88rem;
		color: var(--color-eyes);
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
		--fill: var(--color-blush);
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
		color: var(--color-eyes);
	}

	/* pixel fonts have no bold, so key phrases get a pink highlighter */
	.prose :global(strong) {
		font-weight: normal;
		background: linear-gradient(transparent 12%, var(--color-blush) 12% 94%, transparent 94%);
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
		background: var(--color-perf);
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
