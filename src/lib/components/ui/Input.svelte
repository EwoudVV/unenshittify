<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { joinIds } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props extends Omit<HTMLInputAttributes, 'size' | 'value'> {
		value?: string;
		type?: 'text' | 'email' | 'password' | 'search' | 'url' | 'tel' | 'number';
		label?: string;
		hint?: string;
		error?: string;
		prefix?: string;
		suffix?: string;
		size?: 'sm' | 'md' | 'lg';
		clearable?: boolean;
		wobble?: WobbleMode;
	}

	let {
		value = $bindable(''),
		type = 'text',
		label = '',
		hint = '',
		error = '',
		prefix = '',
		suffix = '',
		size = 'md',
		clearable = false,
		wobble = 'off',
		disabled = false,
		readonly = false,
		required = false,
		placeholder = '',
		id: customId,
		'aria-describedby': externalDescribedBy,
		'aria-invalid': externalInvalid,
		class: className = '',
		...rest
	}: Props = $props();

	const autoId = $props.id();
	const inputId = $derived(customId ?? autoId);
	let inputEl: HTMLInputElement | undefined = $state();
	let showPassword = $state(false);
	const wob = createWobbleState(() => wobble);
	const resolvedType = $derived(type === 'password' && showPassword ? 'text' : type);
	const describedBy = $derived(
		joinIds(error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined, externalDescribedBy)
	);
	const resolvedInvalid = $derived(error ? 'true' : externalInvalid || undefined);
</script>

<div class="ui-field {className}">
	{#if label}
		<label class="ui-label" for={inputId}>
			{label}
			{#if required}<span class="ui-req" aria-hidden="true">*</span>{/if}
		</label>
	{/if}

	<div
		class="ui-input-box ui-input-{size}"
		class:is-invalid={Boolean(error)}
		class:is-disabled={disabled}
		class:is-readonly={readonly}
		class:has-wobble={wob.active}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 1.65 : 1.5} />
		{/if}
		{#if prefix}
			<span class="ui-affix">{prefix}</span>
		{/if}

		<input
			bind:this={inputEl}
			id={inputId}
			type={resolvedType}
			bind:value
			{placeholder}
			{disabled}
			{readonly}
			{required}
			aria-required={required || undefined}
			aria-invalid={resolvedInvalid}
			aria-describedby={describedBy}
			onpointerdown={() => !disabled && wob.onpointerdown()}
			onkeydown={() => wob.onkeydown(false)}
			{...rest}
		/>

		{#if clearable && value && !disabled && !readonly}
			<button
				type="button"
				class="ui-icon-btn"
				onpointerdown={wob.onpointerdown}
				onclick={() => {
					value = '';
					inputEl?.focus();
				}}
				aria-label={label ? `Clear ${label}` : 'Clear input'}
			>
				<SvgIcon def={ICON_CLOSE} size={14} />
			</button>
		{/if}

		{#if type === 'password'}
			<button
				type="button"
				class="ui-text-btn"
				aria-pressed={showPassword}
				aria-controls={inputId}
				onpointerdown={() => !disabled && wob.onpointerdown()}
				onclick={() => (showPassword = !showPassword)}
				aria-label={showPassword ? 'Hide password' : 'Show password'}
			>
				{showPassword ? 'hide' : 'show'}
			</button>
		{:else if suffix}
			<span class="ui-affix">{suffix}</span>
		{/if}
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
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}

	.ui-req {
		color: var(--ui-danger, #c62828);
	}

	.ui-input-box {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 12px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease,
			box-shadow 0.15s ease;
	}

	.ui-input-box:focus-within:not(.is-disabled) {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-focus-border, var(--ui-border, #2b0f54));
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent, #ffbfea) 40%, transparent);
	}

	.ui-input-box:has(:focus-visible):not(.is-disabled) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-input-box.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-input-box.has-wobble,
	.ui-input-box.has-wobble:focus-within:not(.is-disabled) {
		background: transparent;
		border-color: transparent;
		box-shadow: none;
	}

	.ui-input-box.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.ui-input-sm {
		height: 36px;
		font-size: 0.875rem;
	}

	.ui-input-md {
		height: 44px;
		font-size: 1rem;
	}

	.ui-input-lg {
		height: 52px;
		font-size: 1.075rem;
	}

	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		outline: none;
	}

	input::placeholder {
		color: var(--ui-muted, #6b4718);
		opacity: 0.85;
	}

	input:disabled {
		cursor: not-allowed;
	}

	.ui-affix {
		color: var(--ui-muted, #6b4718);
		font-size: 0.875rem;
		font-weight: 500;
		user-select: none;
		white-space: nowrap;
	}

	.ui-icon-btn,
	.ui-text-btn {
		border: 0;
		background: transparent;
		color: var(--ui-muted, #6b4718);
		font: inherit;
		font-size: 0.8rem;
		font-weight: 600;
		padding: 2px 6px;
		border-radius: 5px;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	@media (max-width: 640px), (pointer: coarse) {
		.ui-input-sm {
			font-size: 16px;
		}
		.ui-input-md {
			font-size: max(16px, 1rem);
		}
		.ui-input-lg {
			font-size: max(16px, 1.075rem);
		}
		input {
			font-size: max(16px, 1em);
		}
	}

	@media (pointer: coarse) {
		.ui-input-sm,
		.ui-input-md {
			min-height: 44px;
		}
		.ui-icon-btn,
		.ui-text-btn {
			min-width: 36px;
			min-height: 36px;
			display: inline-flex;
			align-items: center;
			justify-content: center;
		}
	}

	.ui-icon-btn {
		font-size: 1.1rem;
		line-height: 1;
		padding: 2px 5px;
	}

	.ui-icon-btn:hover,
	.ui-text-btn:hover {
		background: var(--ui-surface-hover, #f5dbe7);
		color: var(--ui-ink, #2b0f54);
	}

	.ui-msg {
		margin: 0;
		font-size: 0.82rem;
		line-height: 1.35;
	}

	.ui-msg-hint {
		color: var(--ui-muted, #6b4718);
	}

	.ui-msg-error {
		color: var(--ui-danger, #c62828);
		font-weight: 600;
	}
</style>
