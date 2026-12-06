<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		open?: boolean;
		title?: string;
		description?: string;
		variant?: 'neutral' | 'accent' | 'success' | 'danger';
		position?: 'bottom-right' | 'bottom-center' | 'top-right';
		duration?: number;
		wobble?: WobbleMode;
		class?: string;
	}

	let {
		open = $bindable(false),
		title = '',
		description = '',
		variant = 'neutral',
		position = 'bottom-right',
		duration = 3200,
		wobble = 'off',
		class: className = ''
	}: Props = $props();

	const wob = createWobbleState(() => wobble);

	$effect(() => {
		if (!open || duration <= 0) return;
		const timer = setTimeout(() => {
			open = false;
		}, duration);
		return () => clearTimeout(timer);
	});
</script>

{#if open}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="ui-toast ui-toast-{variant} ui-toast-pos-{position} {className}"
		class:has-wobble={wob.active}
		role={variant === 'danger' ? 'alert' : 'status'}
		aria-live={variant === 'danger' ? 'assertive' : 'polite'}
		aria-atomic="true"
		onpointerdown={wob.onpointerdown}
		onkeydown={(e) => {
			if (e.key === 'Escape') open = false;
		}}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 0.95 : 0.7} />
		{/if}
		<div class="ui-toast-copy">
			{#if title}<strong class="ui-toast-title">{title}</strong>{/if}
			{#if description}<p class="ui-toast-desc">{description}</p>{/if}
		</div>
		<button
			type="button"
			class="ui-toast-close"
			onclick={() => (open = false)}
			aria-label={title ? `Close ${title} notification` : 'Close notification'}
		>
			<SvgIcon def={ICON_CLOSE} size={14} />
		</button>
	</div>
{/if}

<style>
	.ui-toast {
		position: fixed;
		z-index: 90;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		width: min(360px, calc(100vw - 32px));
		padding: 13px 15px;
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.2));
		font-family: var(--ui-font, inherit);
		animation: ui-toast-in 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.ui-toast-pos-bottom-right {
		right: 18px;
		bottom: 18px;
	}
	.ui-toast-pos-bottom-center {
		left: 50%;
		bottom: 18px;
		transform: translateX(-50%);
	}
	.ui-toast-pos-top-right {
		right: 18px;
		top: 18px;
	}

	.ui-toast-accent {
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-accent-border, var(--ui-border, #2b0f54));
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-toast-success {
		--fill: var(--ui-success-bg, #e8f5ec);
		--wobble-stroke: var(--ui-success-border, #230b47);
	}

	.ui-toast-danger {
		--fill: var(--ui-danger, #c62828);
		--wobble-stroke: var(--ui-danger-border, #230b47);
		color: #fff5ed;
	}

	.ui-toast.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-toast-copy {
		display: grid;
		gap: 3px;
		min-width: 0;
	}

	.ui-toast-title {
		font-family: var(--ui-font-heading, inherit);
		font-size: 0.96rem;
		font-weight: var(--ui-heading-weight, normal);
		line-height: 1.3;
	}

	.ui-toast-desc {
		margin: 0;
		font-size: 0.84rem;
		opacity: 0.88;
		line-height: 1.4;
	}

	.ui-toast-close {
		border: 0;
		background: transparent;
		color: inherit;
		font-size: 1.15rem;
		line-height: 1;
		padding: 2px 5px;
		border-radius: 6px;
		cursor: pointer;
	}

	.ui-toast-close:focus-visible {
		outline: 2px dashed currentColor;
		outline-offset: 2px;
	}

	@keyframes ui-toast-in {
		from {
			opacity: 0;
			translate: 0 8px;
		}
		to {
			opacity: 1;
			translate: 0 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-toast {
			animation: none;
		}
	}
</style>
