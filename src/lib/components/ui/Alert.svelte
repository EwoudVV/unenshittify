<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import type { Snippet } from 'svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		variant?: 'neutral' | 'accent' | 'success' | 'danger';
		title?: string;
		description?: string;
		dismissible?: boolean;
		wobble?: WobbleMode;
		onDismiss?: () => void;
		class?: string;
		children?: Snippet;
	}

	let {
		variant = 'neutral',
		title = '',
		description = '',
		dismissible = false,
		wobble = 'off',
		onDismiss,
		class: className = '',
		children
	}: Props = $props();

	let dismissed = $state(false);
	const wob = createWobbleState(() => wobble);

	function dismiss() {
		dismissed = true;
		onDismiss?.();
	}
</script>

{#if !dismissed}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="ui-alert ui-alert-{variant} {className}"
		class:has-wobble={wob.active}
		role={variant === 'danger' ? 'alert' : 'status'}
		aria-live={variant === 'danger' ? 'assertive' : 'polite'}
		aria-atomic="true"
		onpointerdown={wob.onpointerdown}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 0.95 : 0.7} />
		{/if}
		<div class="ui-alert-copy">
			{#if title}<strong class="ui-alert-title">{title}</strong>{/if}
			{#if description}<p class="ui-alert-desc">{description}</p>{/if}
			{#if children}
				<div class="ui-alert-extra">{@render children()}</div>
			{/if}
		</div>
		{#if dismissible}
			<button
				type="button"
				class="ui-alert-close"
				onclick={dismiss}
				aria-label={title ? `Dismiss ${title}` : 'Dismiss notice'}
			>
				<SvgIcon def={ICON_CLOSE} size={14} />
			</button>
		{/if}
	</div>
{/if}

<style>
	.ui-alert {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		width: 100%;
		padding: 13px 15px;
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		font-family: var(--ui-font, inherit);
	}

	.ui-alert-accent {
		--fill: var(--ui-selected-bg, color-mix(in srgb, var(--ui-accent, #ffbfea) 25%, #ffffff));
		--wobble-stroke: var(--ui-accent-border, var(--ui-border, #2b0f54));
	}

	.ui-alert-success {
		--fill: var(--ui-success-bg, #e8f5ec);
		--wobble-stroke: var(--ui-success-border, #230b47);
	}

	.ui-alert-danger {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger-border, #230b47);
	}

	.ui-alert.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-alert-copy {
		display: grid;
		gap: 3px;
		min-width: 0;
	}

	.ui-alert-title {
		font-family: var(--ui-font-heading, inherit);
		font-size: 0.98rem;
		font-weight: var(--ui-heading-weight, normal);
		line-height: 1.3;
	}

	.ui-alert-desc {
		margin: 0;
		font-size: 0.86rem;
		color: var(--ui-muted, #6b4718);
		line-height: 1.45;
	}

	.ui-alert-close {
		border: 0;
		background: transparent;
		color: inherit;
		font-size: 1.15rem;
		line-height: 1;
		padding: 2px 5px;
		border-radius: 6px;
		cursor: pointer;
		opacity: 0.75;
	}

	.ui-alert-close:hover {
		opacity: 1;
		background: rgba(128, 128, 128, 0.14);
	}

	.ui-alert-close:focus-visible {
		opacity: 1;
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}
</style>
