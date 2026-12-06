<script lang="ts">
	import { createSmoothedValue } from './motion.svelte.ts';

	interface Props {
		value?: number;
		max?: number;
		label?: string;
		showValue?: boolean;
		variant?: 'solid' | 'segmented' | 'striped' | 'indeterminate';
		segments?: number;
		thickness?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
		tone?: 'accent' | 'ink' | 'success' | 'danger';
		rounded?: boolean;
		autoIncrement?: boolean;
		autoStep?: number;
		autoIntervalMs?: number;
		autoLoop?: boolean;
		class?: string;
	}

	let {
		value = $bindable(45),
		max = 100,
		label = '',
		showValue = true,
		variant = 'solid',
		segments = 8,
		thickness = 'md',
		tone = 'accent',
		rounded = true,
		autoIncrement = false,
		autoStep = 2,
		autoIntervalMs = 120,
		autoLoop = true,
		class: className = ''
	}: Props = $props();

	const labelId = $props.id();
	const smooth = createSmoothedValue(
		() => value,
		() => autoIncrement,
		() => autoIntervalMs
	);

	const pct = $derived(max > 0 ? Math.min(100, Math.max(0, (smooth.current / max) * 100)) : 0);
	const clampedVal = $derived(Math.round(Math.min(max, Math.max(0, value))));
	const valueText = $derived(variant === 'indeterminate' ? 'Working' : `${Math.round(pct)}%`);
	const segCount = $derived(Math.min(20, Math.max(2, Math.round(segments))));

	// Auto-increment timer when enabled (skipped in indeterminate mode)
	$effect(() => {
		if (!autoIncrement || variant === 'indeterminate') return;
		const ms = Math.max(40, autoIntervalMs);
		const id = setInterval(() => {
			if (value >= max) {
				if (autoLoop) value = 0;
			} else {
				value = Math.min(max, Number((value + autoStep).toFixed(2)));
			}
		}, ms);
		return () => clearInterval(id);
	});
</script>

<div class="ui-prog-wrap {className}">
	{#if label || showValue}
		<div class="ui-prog-head">
			{#if label}
				<span id={labelId} class="ui-prog-label">{label}</span>
			{:else}
				<span></span>
			{/if}
			{#if showValue}
				<span class="ui-prog-val" aria-hidden="true">
					{variant === 'indeterminate' ? 'Working...' : `${Math.round(pct)}%`}
				</span>
			{/if}
		</div>
	{/if}

	{#if variant === 'segmented'}
		<div
			class="ui-prog-segs ui-prog-h-{thickness} ui-prog-tone-{tone}"
			class:is-square={!rounded}
			role="progressbar"
			aria-labelledby={label ? labelId : undefined}
			aria-label={label ? undefined : 'Progress'}
			aria-valuemin={0}
			aria-valuemax={max}
			aria-valuenow={clampedVal}
			aria-valuetext={valueText}
		>
			{#each Array.from({ length: segCount }, (_, i) => i) as i (i)}
				{@const segStart = (i / segCount) * 100}
				{@const segSpan = 100 / segCount}
				{@const fillPct = Math.max(0, Math.min(100, ((pct - segStart) / segSpan) * 100))}
				<span class="ui-prog-seg" aria-hidden="true">
					<span class="ui-prog-seg-fill" style:width="{fillPct}%"></span>
				</span>
			{/each}
		</div>
	{:else}
		<div
			class="ui-prog-track ui-prog-h-{thickness} ui-prog-tone-{tone}"
			class:is-square={!rounded}
			role="progressbar"
			aria-labelledby={label ? labelId : undefined}
			aria-label={label ? undefined : 'Progress'}
			aria-valuemin={0}
			aria-valuemax={max}
			aria-valuenow={variant === 'indeterminate' ? undefined : clampedVal}
			aria-valuetext={valueText}
			aria-busy={variant === 'indeterminate' || undefined}
		>
			<div class="ui-prog-clip" aria-hidden="true">
				<div
					class="ui-prog-bar"
					class:is-striped={variant === 'striped'}
					class:is-indeterminate={variant === 'indeterminate'}
					style:width={variant === 'indeterminate' ? '38%' : `${pct}%`}
				></div>
			</div>
		</div>
	{/if}
</div>

<style>
	.ui-prog-wrap {
		display: grid;
		gap: 7px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-prog-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.ui-prog-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-prog-val {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--ui-muted, #6b4718);
		font-variant-numeric: tabular-nums;
	}

	.ui-prog-h-xs {
		--pg-h: 6px;
	}
	.ui-prog-h-sm {
		--pg-h: 10px;
	}
	.ui-prog-h-md {
		--pg-h: 14px;
	}
	.ui-prog-h-lg {
		--pg-h: 20px;
	}
	.ui-prog-h-xl {
		--pg-h: 26px;
	}

	.ui-prog-tone-accent {
		--pg-fill: var(--ui-accent, #ffbfea);
		--pg-border: var(--ui-accent-border, var(--ui-border, #2b0f54));
		--pg-track: var(--ui-accent-track, var(--ui-surface-muted, #f1e6dc));
	}
	.ui-prog-tone-ink {
		--pg-fill: var(--ui-ink, #2b0f54);
		--pg-border: var(--ui-border, #2b0f54);
		--pg-track: var(--ui-surface-muted, #f1e6dc);
	}
	.ui-prog-tone-success {
		--pg-fill: var(--ui-success, #1b873f);
		--pg-border: var(--ui-success-border, var(--ui-border, #2b0f54));
		--pg-track: var(--ui-success-bg, var(--ui-surface-muted, #f1e6dc));
	}
	.ui-prog-tone-danger {
		--pg-fill: var(--ui-danger, #c62828);
		--pg-border: var(--ui-danger-border, var(--ui-border, #2b0f54));
		--pg-track: var(--ui-danger-bg, var(--ui-surface-muted, #f1e6dc));
	}

	.ui-prog-track {
		width: 100%;
		height: var(--pg-h, 14px);
		border-radius: var(--ui-radius-pill, 9999px);
		background: var(--pg-track, var(--ui-surface-muted, #f1e6dc));
		border: var(--ui-border-width, 2px) solid var(--pg-border, var(--ui-border, #2b0f54));
		background-clip: padding-box;
	}

	.ui-prog-track.is-square {
		border-radius: 6px;
	}

	.ui-prog-clip {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: inherit;
	}

	.ui-prog-bar {
		height: 100%;
		background: var(--pg-fill);
		border-radius: inherit;
	}

	.ui-prog-bar.is-striped {
		background-image: linear-gradient(
			-45deg,
			rgba(255, 255, 255, 0.28) 25%,
			transparent 25%,
			transparent 50%,
			rgba(255, 255, 255, 0.28) 50%,
			rgba(255, 255, 255, 0.28) 75%,
			transparent 75%,
			transparent
		);
		background-size: 20px 20px;
		animation: ui-prog-stripe 0.8s linear infinite;
	}

	.ui-prog-bar.is-indeterminate {
		position: absolute;
		top: 0;
		animation: ui-prog-indet 1.25s ease-in-out infinite;
	}

	/* Splitted / Segmented variant */
	.ui-prog-segs {
		display: flex;
		gap: 5px;
		width: 100%;
		height: var(--pg-h, 14px);
	}

	.ui-prog-seg {
		flex: 1;
		height: 100%;
		background: var(--pg-track, var(--ui-surface-muted, #f1e6dc));
		border: var(--ui-border-width, 2px) solid var(--pg-border, var(--ui-border, #2b0f54));
		border-radius: var(--ui-radius-pill, 9999px);
		overflow: hidden;
	}

	.is-square .ui-prog-seg {
		border-radius: 5px;
	}

	.ui-prog-seg-fill {
		display: block;
		height: 100%;
		background: var(--pg-fill);
	}

	@keyframes ui-prog-stripe {
		to {
			background-position: 20px 0;
		}
	}

	@keyframes ui-prog-indet {
		0% {
			left: -40%;
		}
		100% {
			left: 104%;
		}
	}
</style>
