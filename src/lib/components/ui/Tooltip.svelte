<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getEnabledElements, joinIds } from './a11y.ts';

	interface Props {
		text: string;
		placement?: 'top' | 'bottom' | 'left' | 'right';
		delay?: number;
		class?: string;
		children: Snippet;
	}

	let { text, placement = 'top', delay = 140, class: className = '', children }: Props = $props();

	const tipId = $props.id();
	let open = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let wrapEl: HTMLSpanElement | undefined = $state();

	function show() {
		clearTimeout(timer);
		timer = setTimeout(() => (open = true), Math.max(0, delay));
	}

	function hide() {
		clearTimeout(timer);
		open = false;
	}

	$effect(() => {
		if (!open || !text) return;
		const target =
			getEnabledElements(
				wrapEl,
				'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'
			)[0] ?? wrapEl;
		const prevDescribedBy = target?.getAttribute('aria-describedby');
		if (target) {
			const next = joinIds(prevDescribedBy, tipId);
			if (next) target.setAttribute('aria-describedby', next);
		}
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.stopPropagation();
				hide();
			}
		};
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('keydown', onKeyDown);
			if (target) {
				if (prevDescribedBy) {
					target.setAttribute('aria-describedby', prevDescribedBy);
				} else {
					target.removeAttribute('aria-describedby');
				}
			}
		};
	});
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
	bind:this={wrapEl}
	class="ui-tip-wrap {className}"
	onpointerenter={show}
	onpointerleave={hide}
	onfocusin={() => {
		clearTimeout(timer);
		open = true;
	}}
	onfocusout={hide}
>
	{@render children()}
	{#if open && text}
		<span id={tipId} role="tooltip" class="ui-tip ui-tip-{placement}">
			{text}
		</span>
	{/if}
</span>

<style>
	.ui-tip-wrap {
		position: relative;
		display: inline-flex;
		align-items: center;
		font-family: var(--ui-font, inherit);
	}

	.ui-tip {
		position: absolute;
		z-index: 70;
		padding: 5px 10px;
		border-radius: 7px;
		background: var(--ui-ink, #2b0f54);
		color: var(--ui-ink-inverse, #fff5ed);
		border: 1.5px solid var(--ui-border, #2b0f54);
		font-size: 0.78rem;
		font-weight: 600;
		line-height: 1.3;
		white-space: nowrap;
		pointer-events: none;
		filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.18));
	}

	.ui-tip-top {
		bottom: calc(100% + 8px);
		left: 50%;
		transform: translateX(-50%);
	}
	.ui-tip-bottom {
		top: calc(100% + 8px);
		left: 50%;
		transform: translateX(-50%);
	}
	.ui-tip-left {
		right: calc(100% + 8px);
		top: 50%;
		transform: translateY(-50%);
	}
	.ui-tip-right {
		left: calc(100% + 8px);
		top: 50%;
		transform: translateY(-50%);
	}
</style>
