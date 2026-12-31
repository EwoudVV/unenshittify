<script lang="ts">
	import type { Snippet } from 'svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { rubberBand, trackPointerDrag } from './drag.ts';
	import { focusTrap } from './focusTrap.ts';

	interface Props {
		open?: boolean;
		side?: 'bottom' | 'right' | 'left';
		title?: string;
		description?: string;
		closeOnBackdrop?: boolean;
		class?: string;
		footer?: Snippet;
		children: Snippet;
	}

	let {
		open = $bindable(false),
		side = 'bottom',
		title = '',
		description = '',
		closeOnBackdrop = true,
		class: className = '',
		footer,
		children
	}: Props = $props();

	const drawerId = $props.id();
	const titleId = `${drawerId}-title`;
	const descId = `${drawerId}-desc`;

	let panelEl: HTMLDivElement | undefined = $state();
	let bodyEl: HTMLDivElement | undefined = $state();
	let dragging = $state(false);
	let dragOffset = $state(0);
	let dismissProgress = $state(0);

	$effect(() => {
		if (!open) {
			dragging = false;
			dragOffset = 0;
			dismissProgress = 0;
		}
	});

	function close() {
		dragging = false;
		dragOffset = 0;
		dismissProgress = 0;
		open = false;
	}

	function startEdgeDrag(e: PointerEvent, fromBody = false) {
		if (!open || !panelEl) return;
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		const target = e.target as HTMLElement | null;
		if (target?.closest('button, a, input, select, textarea, [role="slider"]')) return;
		if (fromBody && side === 'bottom' && bodyEl && bodyEl.scrollTop > 0) return;

		const startX = e.clientX;
		const startY = e.clientY;
		const rect = panelEl.getBoundingClientRect();
		const panelSize = side === 'bottom' ? rect.height || 320 : rect.width || 320;
		const dismissThreshold = Math.min(120, panelSize * 0.28);

		let active = false;
		let cancelled = false;
		let lastDelta = 0;
		let lastTime = performance.now();
		let velocity = 0;

		const axisDelta = (ev: PointerEvent) => {
			if (side === 'bottom') return ev.clientY - startY;
			if (side === 'right') return ev.clientX - startX;
			return -(ev.clientX - startX); // left: dragging left (negative dx) is positive dismiss
		};

		trackPointerDrag(
			(mv) => {
				if (cancelled) return;
				const dx = mv.clientX - startX;
				const dy = mv.clientY - startY;
				const primary = side === 'bottom' ? Math.abs(dy) : Math.abs(dx);
				const cross = side === 'bottom' ? Math.abs(dx) : Math.abs(dy);

				if (!active) {
					if (primary < 6) return;
					if (primary <= cross) {
						cancelled = true;
						return;
					}
					if (fromBody && side === 'bottom') {
						if (dy <= 0 || (bodyEl && bodyEl.scrollTop > 0)) {
							cancelled = true;
							return;
						}
					}
					active = true;
					dragging = true;
				}

				const now = performance.now();
				const raw = axisDelta(mv);
				const dt = Math.max(1, now - lastTime);
				velocity = 0.65 * velocity + 0.35 * ((raw - lastDelta) / dt);
				lastDelta = raw;
				lastTime = now;

				if (raw < 0) {
					dragOffset = rubberBand(raw, 28, 0.012);
					dismissProgress = 0;
				} else {
					dragOffset = raw;
					dismissProgress = Math.min(1, raw / panelSize);
				}
			},
			(endEvt) => {
				if (!active) return;
				const shouldDismiss =
					endEvt.type !== 'pointercancel' &&
					(lastDelta > dismissThreshold || (lastDelta > 24 && velocity > 0.55));
				dragging = false;
				if (shouldDismiss) {
					close();
				} else {
					dragOffset = 0;
					dismissProgress = 0;
				}
			}
		);
	}

	const dragTransform = $derived.by(() => {
		if (dragOffset === 0) return undefined;
		if (side === 'bottom') return `translate3d(0, ${dragOffset}px, 0)`;
		if (side === 'right') return `translate3d(${dragOffset}px, 0, 0)`;
		return `translate3d(${-dragOffset}px, 0, 0)`;
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (open && e.key === 'Escape') {
			e.preventDefault();
			close();
		}
	}}
/>

{#if open}
	<div
		class="ui-drawer-backdrop ui-drawer-wrap-{side}"
		style:--dismiss-alpha={dragging ? Math.max(0.25, 1 - dismissProgress * 0.65) : 1}
	>
		<button
			type="button"
			class="ui-backdrop-btn"
			aria-label="Close drawer"
			tabindex="-1"
			onclick={() => {
				if (closeOnBackdrop) close();
			}}
		></button>
		<div
			bind:this={panelEl}
			class="ui-drawer ui-drawer-{side} {className}"
			class:is-dragging={dragging}
			style:transform={dragTransform}
			role="dialog"
			aria-modal="true"
			aria-labelledby={title ? titleId : undefined}
			aria-label={title ? undefined : 'Drawer'}
			aria-describedby={description ? descId : undefined}
			tabindex="-1"
			use:focusTrap
			onpointerdown={(e) => {
				if (side === 'bottom') startEdgeDrag(e, true);
			}}
		>
			{#if side === 'bottom'}
				<div
					class="ui-drawer-handle-hit"
					aria-hidden="true"
					onpointerdown={(e) => {
						e.stopPropagation();
						startEdgeDrag(e, false);
					}}
				>
					<div class="ui-drawer-handle"></div>
				</div>
			{/if}

			<div
				class="ui-drawer-head"
				onpointerdown={(e) => {
					e.stopPropagation();
					startEdgeDrag(e, false);
				}}
			>
				<div class="ui-drawer-titles">
					{#if title}<h3 id={titleId} class="ui-drawer-title">{title}</h3>{/if}
					{#if description}<p id={descId} class="ui-drawer-desc">{description}</p>{/if}
				</div>
				<button type="button" class="ui-drawer-close" onclick={close} aria-label="Close drawer">
					<SvgIcon def={ICON_CLOSE} size={16} />
				</button>
			</div>

			<div bind:this={bodyEl} class="ui-drawer-body">
				{@render children()}
			</div>

			{#if footer}
				<footer class="ui-drawer-foot">
					{@render footer()}
				</footer>
			{/if}
		</div>
	</div>
{/if}

<style>
	.ui-drawer-backdrop {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: flex;
		overscroll-behavior: contain;
		background: rgba(12, 8, 22, calc(0.56 * var(--dismiss-alpha, 1)));
		backdrop-filter: blur(3px);
		transition: background-color 0.2s ease;
	}

	.ui-backdrop-btn {
		position: absolute;
		inset: 0;
		border: 0;
		padding: 0;
		background: transparent;
		cursor: default;
	}

	.ui-drawer-wrap-bottom {
		align-items: flex-end;
		justify-content: center;
	}
	.ui-drawer-wrap-right {
		justify-content: flex-end;
	}
	.ui-drawer-wrap-left {
		justify-content: flex-start;
	}

	.ui-drawer {
		position: relative;
		z-index: 1;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 18px 22px calc(24px + env(safe-area-inset-bottom, 0px));
		font-family: var(--ui-font, inherit);
		overflow: hidden;
		overscroll-behavior: contain;
		transition: transform 0.22s ease-out;
		transition: transform 0.36s
			linear(
				0,
				0.14 8.3%,
				0.401 16.7%,
				0.644 25%,
				0.822 33.3%,
				0.932 41.7%,
				0.99 50%,
				1.014 58.3%,
				1.02 66.7%,
				1.017 75%,
				1.012 83.3%,
				1.007 91.7%,
				1
			);
	}

	.ui-drawer.is-dragging {
		transition: none;
		user-select: none;
	}

	.ui-drawer-bottom {
		width: min(640px, 100%);
		max-height: 92dvh;
		border-bottom: 0;
		border-radius: 16px 16px 0 0;
		padding-left: calc(22px + env(safe-area-inset-left, 0px));
		padding-right: calc(22px + env(safe-area-inset-right, 0px));
		animation: ui-slide-up 0.22s ease-out both;
		animation: ui-slide-up 0.36s
			linear(
				0,
				0.14 8.3%,
				0.401 16.7%,
				0.644 25%,
				0.822 33.3%,
				0.932 41.7%,
				0.99 50%,
				1.014 58.3%,
				1.02 66.7%,
				1.017 75%,
				1.012 83.3%,
				1.007 91.7%,
				1
			)
			both;
	}

	.ui-drawer-right {
		width: min(380px, 92dvw);
		max-width: 92dvw;
		height: 100dvh;
		border-right: 0;
		border-radius: 16px 0 0 16px;
		padding-top: calc(18px + env(safe-area-inset-top, 0px));
		padding-right: calc(22px + env(safe-area-inset-right, 0px));
		animation: ui-slide-left 0.22s ease-out both;
		animation: ui-slide-left 0.36s
			linear(
				0,
				0.14 8.3%,
				0.401 16.7%,
				0.644 25%,
				0.822 33.3%,
				0.932 41.7%,
				0.99 50%,
				1.014 58.3%,
				1.02 66.7%,
				1.017 75%,
				1.012 83.3%,
				1.007 91.7%,
				1
			)
			both;
	}

	.ui-drawer-left {
		width: min(380px, 92dvw);
		max-width: 92dvw;
		height: 100dvh;
		border-left: 0;
		border-radius: 0 16px 16px 0;
		padding-top: calc(18px + env(safe-area-inset-top, 0px));
		padding-left: calc(22px + env(safe-area-inset-left, 0px));
		animation: ui-slide-right 0.22s ease-out both;
		animation: ui-slide-right 0.36s
			linear(
				0,
				0.14 8.3%,
				0.401 16.7%,
				0.644 25%,
				0.822 33.3%,
				0.932 41.7%,
				0.99 50%,
				1.014 58.3%,
				1.02 66.7%,
				1.017 75%,
				1.012 83.3%,
				1.007 91.7%,
				1
			)
			both;
	}

	.ui-drawer-handle-hit {
		display: flex;
		justify-content: center;
		padding: 12px 24px 6px;
		margin: -14px auto -6px;
		touch-action: none;
		cursor: grab;
		flex: none;
	}

	.ui-drawer-handle-hit:active {
		cursor: grabbing;
	}

	.ui-drawer-handle {
		width: 42px;
		height: 4px;
		border-radius: 9999px;
		background: var(--ui-border-soft, #d5c6bd);
	}

	.ui-drawer-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		touch-action: none;
		cursor: grab;
		flex: none;
	}

	.ui-drawer-head:active {
		cursor: grabbing;
	}

	.ui-drawer-titles {
		display: grid;
		gap: 4px;
	}

	.ui-drawer-title {
		margin: 0;
		font-family: var(--ui-font-heading, inherit);
		font-size: 1.12rem;
		font-weight: var(--ui-heading-weight, normal);
	}

	.ui-drawer-desc {
		margin: 0;
		font-size: 0.86rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-drawer-close {
		border: 0;
		background: var(--ui-surface-muted, #f1e6dc);
		color: var(--ui-ink, #2b0f54);
		display: inline-grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 7px;
		font-size: 1.2rem;
		line-height: 1;
		cursor: pointer;
		flex: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.16s ease-out;
		transition: transform 0.32s
			linear(
				0,
				0.143 8.3%,
				0.415 16.7%,
				0.672 25%,
				0.858 33.3%,
				0.969 41.7%,
				1.022 50%,
				1.038 58.3%,
				1.035 66.7%,
				1.025 75%,
				1.015 83.3%,
				1.007 91.7%,
				1
			);
	}

	.ui-drawer-close:active {
		transform: scale(0.92);
	}

	.ui-drawer-close:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-drawer-body {
		font-size: 0.94rem;
		line-height: 1.5;
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
	}

	.ui-drawer-foot {
		padding-top: 12px;
		border-top: 1.5px solid var(--ui-border-soft, #d5c6bd);
		display: flex;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: 8px;
		flex: none;
	}

	@media (pointer: coarse) {
		.ui-drawer-close {
			min-width: 44px;
			min-height: 44px;
		}
	}

	:global([data-ui-motion='reduced']) .ui-drawer,
	:global([data-ui-motion='reduced']) .ui-drawer-backdrop,
	:global([data-ui-motion='reduced']) .ui-drawer-close {
		animation: none !important;
		transition: none !important;
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-drawer,
		.ui-drawer-backdrop,
		.ui-drawer-close {
			animation: none !important;
			transition: none !important;
		}
	}

	@keyframes ui-slide-up {
		from {
			translate: 0 24px;
			opacity: 0;
		}
		to {
			translate: 0 0;
			opacity: 1;
		}
	}
	@keyframes ui-slide-left {
		from {
			translate: 24px 0;
			opacity: 0;
		}
		to {
			translate: 0 0;
			opacity: 1;
		}
	}
	@keyframes ui-slide-right {
		from {
			translate: -24px 0;
			opacity: 0;
		}
		to {
			translate: 0 0;
			opacity: 1;
		}
	}
</style>
