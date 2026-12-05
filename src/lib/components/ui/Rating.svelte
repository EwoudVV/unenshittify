<script lang="ts">
	import Icon, { type PixelIconName } from './Icon.svelte';

	interface Props {
		value?: number;
		max?: number;
		allowHalf?: boolean;
		clearable?: boolean;
		readonly?: boolean;
		disabled?: boolean;
		icon?: PixelIconName;
		size?: 'sm' | 'md' | 'lg';
		label?: string;
		showValue?: boolean;
		onChange?: (value: number) => void;
		class?: string;
	}

	let {
		value = $bindable(0),
		max = 5,
		allowHalf = false,
		clearable = true,
		readonly = false,
		disabled = false,
		icon = 'star',
		size = 'md',
		label = '',
		showValue = true,
		onChange,
		class: className = ''
	}: Props = $props();

	let hoverValue = $state<number | null>(null);

	const safeMax = $derived(Math.max(3, Math.min(10, Math.round(max))));
	const displayValue = $derived(hoverValue ?? value);
	const iconPx = $derived(size === 'sm' ? 16 : size === 'lg' ? 26 : 20);
	const stepSize = $derived(allowHalf ? 0.5 : 1);

	function commit(next: number) {
		if (readonly || disabled) return;
		const clamped = Math.max(0, Math.min(safeMax, next));
		const finalVal = clearable && clamped === value ? 0 : clamped;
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
		if (!allowHalf) {
			commit(index);
			return;
		}
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const isLeft = e.clientX - rect.left < rect.width / 2;
		commit(isLeft ? index - 0.5 : index);
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (readonly || disabled) return;
		if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
			e.preventDefault();
			const next = Math.min(safeMax, Math.round((value + stepSize) * 2) / 2);
			value = next;
			onChange?.(next);
		} else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
			e.preventDefault();
			const next = Math.max(0, Math.round((value - stepSize) * 2) / 2);
			value = next;
			onChange?.(next);
		} else if (e.key === 'Home') {
			e.preventDefault();
			value = 0;
			onChange?.(0);
		} else if (e.key === 'End') {
			e.preventDefault();
			value = safeMax;
			onChange?.(safeMax);
		}
	}
</script>

<div class="ui-rating-wrap {className}" class:is-disabled={disabled}>
	{#if label}
		<span class="ui-rating-label">{label}</span>
	{/if}

	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="ui-rating-track ui-rating-{size}"
		class:is-readonly={readonly}
		role="slider"
		aria-label={label || 'Rating'}
		aria-valuemin={0}
		aria-valuemax={safeMax}
		aria-valuenow={value}
		aria-readonly={readonly}
		aria-disabled={disabled}
		tabindex={readonly || disabled ? -1 : 0}
		onkeydown={handleKeyDown}
		onpointerleave={() => (hoverValue = null)}
	>
		{#each Array.from({ length: safeMax }, (_, i) => i + 1) as idx (idx)}
			{@const fill = fillState(idx)}
			<button
				type="button"
				class="ui-rate-btn is-{fill}"
				{disabled}
				tabindex={-1}
				aria-label="Rate {idx} of {safeMax}"
				onpointermove={(e) => handlePointerMove(e, idx)}
				onclick={(e) => handleClick(e, idx)}
			>
				<span class="ui-rate-base" aria-hidden="true">
					<Icon name={icon} size={iconPx} />
				</span>
				{#if fill !== 'empty'}
					<span class="ui-rate-fill" class:is-half={fill === 'half'} aria-hidden="true">
						<Icon name={icon} size={iconPx} />
					</span>
				{/if}
			</button>
		{/each}

		{#if showValue}
			<span class="ui-rating-pill">
				<strong>{Number.isInteger(displayValue) ? displayValue : displayValue.toFixed(1)}</strong>
				<span>/ {safeMax}</span>
			</span>
		{/if}
	</div>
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

	.ui-rating-track:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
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
</style>
