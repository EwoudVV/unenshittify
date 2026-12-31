<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHECK, ICON_MINUS } from './builtin-icons.ts';
	import { joinIds } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		checked?: boolean;
		indeterminate?: boolean;
		label?: string;
		description?: string;
		disabled?: boolean;
		wobble?: WobbleMode;
		error?: string;
		id?: string;
		class?: string;
	}

	let {
		checked = $bindable(false),
		indeterminate = $bindable(false),
		label = '',
		description = '',
		disabled = false,
		wobble = 'off',
		error = '',
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const checkId = $derived(customId ?? autoId);
	let inputEl: HTMLInputElement | undefined = $state();
	const wob = createWobbleState(() => wobble);

	const describedBy = $derived(
		joinIds(description ? `${checkId}-desc` : undefined, error ? `${checkId}-error` : undefined)
	);

	$effect(() => {
		if (inputEl) inputEl.indeterminate = indeterminate;
	});

	function handleChange() {
		indeterminate = false;
	}
</script>

<div class="ui-check-wrap {className}">
	<label
		class="ui-check-row"
		class:is-disabled={disabled}
		for={checkId}
		onpointerdown={wob.onpointerdown}
	>
		<span class="ui-check-ctrl">
			<input
				bind:this={inputEl}
				id={checkId}
				type="checkbox"
				bind:checked
				{disabled}
				aria-checked={indeterminate ? 'mixed' : undefined}
				aria-labelledby={label ? `${checkId}-label` : undefined}
				aria-describedby={describedBy}
				aria-invalid={error ? 'true' : undefined}
				onchange={handleChange}
				onkeydown={(e) => {
					if (e.key === ' ') wob.onkeydown(true);
				}}
				onkeyup={wob.onkeyup}
			/>
			<span
				class="ui-box"
				class:is-checked={checked || indeterminate}
				class:is-invalid={Boolean(error)}
				class:has-wobble={wob.active}
				aria-hidden="true"
			>
				{#if wob.active}
					<Wobble radius={7} jitter={wobble === 'interact' ? 0.85 : 0.6} />
				{/if}
				{#if indeterminate}
					<span class="ui-check-icon"><SvgIcon def={ICON_MINUS} size={15} /></span>
				{:else if checked}
					<span class="ui-check-icon"><SvgIcon def={ICON_CHECK} size={15} /></span>
				{/if}
			</span>
		</span>

		{#if label || description}
			<span class="ui-copy">
				{#if label}<span class="ui-label" id="{checkId}-label">{label}</span>{/if}
				{#if description}<span class="ui-desc" id="{checkId}-desc">{description}</span>{/if}
			</span>
		{/if}
	</label>

	{#if error}
		<p class="ui-msg-error" id="{checkId}-error" role="alert">{error}</p>
	{/if}
</div>

<style>
	.ui-check-wrap {
		display: grid;
		gap: 4px;
		font-family: var(--ui-font, inherit);
	}

	.ui-check-row {
		display: inline-flex;
		align-items: flex-start;
		gap: 10px;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		user-select: none;
	}

	.ui-check-row.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.ui-check-ctrl {
		position: relative;
		width: 22px;
		height: 22px;
		flex: none;
		margin-top: 1px;
	}

	input {
		position: absolute;
		inset: 0;
		opacity: 0;
		margin: 0;
		cursor: inherit;
	}

	@media (pointer: coarse) {
		input {
			inset: -11px;
		}
	}

	.ui-box {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius-sm, 7px);
		background-clip: padding-box;
		color: var(--ui-accent-ink, #2b0f54);
		transition:
			transform 0.16s ease-out,
			background-color 0.12s ease,
			border-color 0.12s ease;
		transition:
			transform 0.34s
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
				),
			background-color 0.12s ease,
			border-color 0.12s ease;
	}

	.ui-check-row:active:not(.is-disabled) .ui-box {
		transform: scale(0.92, 0.88);
		transition-duration: 0.08s, 0.12s, 0.12s;
		transition-timing-function: ease-out, ease, ease;
	}

	.ui-check-icon {
		display: grid;
		place-items: center;
		animation: ui-check-pop 0.18s ease-out both;
		animation: ui-check-pop 0.32s
			linear(
				0,
				0.141 7.1%,
				0.424 14.3%,
				0.701 21.4%,
				0.907 28.6%,
				1.028 35.7%,
				1.077 42.9%,
				1.081 50%,
				1.063 57.1%,
				1.038 64.3%,
				1.017 71.4%,
				1.003 78.6%,
				0.995 85.7%,
				0.993 92.9%,
				1
			)
			both;
	}

	@keyframes ui-check-pop {
		0% {
			opacity: 0;
			scale: 0.45 0.35;
		}
		55% {
			opacity: 1;
			scale: 1.15 0.9;
		}
		100% {
			opacity: 1;
			scale: 1 1;
		}
	}

	:global([data-ui-motion='reduced']) .ui-check-icon,
	:global([data-ui-motion='reduced']) .ui-box {
		animation: none !important;
		transition: none !important;
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-check-icon,
		.ui-box {
			animation: none !important;
			transition: none !important;
		}
	}

	.ui-box.is-checked {
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-selected-border, var(--ui-border, #2b0f54));
	}

	.ui-box.is-invalid {
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-box.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	input:focus-visible + .ui-box {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 3px;
	}

	.ui-copy {
		display: grid;
		gap: 2px;
	}

	.ui-label {
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
		line-height: 1.3;
	}

	.ui-desc {
		font-size: 0.84rem;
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
