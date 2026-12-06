<script lang="ts">
	import LazyIcon from './LazyIcon.svelte';
	import type { PixelIconName } from './pixelarticons.ts';
	import { joinIds } from './a11y.ts';

	interface Props {
		value?: number;
		max?: number;
		allowHalf?: boolean;
		clearable?: boolean;
		readonly?: boolean;
		required?: boolean;
		disabled?: boolean;
		icon?: PixelIconName;
		size?: 'sm' | 'md' | 'lg';
		label?: string;
		hint?: string;
		error?: string;
		showValue?: boolean;
		onChange?: (value: number) => void;
		id?: string;
		class?: string;
	}

	let {
		value = $bindable(0),
		max = 5,
		allowHalf = false,
		clearable = true,
		readonly = false,
		required = false,
		disabled = false,
		icon = 'star',
		size = 'md',
		label = '',
		hint = '',
		error = '',
		showValue = true,
		onChange,
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const ratingId = $derived(customId ?? autoId);
	const labelId = $derived(`${ratingId}-label`);
	const hintId = $derived(`${ratingId}-hint`);
	const errorId = $derived(`${ratingId}-error`);
	const describedBy = $derived(joinIds(error && errorId, !error && hint && hintId));

	let hoverValue = $state<number | null>(null);
	let radioEls: (HTMLButtonElement | undefined)[] = $state([]);

	const safeMax = $derived(Math.max(3, Math.min(10, Math.round(max))));
	const displayValue = $derived(hoverValue ?? value);
	const iconPx = $derived(size === 'sm' ? 16 : size === 'lg' ? 26 : 20);
	const checkedStar = $derived(value > 0 ? Math.max(1, Math.min(safeMax, Math.ceil(value))) : 0);
	const tabStopStar = $derived(checkedStar > 0 ? checkedStar : 1);

	function commit(next: number, allowClear = clearable) {
		if (readonly || disabled) return;
		const clamped = Math.max(0, Math.min(safeMax, next));
		const finalVal = allowClear && clamped === value ? 0 : clamped;
		value = finalVal;
		onChange?.(finalVal);
	}

	function fillState(index: number): 'full' | 'half' | 'empty' {
		const diff = displayValue - (index - 1);
		if (diff >= 1) return 'full';
		if (allowHalf && diff >= 0.5) return 'half';
		return 'empty';
	}

	function handlePointerMove(e: PointerEvent, index: number) {
		if (readonly || disabled) return;
		if (!allowHalf) {
			hoverValue = index;
			return;
		}
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const isLeft = e.clientX - rect.left < rect.width / 2;
		hoverValue = isLeft ? index - 0.5 : index;
	}

	function handleClick(e: MouseEvent, index: number) {
		if (readonly || disabled) return;
		if (!allowHalf || e.detail === 0) {
			commit(index);
			return;
		}
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const isLeft = e.clientX - rect.left < rect.width / 2;
		commit(isLeft ? index - 0.5 : index);
	}

	function handleRadioKeyDown(e: KeyboardEvent, index: number) {
		if (readonly || disabled) return;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
			e.preventDefault();
			if (allowHalf) {
				const next = value >= safeMax ? 0.5 : Math.min(safeMax, Math.round((value + 0.5) * 2) / 2);
				commit(next, false);
				radioEls[Math.max(1, Math.ceil(next)) - 1]?.focus();
			} else {
				const next = (index % safeMax) + 1;
				commit(next, false);
				radioEls[next - 1]?.focus();
			}
		} else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (allowHalf) {
				const next = value <= 0.5 ? safeMax : Math.max(0.5, Math.round((value - 0.5) * 2) / 2);
				commit(next, false);
				radioEls[Math.max(1, Math.ceil(next)) - 1]?.focus();
			} else {
				const next = ((index - 2 + safeMax) % safeMax) + 1;
				commit(next, false);
				radioEls[next - 1]?.focus();
			}
		} else if (e.key === 'Home') {
			e.preventDefault();
			const next = allowHalf ? 0.5 : 1;
			commit(next, false);
			radioEls[0]?.focus();
		} else if (e.key === 'End') {
			e.preventDefault();
			commit(safeMax, false);
			radioEls[safeMax - 1]?.focus();
		} else if ((e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') && clearable) {
			e.preventDefault();
			commit(0, false);
			radioEls[0]?.focus();
		}
	}
</script>

<div class="ui-rating-wrap {className}" class:is-disabled={disabled}>
	{#if label}
		<span id={labelId} class="ui-rating-label">{label}</span>
	{/if}

	<div
		id={ratingId}
		class="ui-rating-track ui-rating-{size}"
		class:is-readonly={readonly}
		class:is-invalid={Boolean(error)}
		role="radiogroup"
		tabindex={-1}
		aria-labelledby={label ? labelId : undefined}
		aria-label={label ? undefined : 'Rating'}
		aria-describedby={describedBy}
		aria-invalid={error ? 'true' : undefined}
		aria-required={required || undefined}
		aria-readonly={readonly || undefined}
		aria-disabled={disabled || undefined}
		onpointerleave={() => (hoverValue = null)}
	>
		{#each Array.from({ length: safeMax }, (_, i) => i + 1) as idx (idx)}
			{@const fill = fillState(idx)}
			{@const isChecked = idx === checkedStar}
			<button
				bind:this={radioEls[idx - 1]}
				type="button"
				role="radio"
				aria-checked={isChecked}
				class="ui-rate-btn is-{fill}"
				{disabled}
				tabindex={disabled ? -1 : idx === tabStopStar ? 0 : -1}
				aria-label="{idx} {idx === 1 ? 'star' : 'stars'}"
				onpointermove={(e) => handlePointerMove(e, idx)}
				onkeydown={(e) => handleRadioKeyDown(e, idx)}
				onclick={(e) => handleClick(e, idx)}
			>
				<span class="ui-rate-base" aria-hidden="true">
					<LazyIcon name={icon} size={iconPx} />
				</span>
				{#if fill !== 'empty'}
					<span class="ui-rate-fill" class:is-half={fill === 'half'} aria-hidden="true">
						<LazyIcon name={icon} size={iconPx} />
					</span>
				{/if}
			</button>
		{/each}

		{#if showValue}
			<span class="ui-rating-pill" aria-hidden="true">
				<strong>{Number.isInteger(displayValue) ? displayValue : displayValue.toFixed(1)}</strong>
				<span>/ {safeMax}</span>
			</span>
		{/if}
	</div>

	{#if error}
		<p id={errorId} class="ui-msg ui-msg-error" role="alert">{error}</p>
	{:else if hint}
		<p id={hintId} class="ui-msg ui-msg-hint">{hint}</p>
	{/if}
</div>

<style>
	.ui-rating-wrap {
		display: inline-grid;
		gap: 6px;
		font-family: var(--ui-font, inherit);
	}

	.ui-rating-wrap.is-disabled {
		opacity: 0.5;
	}

	.ui-rating-label {
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-rating-track {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 5px;
		padding: 5px 8px;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		outline: none;
	}

	.ui-rating-track.is-invalid {
		border-color: var(--ui-danger, #c62828);
		background: var(--ui-danger-bg, #fff0f0);
	}

	.ui-rate-btn {
		position: relative;
		display: grid;
		place-items: center;
		padding: 4px;
		border: 1.5px solid transparent;
		border-radius: var(--ui-radius-sm, 7px);
		background: transparent;
		cursor: pointer;
		transition:
			transform 0.14s cubic-bezier(0.22, 1, 0.36, 1),
			background-color 0.14s ease,
			border-color 0.14s ease;
	}

	.ui-rate-btn:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-rating-sm .ui-rate-btn {
		padding: 3px;
	}
	.ui-rating-lg .ui-rate-btn {
		padding: 5px;
	}

	.ui-rating-track:not(.is-readonly) .ui-rate-btn:hover:not(:disabled) {
		transform: translateY(-2px) scale(1.1);
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 70%, transparent);
	}

	.ui-rate-btn.is-full,
	.ui-rate-btn.is-half {
		background: color-mix(in srgb, var(--ui-accent, #ffbfea) 26%, transparent);
		border-color: color-mix(in srgb, var(--ui-border, #2b0f54) 30%, transparent);
	}

	.ui-rate-btn:disabled {
		cursor: not-allowed;
	}

	.ui-rate-base {
		grid-area: 1 / 1;
		display: grid;
		place-items: center;
		color: var(--ui-border-soft, #d5c6bd);
		opacity: 0.72;
	}

	.ui-rate-fill {
		grid-area: 1 / 1;
		display: grid;
		place-items: center;
		color: var(--ui-ink, #2b0f54);
		filter: drop-shadow(0 1px 0 var(--ui-accent, #ffbfea));
	}

	.ui-rate-fill.is-half {
		clip-path: inset(0 50% 0 0);
	}

	:global([data-ui-mode='dark']) .ui-rate-fill {
		color: var(--ui-accent, #7655f2);
		filter: drop-shadow(0 0 6px color-mix(in srgb, var(--ui-accent, #7655f2) 45%, transparent));
	}

	.ui-rating-pill {
		display: inline-flex;
		align-items: baseline;
		gap: 3px;
		margin-left: 4px;
		padding: 3px 8px;
		border-radius: 9999px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-bg, #fff5ed);
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.78rem;
		font-variant-numeric: tabular-nums;
		color: var(--ui-muted, #6b4718);
	}

	.ui-rating-pill strong {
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
