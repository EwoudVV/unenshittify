<script lang="ts">
	import { afterNavigate, beforeNavigate, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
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
	let awaitingOutro = false;
	let pendingRollStart: (() => void) | null = null;

	onMount(() => {
		if (!data.signedIn || typeof EventSource === 'undefined') return;
		const es = new EventSource('/api/events');
		es.addEventListener('shell', () => {
			void invalidate('app:shell');
		});
		return () => es.close();
	});

	const isSettingsSubNav = (a?: string, b?: string) =>
		Boolean(a?.startsWith('/settings') && b?.startsWith('/settings'));

	beforeNavigate(({ from, to }) => {
		if (!to || from?.url.pathname === to.url.pathname) return;
		if (isSettingsSubNav(from?.url.pathname, to.url.pathname)) return;
		const dur = motionMs(420);
		if (dur <= 0) return;

		if (to.url.pathname.startsWith('/docs') && sheetBodyEl) {
			rollNavState.pendingSheetHeight = Math.round(sheetBodyEl.offsetHeight);
			return;
		}

		if (rollMainEl && !to.url.pathname.startsWith('/ui') && to.url.pathname !== '/') {
			// measure first with offsetHeight (unscaled by html zoom: 0.9 for admins):
			// getBoundingClientRect() returns zoomed pixels which shrinks style.height by 10%
			const startH = Math.round(rollMainEl.offsetHeight);
			cancelPendingHeight?.();
			cancelPendingHeight = undefined;
			pendingRollStart = null;
			pendingFromHeight = startH;
			rollMainEl.style.transition = 'none';
			rollMainEl.style.height = `${startH}px`;
			isRolling = true;
		}
	});

	afterNavigate(() => {
		// trackRollPage runs when a new page mounts and either starts the roll or queues it
		// behind the old page's fade. if neither happened by the next frame, no new page took the
		// pinned height (a same-path query change, or going back to a page that was still fading
		// out, which svelte reuses), so let go of it instead of leaving the sheet stuck
		requestAnimationFrame(() => {
			if (rollMainEl && !cancelPendingHeight && !pendingRollStart) {
				pendingFromHeight = null;
				rollMainEl.style.height = '';
				rollMainEl.style.transition = '';
				isRolling = false;
			}
		});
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

	function startHeightRoll(el: HTMLElement, fromH: number, dur: number): (() => void) | undefined {
		if (!rollMainEl) {
			isRolling = false;
			return undefined;
		}
		// when both pages are the same height, animateElementHeight settles right away, before it
		// returns, so the callback can't rely on `cancel` being set yet
		let settled = false;
		let cancel: (() => void) | undefined;
		cancel = animateElementHeight(
			rollMainEl,
			el,
			fromH,
			() => {
				settled = true;
				isRolling = false;
				if (cancel && cancelPendingHeight === cancel) cancelPendingHeight = undefined;
			},
			dur
		);
		if (settled) return undefined;
		cancelPendingHeight = cancel;
		return cancel;
	}

	function handleRollOutroStart(e: CustomEvent) {
		awaitingOutro = true;
		const target = e.currentTarget as HTMLElement | null;
		if (target) target.style.pointerEvents = 'none';
	}

	function handleRollOutroEnd() {
		awaitingOutro = false;
		const start = pendingRollStart;
		pendingRollStart = null;
		start?.();
	}

	function trackRollPage(el: HTMLElement) {
		const fromH = pendingFromHeight;
		pendingFromHeight = null;
		const dur = motionMs(420);
		if (fromH === null || dur <= 0 || !rollMainEl) {
			isRolling = false;
			return;
		}
		// this page's own roll. the old page is torn down after the new one mounted, so its
		// cleanup must only cancel its own roll: cancelling "the current" one used to stop the
		// new page's roll halfway and snap the sheet to its final height
		let myCancel: (() => void) | undefined;
		const start = () => {
			myCancel = startHeightRoll(el, fromH, dur);
		};
		if (awaitingOutro) {
			pendingRollStart = start;
		} else {
			start();
		}
		return () => {
			if (pendingRollStart === start) pendingRollStart = null;
			if (myCancel && cancelPendingHeight === myCancel) {
				myCancel();
				cancelPendingHeight = undefined;
			}
		};
	}

	const showWorkspaceNav = $derived(data.signedIn);
	const isProjectDetail = $derived(
		!page.error &&
			/^\/(?:projects\/(?:\d+(?:\/ship)?|new)|shop\/(?:\d+|orders\/\d+)|fulfillment\/(?:items\/(?:new|\d+)|orders\/\d+)|settings(?:\/[^/]+)?)\/?$/.test(
				page.url.pathname
			)
	);
	const isSplitSheet = $derived(
		!page.error &&
			(page.url.pathname.startsWith('/support/tickets') ||
				page.url.pathname.startsWith('/review/pitches'))
	);
	const pageTransitionKey = $derived(
		page.url.pathname.startsWith('/settings') ? '/settings' : page.url.pathname
	);
</script>

<div
	class="app-stage ui-theme"
	class:has-sidebar-gutter={showWorkspaceNav}
	class:is-split-stage={isSplitSheet}
>
	<div class="roll-stage" class:is-split={isSplitSheet}>
		{#if isSplitSheet}
			<div class="split-roll-main">
				{#key page.url.pathname}
					<div
						class="roll-page"
						in:fade={{ duration: motionMs(200), delay: motionMs(40), easing: cubicOut }}
						out:fade={{ duration: motionMs(90) }}
					>
						{@render children()}
					</div>
				{/key}
			</div>
		{:else}
			<!-- same 980px hanging toilet paper roll width as /docs -->
			<main class="sheet" class:no-top-pad={isProjectDetail}>
				<Wobble tear={28} jitter={2} radius={6} seed={42} />

				<div
					bind:this={sheetBodyEl}
					class="sheet-body"
					class:is-rolling={isSheetRolling}
					{@attach (el) => trackCrossLayoutRoll(el)}
				>
					<div bind:this={sheetBodyInnerEl} class="sheet-body-inner">
						<div bind:this={rollMainEl} class="roll-main" class:is-rolling={isRolling}>
							{#key pageTransitionKey}
								<div
									class="roll-page"
									{@attach (el) => trackRollPage(el)}
									in:fade={{ duration: motionMs(200), delay: motionMs(90), easing: cubicOut }}
									out:fade={{ duration: motionMs(90) }}
									onoutrostart={handleRollOutroStart}
									onoutroend={handleRollOutroEnd}
								>
									{@render children()}
								</div>
							{/key}
						</div>
					</div>
				</div>

				<Wobble tear={28} jitter={2} radius={6} seed={42} strokeOnly />
			</main>
		{/if}
	</div>

	<SiteFooter showMascot />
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

	.roll-stage.is-split {
		width: min(1320px, 100% - 24px);
	}

	.split-roll-main {
		min-width: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	/* Keep the exact /docs roll width: min(980px, 100% - 24px) */
	.sheet {
		position: relative;
		z-index: 2;
		isolation: isolate;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		--line: 4px;
		--pad: 20px;
		width: 100%;
		padding: 34px 0 44px;
	}

	.sheet.no-top-pad {
		padding-top: 0;
	}

	.app-stage.has-sidebar-gutter {
		padding-left: 72px;
		padding-right: 16px;
	}

	@media (max-width: 767px) {
		.app-stage.has-sidebar-gutter {
			padding-left: 0;
			padding-right: 0;
			padding-bottom: calc(116px + env(safe-area-inset-bottom, 0px));
		}

		.roll-stage,
		.roll-stage.is-split {
			width: min(980px, 100% - 12px);
			margin-top: -10px;
		}

		.sheet {
			--line: 3px;
			--pad: 14px;
			padding: 24px 0 36px;
		}

		.sheet :global(.part) {
			padding: 18px var(--pad) 28px;
		}

		.sheet :global(.part:last-child) {
			padding-bottom: 34px;
		}

		.sheet :global(h1) {
			font-size: clamp(1.9rem, 7vw + 0.5rem, 2.75rem);
			line-height: 1.05;
			overflow-wrap: break-word;
		}
	}

	@media (min-width: 1460px) {
		.app-stage.has-sidebar-gutter:not(.is-split-stage) {
			padding-left: 0;
			padding-right: 0;
		}
	}

	@media (min-width: 1560px) {
		.app-stage.has-sidebar-gutter.is-split-stage {
			padding-left: 0;
			padding-right: 0;
		}
	}

	.sheet-body,
	.sheet-body-inner {
		min-width: 0;
	}

	.sheet-body {
		position: relative;
		z-index: 1;
		overflow: clip;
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
		background-color: #f1e6dc;
		-webkit-mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
		mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
	}

	:global([data-ui-mode='dark']) .sheet :global(hr.perf) {
		background-color: var(--ui-border-soft, #33312e);
	}

	@media (min-width: 640px) {
		.sheet {
			--pad: 38px;
			padding-bottom: 56px;
		}

		.sheet :global(h1) {
			font-size: 3.5rem;
		}

		.sheet :global(.lede) {
			font-size: 1.35rem;
		}
	}
</style>
