<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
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

	const showWorkspaceNav = $derived(data.signedIn);
	const isProjectDetail = $derived(
		/^\/(?:projects\/(?:\d+|new)|shop\/(?:\d+|orders\/\d+))\/?$/.test(page.url.pathname)
	);
</script>

<div class="app-stage ui-theme" class:has-sidebar-gutter={showWorkspaceNav}>
	<div class="roll-stage">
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

			<Wobble tear={28} jitter={2} radius={6} seed={42} strokeOnly />
		</main>
	</div>

	<footer>
		<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />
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
		padding: 34px 0 44px;
	}

	.sheet.no-top-pad {
		padding-top: 0;
	}

	.mascot {
		display: block;
		width: 68px;
		height: auto;
		margin: 0 auto 14px;
		rotate: 6deg;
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

	.sheet-body {
		position: relative;
		z-index: 1;
		overflow: hidden;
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

</style>
