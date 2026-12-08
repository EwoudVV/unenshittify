<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import Wobble from '#lib/components/Wobble.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import { animateElementHeight, motionMs, rollNavState } from '#ui/motion.svelte.ts';
	import '#ui/tokens.css';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	let sheetBodyEl = $state<HTMLDivElement | undefined>(undefined);
	let sheetBodyInnerEl = $state<HTMLDivElement | undefined>(undefined);
	let isSheetRolling = $state(false);

	let rollMainEl = $state<HTMLDivElement | undefined>(undefined);
	let isRolling = $state(false);
	let pendingFromHeight: number | null = null;
	let cancelPendingHeight: (() => void) | undefined;

	beforeNavigate(({ from, to }) => {
		if (!to || from?.url.pathname === to.url.pathname) return;
		const dur = motionMs(420);
		if (dur <= 0) return;

		if (to.url.pathname.startsWith('/docs') && sheetBodyEl) {
			rollNavState.pendingSheetHeight = Math.round(sheetBodyEl.getBoundingClientRect().height);
			return;
		}

		if (rollMainEl && !to.url.pathname.startsWith('/ui') && to.url.pathname !== '/') {
			cancelPendingHeight?.();
			cancelPendingHeight = undefined;
			const startH = Math.round(rollMainEl.getBoundingClientRect().height);
			pendingFromHeight = startH;
			rollMainEl.style.transition = 'none';
			rollMainEl.style.height = `${startH}px`;
			isRolling = true;
		}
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

	function trackRollPage(el: HTMLElement) {
		const fromH = pendingFromHeight;
		pendingFromHeight = null;
		const dur = motionMs(420);
		if (fromH === null || dur <= 0 || !rollMainEl) {
			isRolling = false;
			return;
		}
		cancelPendingHeight = animateElementHeight(
			rollMainEl,
			el,
			fromH,
			() => {
				isRolling = false;
				cancelPendingHeight = undefined;
			},
			dur
		);
		return () => {
			cancelPendingHeight?.();
			cancelPendingHeight = undefined;
		};
	}

	const rollsText = $derived(
		data.rolls === null
			? null
			: new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(data.rolls)
	);

	// Intermediate / focused-flow pages where workspace nav stays hidden
	const intermediateBack = $derived.by<{ href: string; label: string } | null>(() => {
		const path = page.url.pathname;
		if (path === '/projects/new') return { href: '/projects', label: 'back to projects' };
		const projSub = path.match(/^\/projects\/([^/]+)\/(edit|ship)$/);
		if (projSub) return { href: `/projects/${projSub[1]}`, label: 'back to project' };
		if (/^\/review\/[^/]+$/.test(path)) return { href: '/review', label: 'back to review' };
		if (/^\/admin\/projects\/[^/]+$/.test(path)) return { href: '/admin', label: 'back to admin' };
		return null;
	});

	const showWorkspaceNav = $derived(data.signedIn && intermediateBack === null);

	const sectionMeta = $derived.by(() => {
		const path = page.url.pathname;
		if (path === '/home' || path.startsWith('/home/')) return 'home';
		if (path === '/projects/new') return 'new project';
		if (path.endsWith('/ship')) return 'ship project';
		if (path.endsWith('/edit')) return 'edit project';
		if (path.startsWith('/projects/')) return 'project';
		if (path === '/projects') return 'projects';
		if (path === '/shop') return 'shop';
		if (path === '/account') return data.signedIn ? 'account & settings' : 'log in';
		if (path.startsWith('/review/')) return 'inspect ship';
		if (path === '/review') return 'review queue';
		if (path === '/admin/team') return 'team';
		if (path === '/admin/log') return 'audit log';
		if (path.startsWith('/admin')) return 'admin';
		return 'app';
	});
</script>

<div class="app-stage ui-theme" class:has-sidebar-gutter={showWorkspaceNav}>
	<div class="roll-stage">
		<!-- same 980px hanging toilet paper roll width as /docs -->
		<main class="sheet">
			<Wobble tear={28} jitter={2} radius={6} />

			<div
				bind:this={sheetBodyEl}
				class="sheet-body"
				class:is-rolling={isSheetRolling}
				{@attach (el) => trackCrossLayoutRoll(el)}
			>
				<div bind:this={sheetBodyInnerEl} class="sheet-body-inner">
					<header class="topbar">
						<div class="topbar-left">
							{#if intermediateBack}
								<a class="home" href={intermediateBack.href}>
									<svg class="arrow" viewBox="0 0 24 12" aria-hidden="true">
										<path d="M1 6.5C8 5.5 14 7 21 6M16.5 2.5 21 6l-4.5 3.5" />
									</svg>
									{intermediateBack.label}
								</a>
							{:else}
								<a class="home" href="/">
									<svg class="arrow" viewBox="0 0 24 12" aria-hidden="true">
										<path d="M1 6.5C8 5.5 14 7 21 6M16.5 2.5 21 6l-4.5 3.5" />
									</svg>
									unenshittify
								</a>
							{/if}
							<span class="crumb-sep" aria-hidden="true">/</span>
							<span class="crumb-here">{sectionMeta}</span>
						</div>

						<div class="topbar-right">
							{#if rollsText !== null}
								<Badge variant="accent" size="md">
									{rollsText}
									{data.rolls === 1 ? 'roll' : 'rolls'}
								</Badge>
							{/if}
							{#if showWorkspaceNav}
								<div class="desktop-cta">
									<Button
										onclick={() => void goto('/projects/new')}
										variant="primary"
										size="sm"
										wobble="interact"
									>
										+ new project
									</Button>
								</div>
							{/if}
							<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />
						</div>
					</header>

					<hr class="perf" />

					<div bind:this={rollMainEl} class="roll-main" class:is-rolling={isRolling}>
						{#key page.url.pathname}
							<div
								class="roll-page"
								{@attach (el) => trackRollPage(el)}
								in:fade={{ duration: motionMs(200), delay: motionMs(40), easing: cubicOut }}
								out:fade={{ duration: motionMs(90) }}
							>
								{@render children()}
							</div>
						{/key}
					</div>
				</div>
			</div>
		</main>
	</div>

	<footer>
		<p>mascot by httperry. fonts: pirkkala by otto ojala, pixellari by zacchary dempsey-plante.</p>
		<p>no trackers, no popups, and no cookies unless you log in.</p>
	</footer>
</div>

<style>
	.app-stage {
		position: relative;
		width: 100%;
		box-sizing: border-box;
	}

	.roll-stage {
		position: relative;
		width: min(980px, 100% - 24px);
		margin: -16px auto 0;
	}

	/* Keep the exact /docs roll width: min(980px, 100% - 24px) */
	.sheet {
		position: relative;
		z-index: 2;
		isolation: isolate;
		--fill: var(--color-paper);
		--line: 4px;
		--pad: 20px;
		width: 100%;
		padding: 16px 0 44px;
	}

	.topbar {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
		padding: 18px var(--pad) 14px;
	}

	.topbar-left {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.topbar-right {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.home {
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
		transition: translate 0.15s;
	}

	.home:hover .arrow {
		translate: -4px 0;
	}

	.arrow path {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2px;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.crumb-sep {
		color: var(--color-eyes);
		opacity: 0.6;
	}

	.crumb-here {
		font-family: var(--font-heading);
		color: var(--color-eyes);
		font-size: 0.95rem;
	}

	.mascot {
		width: 68px;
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

	@media (max-width: 639px) {
		.desktop-cta {
			display: none;
		}
	}

	.app-stage.has-sidebar-gutter {
		padding-left: 72px;
		padding-right: 16px;
	}

	@media (min-width: 1460px) {
		.app-stage.has-sidebar-gutter {
			padding-left: 0;
			padding-right: 0;
		}
	}

	.sheet-body,
	.sheet-body-inner {
		min-width: 0;
	}

	.sheet-body.is-rolling {
		overflow: hidden;
	}

	.roll-main {
		min-width: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	.roll-main.is-rolling {
		overflow: hidden;
	}

	.roll-page {
		grid-area: 1 / 1;
		align-self: start;
		min-width: 0;
	}

	/* Inner page sections (.part) used across (app) routes */
	.sheet :global(.part) {
		padding: 24px var(--pad) 36px;
	}

	.sheet :global(.part:last-child) {
		padding-bottom: 48px;
	}

	.sheet :global(h1) {
		font-size: 2.75rem;
		line-height: 1;
	}

	.sheet :global(.lede) {
		margin-top: 14px;
	}

	.sheet :global(hr.perf) {
		height: 10px;
		border: 0;
		margin: 0 6px;
		background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23f1e6dc'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px;
		background-repeat: round no-repeat;
	}

	footer {
		padding: 36px 16px 64px;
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
			width: 84px;
		}

		.sheet :global(h1) {
			font-size: 3.5rem;
		}

		.sheet :global(.lede) {
			font-size: 1.35rem;
		}
	}

	@media (min-width: 1360px) {
		.mascot {
			position: absolute;
			top: 14px;
			right: -88px;
			width: 150px;
		}

		.topbar-right {
			padding-right: 52px;
		}
	}
</style>
