<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import { joinIds } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props extends Omit<HTMLTextareaAttributes, 'value'> {
		value?: string;
		label?: string;
		hint?: string;
		error?: string;
		showCount?: boolean;
		autoResize?: boolean;
		wobble?: WobbleMode;
	}

	let {
		value = $bindable(''),
		label = '',
		hint = '',
		error = '',
		rows = 4,
		maxlength,
		showCount = false,
		autoResize = false,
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
	const textareaId = $derived(customId ?? autoId);
	let el: HTMLTextAreaElement | undefined = $state();
	const wob = createWobbleState(() => wobble);

	$effect(() => {
		if (!autoResize || !el) return;
		void value;
		el.style.height = 'auto';
		el.style.height = `${el.scrollHeight}px`;
	});

	const describedBy = $derived(
		joinIds(
			error ? `${textareaId}-error` : hint ? `${textareaId}-hint` : undefined,
			externalDescribedBy
		)
	);
	const resolvedInvalid = $derived(error ? 'true' : externalInvalid || undefined);
</script>

<div class="ui-field {className}">
	{#if label}
		<label class="ui-label" for={textareaId}>
			{label}
			{#if required}<span class="ui-req" aria-hidden="true">*</span>{/if}
		</label>
	{/if}

	<div
		class="ui-textarea-box"
		class:is-invalid={Boolean(error)}
		class:is-disabled={disabled}
		class:has-wobble={wob.active}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 1.0 : 0.75} />
		{/if}
		<textarea
			bind:this={el}
			id={textareaId}
			bind:value
			{rows}
			{maxlength}
			{placeholder}
			{disabled}
			{readonly}
			{required}
			class:is-autoresize={autoResize}
			aria-required={required || undefined}
			aria-invalid={resolvedInvalid}
			aria-describedby={describedBy}
			onpointerdown={() => !disabled && wob.onpointerdown()}
			onkeydown={() => wob.onkeydown(false)}
			{...rest}></textarea>
	</div>

	<div class="ui-footer">
		{#if error}
			<p class="ui-msg ui-msg-error" id="{textareaId}-error" role="alert">{error}</p>
		{:else if hint}
			<p class="ui-msg ui-msg-hint" id="{textareaId}-hint">{hint}</p>
		{:else}
			<span></span>
		{/if}

		{#if showCount}
			<span class="ui-count">
				{value.length}{#if maxlength}
					/ {maxlength}{/if}
			</span>
		{/if}
	</div>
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

	.ui-req {
		color: var(--ui-danger, #c62828);
	}

	.ui-textarea-box {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease,
			box-shadow 0.15s ease;
	}

	.ui-textarea-box:focus-within:not(.is-disabled) {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-focus-border, var(--ui-border, #2b0f54));
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent, #ffbfea) 40%, transparent);
	}

	.ui-textarea-box:has(:focus-visible):not(.is-disabled) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-textarea-box.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-textarea-box.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-textarea-box.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	textarea {
		display: block;
		width: 100%;
		padding: 10px 12px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		border: 0;
		font: inherit;
		font-size: 1rem;
		line-height: 1.45;
		resize: vertical;
		outline: none;
	}

	textarea.is-autoresize {
		resize: none;
		overflow: hidden;
	}

	textarea::placeholder {
		color: var(--ui-muted, #6b4718);
		opacity: 0.85;
	}

	textarea:disabled {
		cursor: not-allowed;
	}

	@media (max-width: 640px), (pointer: coarse) {
		textarea {
			font-size: max(16px, 1rem);
		}
	}

	.ui-footer {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 12px;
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

	.ui-count {
		font-size: 0.78rem;
		color: var(--ui-muted, #6b4718);
		white-space: nowrap;
	}
</style>
