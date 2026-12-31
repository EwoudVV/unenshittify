<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
	import type { Snippet } from 'svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { focusTrap } from './focusTrap.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		open?: boolean;
		title?: string;
		description?: string;
		size?: 'sm' | 'md' | 'lg';
		torn?: boolean;
		closeOnBackdrop?: boolean;
		wobble?: WobbleMode;
		class?: string;
		footer?: Snippet;
		children: Snippet;
	}

	let {
		open = $bindable(false),
		title = '',
		description = '',
		size = 'md',
		torn = false,
		closeOnBackdrop = true,
		wobble = 'off',
		class: className = '',
		footer,
		children
	}: Props = $props();

	const dialogId = $props.id();
	const titleId = `${dialogId}-title`;
	const descId = `${dialogId}-desc`;

	let panelW = $state(0);
	let panelH = $state(0);
	const wob = createWobbleState(() => wobble);

	const tearPath = $derived(
		torn && !wob.active && panelW && panelH
			? outline(panelW, panelH, 91, 0, { jitter: 0, radius: 10, tear: 14 })
			: ''
	);

	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.remove();
			}
		};
	}

	function close() {
		open = false;
	}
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
	<div class="ui-dialog-backdrop ui-theme" use:portal>
		<button
			type="button"
			class="ui-backdrop-btn"
			aria-label="Close dialog"
			tabindex="-1"
			onclick={() => {
				if (closeOnBackdrop) close();
			}}
		></button>
		<div
			class="ui-dialog ui-dialog-{size} {className}"
			class:is-torn={torn}
			class:has-drawn-tear={Boolean(tearPath)}
			class:has-wobble={wob.active}
			role="dialog"
			aria-modal="true"
			aria-labelledby={title ? titleId : undefined}
			aria-label={title ? undefined : 'Dialog'}
			aria-describedby={description ? descId : undefined}
			tabindex="-1"
			use:focusTrap
			bind:clientWidth={panelW}
			bind:clientHeight={panelH}
			onpointerdown={wob.onpointerdown}
		>
			{#if wob.active}
				<Wobble radius={12} jitter={wobble === 'interact' ? 0.9 : 0.65} tear={torn ? 14 : 0} />
			{:else if tearPath}
				<svg
					class="ui-dialog-tear-svg"
					width={panelW}
					height={panelH}
					viewBox="0 0 {panelW} {panelH}"
					aria-hidden="true"
				>
					<path d={tearPath} />
				</svg>
			{/if}

			<div class="ui-dialog-head">
				<div class="ui-dialog-titles">
					{#if title}<h3 id={titleId} class="ui-dialog-title">{title}</h3>{/if}
					{#if description}<p id={descId} class="ui-dialog-desc">{description}</p>{/if}
				</div>
				<button type="button" class="ui-dialog-close" onclick={close} aria-label="Close dialog">
					<SvgIcon def={ICON_CLOSE} size={16} />
				</button>
			</div>

			<div class="ui-dialog-body">
				{@render children()}
			</div>

			{#if footer}
				<footer class="ui-dialog-foot">
					{@render footer()}
				</footer>
			{/if}
		</div>
	</div>
{/if}

<style>
	.ui-dialog-backdrop {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: grid;
		place-items: center;
		padding: max(12px, env(safe-area-inset-top, 0px)) max(12px, env(safe-area-inset-right, 0px))
			max(12px, env(safe-area-inset-bottom, 0px)) max(12px, env(safe-area-inset-left, 0px));
		overscroll-behavior: contain;
		background: rgba(12, 8, 22, 0.56);
		backdrop-filter: blur(3px);
		animation: ui-fade-in 0.14s ease both;
	}

	.ui-backdrop-btn {
		position: absolute;
		inset: 0;
		border: 0;
		padding: 0;
		background: transparent;
		cursor: default;
	}

	.ui-dialog {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: flex;
		flex-direction: column;
		gap: 14px;
		max-height: calc(100dvh - 24px);
		max-width: calc(100dvw - 24px);
		overflow: hidden;
		padding: 20px 22px;
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: 12px;
		background-clip: padding-box;
		filter: drop-shadow(0 18px 36px rgba(0, 0, 0, 0.28));
		font-family: var(--ui-font, inherit);
		animation: ui-pop-in 0.2s ease-out both;
		animation: ui-pop-in 0.34s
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

	.ui-dialog-sm {
		width: min(360px, 100%);
	}
	.ui-dialog-md {
		width: min(480px, 100%);
	}
	.ui-dialog-lg {
		width: min(640px, 100%);
	}

	.ui-dialog.is-torn {
		padding-bottom: 30px;
	}

	.ui-dialog.has-drawn-tear,
	.ui-dialog.has-wobble {
		background: transparent;
		border-color: transparent;
		overflow: visible;
	}

	.ui-dialog-tear-svg {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-dialog-tear-svg path {
		fill: var(--fill);
		stroke: var(--wobble-stroke);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-dialog-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		flex: none;
	}

	.ui-dialog-titles {
		display: grid;
		gap: 4px;
	}

	.ui-dialog-title {
		margin: 0;
		font-family: var(--ui-font-heading, inherit);
		font-size: 1.14rem;
		font-weight: var(--ui-heading-weight, normal);
		line-height: 1.25;
	}

	.ui-dialog-desc {
		margin: 0;
		font-size: 0.88rem;
		color: var(--ui-muted, #6b4718);
		line-height: 1.4;
	}

	.ui-dialog-close {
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

	.ui-dialog-close:active {
		transform: scale(0.92);
	}

	.ui-dialog-close:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-dialog-body {
		font-size: 0.94rem;
		line-height: 1.5;
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
	}

	.ui-dialog-foot {
		padding-top: 12px;
		border-top: 1.5px solid var(--ui-border-soft, #d5c6bd);
		display: flex;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: 8px;
		flex: none;
	}

	@media (max-width: 640px) {
		.ui-dialog {
			padding: 16px;
		}
		.ui-dialog.is-torn {
			padding-bottom: 26px;
		}
	}

	@media (pointer: coarse) {
		.ui-dialog-close {
			min-width: 44px;
			min-height: 44px;
		}
	}

	@keyframes ui-fade-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@keyframes ui-pop-in {
		from {
			opacity: 0;
			scale: 0.93;
			translate: 0 8px;
		}
		to {
			opacity: 1;
			scale: 1;
			translate: 0 0;
		}
	}
</style>
