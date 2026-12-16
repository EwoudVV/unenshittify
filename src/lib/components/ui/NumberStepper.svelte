<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_MINUS, ICON_PLUS } from './builtin-icons.ts';
	import { joinIds } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		unit?: string;
		label?: string;
		hint?: string;
		error?: string;
		size?: 'sm' | 'md' | 'lg';
		disabled?: boolean;
		wobble?: WobbleMode;
		id?: string;
		class?: string;
	}

	let {
		value = $bindable(1),
		min = 0,
		max = 999,
		step = 1,
		unit = '',
		label = '',
		hint = '',
		error = '',
		size = 'md',
		disabled = false,
		wobble = 'off',
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const inputId = $derived(customId ?? autoId);
	const wob = createWobbleState(() => wobble);
	const describedBy = $derived(
		joinIds(error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined)
	);

	$effect(() => {
		const clamped = clamp(value);
		if (clamped !== value) value = clamped;
	});

	function clamp(n: number): number {
		if (!Number.isFinite(n)) return min;
		return Math.min(max, Math.max(min, n));
	}

	function nudge(delta: number) {
		if (disabled) return;
		value = clamp(Number((value + delta).toFixed(6)));
	}

	function onKeyDown(e: KeyboardEvent) {
		if (disabled) return;
		if (e.key === 'ArrowUp') {
			e.preventDefault();
			wob.onkeydown(false);
			nudge(step);
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			wob.onkeydown(false);
			nudge(-step);
		} else if (e.key === 'Home') {
			e.preventDefault();
			wob.onkeydown(false);
			value = min;
		} else if (e.key === 'End') {
			e.preventDefault();
			wob.onkeydown(false);
			value = max;
		}
	}
</script>

<div class="ui-field {className}">
	{#if label}
		<label class="ui-label" for={inputId}>{label}</label>
	{/if}

	<div
		class="ui-stepper ui-stepper-{size}"
		class:is-invalid={Boolean(error)}
		class:is-disabled={disabled}
		class:has-wobble={wob.active}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 0.95 : 0.7} />
		{/if}

		<button
			type="button"
			class="ui-step-btn"
			disabled={disabled || value <= min}
			aria-controls={inputId}
			aria-label={label ? `Decrease ${label}` : 'Decrease value'}
			onpointerdown={() => !disabled && wob.onpointerdown()}
			onclick={() => nudge(-step)}
		>
			<SvgIcon def={ICON_MINUS} size={16} />
		</button>

		<div class="ui-step-center">
			<input
				id={inputId}
				type="number"
				{min}
				{max}
				{step}
				{disabled}
				{value}
				aria-valuemin={min}
				aria-valuemax={max}
				aria-valuenow={value}
				aria-valuetext={unit ? `${value} ${unit}` : undefined}
				aria-describedby={describedBy}
				aria-invalid={error ? 'true' : undefined}
				onkeydown={onKeyDown}
				oninput={(e) => {
					const next = e.currentTarget.valueAsNumber;
					if (!Number.isNaN(next)) {
						const clamped = clamp(next);
						value = clamped;
						if (clamped !== next) e.currentTarget.value = String(clamped);
					}
				}}
				onblur={(e) => {
					value = clamp(value);
					e.currentTarget.value = String(value);
				}}
			/>
			{#if unit}
				<span class="ui-step-unit" aria-hidden="true">{unit}</span>
			{/if}
		</div>

		<button
			type="button"
			class="ui-step-btn"
			disabled={disabled || value >= max}
			aria-controls={inputId}
			aria-label={label ? `Increase ${label}` : 'Increase value'}
			onpointerdown={() => !disabled && wob.onpointerdown()}
			onclick={() => nudge(step)}
		>
			<SvgIcon def={ICON_PLUS} size={16} />
		</button>
	</div>

	{#if error}
		<p class="ui-msg ui-msg-error" id="{inputId}-error" role="alert">{error}</p>
	{:else if hint}
		<p class="ui-msg ui-msg-hint" id="{inputId}-hint">{hint}</p>
	{/if}
</div>

<style>
	.ui-field {
		display: grid;
		gap: 6px;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.92rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-stepper {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: inline-flex;
		align-items: stretch;
		width: fit-content;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		overflow: hidden;
	}

	.ui-stepper-sm {
		height: 36px;
	}
	.ui-stepper-md {
		height: 44px;
	}
	.ui-stepper-lg {
		height: 52px;
	}

	.ui-stepper:has(:focus-visible):not(.is-disabled) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-stepper.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-stepper.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.ui-stepper.has-wobble {
		background: transparent;
		border-color: transparent;
		overflow: visible;
	}

	.ui-step-btn {
		display: grid;
		place-items: center;
		width: 40px;
		border: 0;
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 75%, transparent);
		color: var(--ui-ink, #2b0f54);
		cursor: pointer;
	}

	.ui-step-btn:first-of-type {
		border-radius: calc(var(--ui-radius, 10px) - 2px) 0 0 calc(var(--ui-radius, 10px) - 2px);
	}

	.ui-step-btn:last-of-type {
		border-radius: 0 calc(var(--ui-radius, 10px) - 2px) calc(var(--ui-radius, 10px) - 2px) 0;
	}

	.ui-step-btn:hover:not(:disabled) {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-step-btn:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}

	.ui-step-center {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 0 12px;
		border-inline: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	input {
		width: 56px;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.96rem;
		font-weight: 700;
		text-align: center;
		outline: none;
		-moz-appearance: textfield;
		appearance: textfield;
	}

	input::-webkit-inner-spin-button,
	input::-webkit-outer-spin-button {
		-webkit-appearance: none;
		margin: 0;
	}

	.ui-step-unit {
		font-size: 0.82rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-msg {
		margin: 0;
		font-size: 0.82rem;
	}
	.ui-msg-hint {
		color: var(--ui-muted, #6b4718);
	}
	.ui-msg-error {
		color: var(--ui-danger, #c62828);
		font-weight: 600;
	}
</style>
