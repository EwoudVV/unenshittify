<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		label?: string;
		hint?: string;
		unit?: string;
		showValue?: boolean;
		showTicks?: boolean;
		disabled?: boolean;
		wobble?: WobbleMode;
		id?: string;
		class?: string;
	}

	let {
		value = $bindable(50),
		min = 0,
		max = 100,
		step = 1,
		label = '',
		hint = '',
		unit = '',
		showValue = true,
		showTicks = false,
		disabled = false,
		wobble = 'off',
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const sliderId = $derived(customId ?? autoId);
	const wob = createWobbleState(() => wobble);
	let dragging = $state(false);
	const pct = $derived(
		max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0
	);
</script>

<div class="ui-slider-wrap {className}" class:is-disabled={disabled}>
	{#if label || showValue}
		<div class="ui-header">
			{#if label}
				<label class="ui-label" for={sliderId}>{label}</label>
			{:else}
				<span></span>
			{/if}
			{#if showValue}
				<span class="ui-val" class:is-dragging={dragging} class:has-wobble={wob.active}>
					{#if wob.active}
						<Wobble radius={99} jitter={wobble === 'interact' ? 0.85 : 0.6} />
					{/if}
					{value}{unit}
				</span>
			{/if}
		</div>
	{/if}

	<div class="ui-track-box">
		<input
			id={sliderId}
			type="range"
			bind:value
			{min}
			{max}
			{step}
			{disabled}
			aria-valuemin={min}
			aria-valuemax={max}
			aria-valuenow={value}
			aria-valuetext={unit ? `${value}${unit}` : undefined}
			aria-describedby={hint ? `${sliderId}-hint` : undefined}
			style:--pct="{pct}%"
			onpointerdown={() => {
				if (!disabled) dragging = true;
				wob.onpointerdown();
			}}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
			onlostpointercapture={() => (dragging = false)}
			onkeydown={(e) => {
				if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') {
					wob.onkeydown(false);
				}
			}}
		/>
	</div>

	{#if showTicks}
		<div class="ui-ticks" aria-hidden="true">
			<span>{min}{unit}</span>
			<span>{Math.round((min + max) / 2)}{unit}</span>
			<span>{max}{unit}</span>
		</div>
	{/if}

	{#if hint}
		<p class="ui-hint" id="{sliderId}-hint">{hint}</p>
	{/if}
</div>

<style>
	.ui-slider-wrap {
		display: grid;
		gap: 8px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-slider-wrap.is-disabled {
		opacity: 0.55;
	}

	.ui-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-val {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: 1.5px;
		--wobble-inset: -1px;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.85rem;
		font-weight: 700;
		padding: 2px 8px;
		border-radius: 9999px;
		background: var(--fill);
		border: 1.5px solid var(--wobble-stroke);
		color: var(--ui-ink, #2b0f54);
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

	.ui-val.is-dragging {
		transform: scale(1.06);
	}

	.ui-val.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-track-box {
		display: flex;
		align-items: center;
		height: 28px;
		touch-action: none;
	}

	input[type='range'] {
		position: relative;
		-webkit-appearance: none;
		appearance: none;
		width: 100%;
		height: 10px;
		border-radius: 9999px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: linear-gradient(
			to right,
			var(--ui-accent, #ffbfea) 0%,
			var(--ui-accent, #ffbfea) var(--pct),
			var(--ui-surface-muted, #f1e6dc) var(--pct),
			var(--ui-surface-muted, #f1e6dc) 100%
		);
		cursor: pointer;
		touch-action: none;
		-webkit-tap-highlight-color: transparent;
		outline: none;
	}

	input[type='range']:disabled {
		cursor: not-allowed;
	}

	input[type='range']:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 5px;
	}

	input[type='range']::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 22px;
		height: 22px;
		border-radius: 9999px;
		background: var(--ui-surface, #ffffff);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		cursor: grab;
		transition: transform 0.16s ease-out;
		transition: transform 0.34s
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

	input[type='range']::-webkit-slider-thumb:hover {
		transform: scale(1.08);
	}

	input[type='range']:active::-webkit-slider-thumb {
		cursor: grabbing;
		transform: scale(1.18, 0.88);
		transition-duration: 0.08s;
		transition-timing-function: ease-out;
	}

	input[type='range']::-moz-range-thumb {
		width: 22px;
		height: 22px;
		border-radius: 9999px;
		background: var(--ui-surface, #ffffff);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		cursor: grab;
		transition: transform 0.16s ease-out;
		transition: transform 0.34s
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

	input[type='range']:active::-moz-range-thumb {
		cursor: grabbing;
		transform: scale(1.18, 0.88);
		transition-duration: 0.08s;
		transition-timing-function: ease-out;
	}

	@media (pointer: coarse) {
		.ui-track-box {
			height: 44px;
		}
		input[type='range'] {
			height: 12px;
		}
		input[type='range']::before {
			content: '';
			position: absolute;
			inset: -16px 0;
		}
		input[type='range']::-webkit-slider-thumb {
			width: 28px;
			height: 28px;
		}
		input[type='range']::-moz-range-thumb {
			width: 28px;
			height: 28px;
		}
	}

	.ui-ticks {
		display: flex;
		justify-content: space-between;
		font-size: 0.78rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-hint {
		margin: 0;
		font-size: 0.82rem;
		color: var(--ui-muted, #6b4718);
	}
</style>
