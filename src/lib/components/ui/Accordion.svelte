<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHEVRON_DOWN } from './builtin-icons.ts';
	import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	export interface AccordionItem {
		value: string;
		title: string;
		content: string;
		disabled?: boolean;
	}

	interface Props {
		items: AccordionItem[];
		value?: string | string[];
		multiple?: boolean;
		wobble?: WobbleMode;
		class?: string;
	}

	let {
		items,
		value = $bindable<string | string[]>(''),
		multiple = false,
		wobble = 'off',
		class: className = ''
	}: Props = $props();

	const baseId = $props.id();
	const wob = createWobbleState(() => wobble);
	let triggerEls: (HTMLButtonElement | undefined)[] = $state([]);

	const isItemDisabled = (idx: number) => Boolean(items[idx]?.disabled);

	function isOpen(val: string): boolean {
		return Array.isArray(value) ? value.includes(val) : value === val;
	}

	function toggle(item: AccordionItem) {
		if (item.disabled) return;
		if (multiple) {
			const cur = Array.isArray(value) ? value : value ? [value] : [];
			value = cur.includes(item.value) ? cur.filter((v) => v !== item.value) : [...cur, item.value];
		} else {
			value = value === item.value ? '' : item.value;
		}
	}

	function onTriggerKeyDown(index: number, e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			const next = nextEnabledIndex(items.length, index, 1, isItemDisabled);
			if (next >= 0) triggerEls[next]?.focus();
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			const prev = nextEnabledIndex(items.length, index, -1, isItemDisabled);
			if (prev >= 0) triggerEls[prev]?.focus();
		} else if (e.key === 'Home') {
			e.preventDefault();
			const first = firstEnabledIndex(items.length, isItemDisabled);
			if (first >= 0) triggerEls[first]?.focus();
		} else if (e.key === 'End') {
			e.preventDefault();
			const last = lastEnabledIndex(items.length, isItemDisabled);
			if (last >= 0) triggerEls[last]?.focus();
		} else if (e.key === ' ' || e.key === 'Enter') {
			wob.onkeydown(true);
		}
	}
</script>

<div class="ui-acc {className}">
	{#each items as item, i (item.value)}
		{@const open = isOpen(item.value)}
		{@const triggerId = `${baseId}-trigger-${i}`}
		{@const panelId = `${baseId}-panel-${i}`}
		<div class="ui-acc-item" class:is-open={open} class:has-wobble={open && wob.active}>
			{#if open && wob.active}
				<Wobble radius={10} jitter={wobble === 'interact' ? 1.6 : 1.45} />
			{/if}
			<button
				bind:this={triggerEls[i]}
				id={triggerId}
				type="button"
				class="ui-acc-trigger"
				aria-expanded={open}
				aria-controls={panelId}
				disabled={item.disabled}
				onpointerdown={wob.onpointerdown}
				onclick={() => toggle(item)}
				onkeydown={(e) => onTriggerKeyDown(i, e)}
				onkeyup={wob.onkeyup}
			>
				<span class="ui-acc-title">{item.title}</span>
				<span class="ui-acc-chev" aria-hidden="true">
					<SvgIcon def={ICON_CHEVRON_DOWN} size={16} />
				</span>
			</button>

			<div
				id={panelId}
				role="region"
				aria-labelledby={triggerId}
				inert={!open}
				class="ui-acc-collapse"
				class:is-open={open}
				aria-hidden={!open}
			>
				<div class="ui-acc-body">
					<p>{item.content}</p>
				</div>
			</div>
		</div>
	{/each}
</div>

<style>
	.ui-acc {
		display: grid;
		gap: 8px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-acc-item {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border-soft, #d5c6bd);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		transition: border-color 0.14s ease;
	}

	.ui-acc-item.is-open {
		--wobble-stroke: var(--ui-border, #2b0f54);
	}

	.ui-acc-item.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-acc-trigger {
		width: 100%;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 13px 16px;
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		border-radius: var(--ui-radius-sm, 7px);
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

	.ui-acc-trigger:active:not(:disabled) {
		transform: scale(0.985, 0.96);
		transition-duration: 0.08s;
		transition-timing-function: ease-out;
	}

	@media (pointer: coarse) {
		.ui-acc-trigger {
			min-height: 48px;
		}
	}

	.ui-acc-title {
		font-family: var(--ui-font-heading, inherit);
		font-size: 1.12rem;
		line-height: 1.35;
		font-weight: var(--ui-heading-weight, 600);
	}

	.ui-acc-trigger:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.ui-acc-trigger:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: -3px;
	}

	.ui-acc-chev {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		flex: none;
		transition: transform 0.2s ease-out;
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

	.ui-acc-item.is-open .ui-acc-chev {
		transform: rotate(180deg);
	}

	.ui-acc-collapse {
		display: grid;
		grid-template-rows: 0fr;
		transition: grid-template-rows 0.22s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.ui-acc-collapse.is-open {
		grid-template-rows: 1fr;
	}

	.ui-acc-body {
		min-height: 0;
		overflow: hidden;
		opacity: 0;
		transition: opacity 0.18s ease;
	}

	.ui-acc-collapse.is-open .ui-acc-body {
		opacity: 1;
	}

	:global([data-ui-motion='reduced']) .ui-acc-trigger,
	:global([data-ui-motion='reduced']) .ui-acc-chev,
	:global([data-ui-motion='reduced']) .ui-acc-collapse,
	:global([data-ui-motion='reduced']) .ui-acc-body {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-acc-trigger,
		.ui-acc-chev,
		.ui-acc-collapse,
		.ui-acc-body {
			transition: none;
		}
	}

	.ui-acc-body p {
		margin: 0;
		padding: 0 16px 14px;
		font-size: 0.9rem;
		line-height: 1.5;
		color: var(--ui-muted, #6b4718);
	}
</style>
