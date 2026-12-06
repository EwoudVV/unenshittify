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
					<SvgIcon def={ICON_MINUS} size={15} />
				{:else if checked}
					<SvgIcon def={ICON_CHECK} size={15} />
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
			background-color 0.12s ease,
			border-color 0.12s ease;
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
