<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	export interface RadioOption {
		value: string;
		label: string;
		description?: string;
		disabled?: boolean;
	}

	interface Props {
		value?: string;
		options: RadioOption[];
		label?: string;
		orientation?: 'vertical' | 'horizontal';
		variant?: 'default' | 'card';
		disabled?: boolean;
		wobble?: WobbleMode;
		error?: string;
		name?: string;
		class?: string;
	}

	let {
		value = $bindable(''),
		options,
		label = '',
		orientation = 'vertical',
		variant = 'default',
		disabled = false,
		wobble = 'off',
		error = '',
		name,
		class: className = ''
	}: Props = $props();

	const baseId = $props.id();
	const groupName = $derived(name ?? baseId);
	const wob = createWobbleState(() => wobble);
</script>

<fieldset class="ui-radio-group {className}">
	{#if label}
		<legend id="{baseId}-label" class="ui-legend">{label}</legend>
	{/if}

	<div
		class="ui-list ui-list-{orientation}"
		role="radiogroup"
		aria-labelledby={label ? `${baseId}-label` : undefined}
		aria-describedby={error ? `${baseId}-error` : undefined}
		aria-orientation={orientation}
		aria-invalid={error ? 'true' : undefined}
	>
		{#each options as opt, i (opt.value)}
			{@const isDisabled = disabled || Boolean(opt.disabled)}
			{@const isSelected = value === opt.value}
			<label
				class="ui-radio-item"
				class:is-card={variant === 'card'}
				class:is-selected={isSelected}
				class:is-disabled={isDisabled}
				class:has-wobble={wob.active && variant === 'card' && isSelected}
			>
				{#if wob.active && variant === 'card' && isSelected}
					<Wobble radius={10} jitter={wobble === 'interact' ? 0.95 : 0.7} />
				{/if}
				<span class="ui-radio-ctrl">
					<input
						type="radio"
						name={groupName}
						value={opt.value}
						bind:group={value}
						disabled={isDisabled}
						aria-labelledby="{baseId}-opt-{i}-label"
						aria-describedby={opt.description ? `${baseId}-opt-${i}-desc` : undefined}
						onpointerdown={() => !isDisabled && wob.onpointerdown()}
						onkeydown={(e) => {
							if (e.key.startsWith('Arrow') || e.key === ' ') wob.onkeydown(false);
						}}
					/>
					<span
						class="ui-circle"
						class:is-checked={isSelected}
						class:has-wobble={wob.active && variant === 'default' && isSelected}
						aria-hidden="true"
					>
						{#if wob.active && variant === 'default' && isSelected}
							<Wobble radius={99} jitter={wobble === 'interact' ? 0.85 : 0.6} />
						{/if}
						{#if isSelected}<span class="ui-dot"></span>{/if}
					</span>
				</span>

				<span class="ui-copy">
					<span class="ui-opt-label" id="{baseId}-opt-{i}-label">{opt.label}</span>
					{#if opt.description}
						<span class="ui-opt-desc" id="{baseId}-opt-{i}-desc">{opt.description}</span>
					{/if}
				</span>
			</label>
		{/each}
	</div>

	{#if error}
		<p class="ui-msg-error" id="{baseId}-error" role="alert">{error}</p>
	{/if}
</fieldset>

<style>
	.ui-radio-group {
		border: 0;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 8px;
		font-family: var(--ui-font, inherit);
	}

	.ui-legend {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
		margin-bottom: 4px;
		padding: 0;
	}

	.ui-list {
		display: flex;
		gap: 10px;
	}

	.ui-list-vertical {
		flex-direction: column;
	}

	.ui-list-horizontal {
		flex-direction: row;
		flex-wrap: wrap;
		gap: 16px;
	}

	.ui-radio-item {
		position: relative;
		isolation: isolate;
		display: inline-flex;
		align-items: flex-start;
		gap: 10px;
		cursor: pointer;
		user-select: none;
	}

	.ui-radio-item.is-card {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border-soft, rgba(43, 15, 84, 0.28));
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		padding: 12px 14px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease;
	}

	.ui-radio-item.is-card.is-selected {
		--fill: var(
			--ui-selected-bg,
			color-mix(in srgb, var(--ui-accent, #ffbfea) 25%, var(--ui-surface, #ffffff))
		);
		--wobble-stroke: var(--ui-selected-card-border, var(--ui-border, #2b0f54));
	}

	.ui-radio-item.is-card.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-radio-item.is-disabled {
		opacity: 0.52;
		cursor: not-allowed;
	}

	.ui-radio-ctrl {
		width: 20px;
		height: 20px;
		flex: none;
		margin-top: 2px;
	}

	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		margin: 0;
		cursor: inherit;
		z-index: 2;
	}

	.ui-circle {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: 9999px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		background-clip: padding-box;
		transition: background-color 0.12s ease;
	}

	.ui-circle.is-checked {
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-selected-border, var(--ui-border, #2b0f54));
	}

	.ui-circle.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-dot {
		width: 8px;
		height: 8px;
		border-radius: 9999px;
		background: var(--ui-accent-ink, #2b0f54);
	}

	input:focus-visible + .ui-circle {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 3px;
	}

	.ui-copy {
		display: grid;
		gap: 2px;
	}

	.ui-opt-label {
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
		line-height: 1.3;
	}

	.ui-opt-desc {
		font-size: 0.83rem;
		color: var(--ui-muted, #6b4718);
		line-height: 1.35;
	}

	.ui-msg-error {
		margin: 0;
		font-size: 0.82rem;
		color: var(--ui-danger, #c62828);
		font-weight: 600;
	}
</style>
