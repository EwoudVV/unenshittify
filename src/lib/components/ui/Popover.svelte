<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
	import type { Snippet } from 'svelte';
	import { cubicIn, cubicOut } from 'svelte/easing';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		open?: boolean;
		placement?: 'bottom' | 'top';
		align?: 'start' | 'center' | 'end';
		effect?: 'genie' | 'fade';
		torn?: boolean;
		wobble?: WobbleMode;
		class?: string;
		trigger: Snippet<[{ toggle: () => void; open: boolean; controls: string }]>;
		children: Snippet;
	}

	let {
		open = $bindable(false),
		placement = 'bottom',
		align = 'center',
		effect: motion = 'genie',
		torn = false,
		wobble = 'off',
		class: className = '',
		trigger,
		children
	}: Props = $props();

	const popoverId = $props.id();

	let rootEl: HTMLDivElement | undefined = $state();
	let triggerWrapEl: HTMLSpanElement | undefined = $state();
	let popW = $state(0);
	let popH = $state(0);
	const wob = createWobbleState(() => wobble);

	const tearPath = $derived(
		torn && !wob.active && popW && popH
			? outline(popW, popH, 63, 0, { jitter: 0, radius: 10, tear: 14 })
			: ''
	);

	function getTriggerEl(): HTMLElement | null {
		return (
			triggerWrapEl?.querySelector<HTMLElement>(
				'button, a[href], [role="button"], summary, [tabindex]:not([tabindex="-1"])'
			) ?? null
		);
	}

	function toggle() {
		open = !open;
		if (open) wob.onkeydown(false);
	}

	function genieSlide(
		_node: HTMLElement,
		params: {
			dir: 'in' | 'out';
			placement: 'top' | 'bottom';
			align: 'start' | 'center' | 'end';
			motion: 'genie' | 'fade';
		}
	) {
		if (params.motion === 'fade') {
			const yShift = params.placement === 'top' ? 6 : -6;
			return {
				duration: 150,
				easing: params.dir === 'in' ? cubicOut : cubicIn,
				css: (t: number, u: number) =>
					`opacity: ${t}; transform: translateY(${u * yShift}px) scale(${0.96 + 0.04 * t});`
			};
		}

		const originY = params.placement === 'top' ? 'bottom' : 'top';
		const originX = params.align === 'start' ? 'left' : params.align === 'end' ? 'right' : 'center';
		const yPull = params.placement === 'top' ? 10 : -10;
		return {
			duration: params.dir === 'in' ? 240 : 180,
			easing: params.dir === 'in' ? cubicOut : cubicIn,
			css: (t: number, u: number) => {
				const sx = 0.2 + 0.8 * Math.pow(t, 0.62);
				const sy = 0.08 + 0.92 * t;
				return `
					transform-origin: ${originY} ${originX};
					opacity: ${Math.min(1, t * 1.5)};
					transform: translateY(${u * yPull}px) scale(${sx}, ${sy});
				`;
			}
		};
	}

	$effect(() => {
		const el = getTriggerEl();
		if (!el) return;
		if (!el.hasAttribute('aria-haspopup')) {
			el.setAttribute('aria-haspopup', 'dialog');
		}
		el.setAttribute('aria-expanded', String(open));
		el.setAttribute('aria-controls', popoverId);
	});

	$effect(() => {
		if (!open) return;
		const onDocDown = (e: MouseEvent) => {
			if (rootEl && !rootEl.contains(e.target as Node)) open = false;
		};
		const onFocusIn = (e: FocusEvent) => {
			if (rootEl && !rootEl.contains(e.target as Node)) open = false;
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				open = false;
				getTriggerEl()?.focus();
			}
		};
		document.addEventListener('mousedown', onDocDown);
		document.addEventListener('focusin', onFocusIn);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('mousedown', onDocDown);
			document.removeEventListener('focusin', onFocusIn);
			document.removeEventListener('keydown', onKey);
		};
	});
</script>

<div class="ui-pop-wrap {className}" bind:this={rootEl}>
	<span class="ui-pop-trigger" bind:this={triggerWrapEl}>
		{@render trigger({ toggle, open, controls: popoverId })}
	</span>

	{#if open}
		<div
			id={popoverId}
			class="ui-popover ui-pop-{placement} ui-pop-align-{align}"
			class:is-torn={torn}
			class:has-drawn-tear={Boolean(tearPath)}
			class:has-wobble={wob.active}
			role="dialog"
			aria-label="Popover"
			tabindex="-1"
			bind:clientWidth={popW}
			bind:clientHeight={popH}
			onpointerdown={wob.onpointerdown}
			in:genieSlide={{ dir: 'in', placement, align, motion }}
			out:genieSlide={{ dir: 'out', placement, align, motion }}
		>
			{#if wob.active}
				<Wobble radius={10} jitter={wobble === 'interact' ? 0.9 : 0.65} tear={torn ? 14 : 0} />
			{:else if tearPath}
				<svg
					class="ui-pop-tear-svg"
					width={popW}
					height={popH}
					viewBox="0 0 {popW} {popH}"
					aria-hidden="true"
				>
					<path d={tearPath} />
				</svg>
			{/if}
			{@render children()}
		</div>
	{/if}
</div>

<style>
	.ui-pop-wrap {
		position: relative;
		display: inline-block;
		font-family: var(--ui-font, inherit);
	}

	.ui-pop-trigger {
		display: contents;
	}

	.ui-popover {
		position: absolute;
		z-index: 50;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		width: min(290px, 84vw);
		padding: 14px 16px;
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.2));
		font-size: 0.9rem;
		line-height: 1.45;
		will-change: transform, opacity;
	}

	.ui-popover.is-torn {
		padding-bottom: 24px;
	}

	.ui-popover.has-drawn-tear,
	.ui-popover.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-pop-tear-svg {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-pop-tear-svg path {
		fill: var(--fill);
		stroke: var(--wobble-stroke);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-pop-bottom {
		top: calc(100% + 8px);
	}
	.ui-pop-top {
		bottom: calc(100% + 8px);
	}

	.ui-pop-align-start {
		left: 0;
	}
	.ui-pop-align-center {
		left: 50%;
		translate: -50% 0;
	}
	.ui-pop-align-end {
		right: 0;
	}
</style>
