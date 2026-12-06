<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { joinIds } from './a11y.ts';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		value?: string;
		mode?: 'date' | 'time' | 'datetime-local';
		label?: string;
		hint?: string;
		error?: string;
		min?: string;
		max?: string;
		clearable?: boolean;
		required?: boolean;
		disabled?: boolean;
		wobble?: WobbleMode;
		id?: string;
		class?: string;
	}

	let {
		value = $bindable(''),
		mode = 'date',
		label = '',
		hint = '',
		error = '',
		min,
		max,
		clearable = true,
		required = false,
		disabled = false,
		wobble = 'off',
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const dateId = $derived(customId ?? autoId);
	const hintId = $derived(`${dateId}-hint`);
	const errorId = $derived(`${dateId}-error`);
	const describedBy = $derived(joinIds(error && errorId, !error && hint && hintId));
	const wob = createWobbleState(() => wobble);

	let inputEl: HTMLInputElement | undefined = $state();

	function clearValue() {
		value = '';
		inputEl?.focus();
	}
</script>

<div class="ui-field {className}">
	{#if label}
		<label class="ui-label" for={dateId}>{label}</label>
	{/if}

	<div
		class="ui-date-box"
		class:is-invalid={Boolean(error)}
		class:is-disabled={disabled}
		class:has-wobble={wob.active}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 1.0 : 0.75} />
		{/if}
		<input
			bind:this={inputEl}
			id={dateId}
			type={mode}
			bind:value
			{min}
			{max}
			{required}
			{disabled}
			aria-label={label ? undefined : `Select ${mode.replace('-local', '')}`}
			aria-describedby={describedBy}
			aria-invalid={error ? 'true' : undefined}
			aria-required={required || undefined}
			onpointerdown={() => !disabled && wob.onpointerdown()}
			onkeydown={() => wob.onkeydown(false)}
		/>

		{#if clearable && value && !disabled}
			<button
				type="button"
				class="ui-clear-btn"
				onpointerdown={wob.onpointerdown}
				onclick={clearValue}
				aria-label={label ? `Clear ${label}` : 'Clear value'}
			>
				<SvgIcon def={ICON_CLOSE} size={14} />
			</button>
		{/if}
	</div>

	{#if error}
		<p id={errorId} class="ui-msg ui-msg-error" role="alert">{error}</p>
	{:else if hint}
		<p id={hintId} class="ui-msg ui-msg-hint">{hint}</p>
	{/if}
</div>

<style>
	.ui-field {
		display: grid;
		gap: 6px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-date-box {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: flex;
		align-items: center;
		gap: 6px;
		height: 44px;
		padding: 0 12px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
	}

	.ui-date-box:focus-within:not(.is-disabled) {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-focus-border, var(--ui-border, #2b0f54));
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent, #ffbfea) 40%, transparent);
	}

	.ui-date-box:has(:focus-visible):not(.is-disabled) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-date-box.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-date-box.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-date-box.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		font-size: 0.95rem;
		outline: none;
		color-scheme: light dark;
	}

	input:disabled {
		cursor: not-allowed;
	}

	.ui-clear-btn {
		border: 0;
		background: transparent;
		color: var(--ui-muted, #6b4718);
		font-size: 1.1rem;
		line-height: 1;
		padding: 2px 6px;
		border-radius: 5px;
		cursor: pointer;
	}

	.ui-clear-btn:hover {
		background: var(--ui-surface-hover, #f5dbe7);
		color: var(--ui-ink, #2b0f54);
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
