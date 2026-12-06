<script lang="ts">
	import type { Snippet } from 'svelte';
	import { createSmoothedValue } from './motion.svelte.ts';

	interface Props {
		value?: number;
		max?: number;
		size?: number;
		thickness?: number;
		variant?: 'solid' | 'segmented' | 'indeterminate';
		segments?: number;
		tone?: 'accent' | 'ink' | 'success' | 'danger';
		rounded?: boolean;
		showValue?: boolean;
		centerMode?: 'value' | 'empty' | 'text';
		centerText?: string;
		label?: string;
		autoIncrement?: boolean;
		autoStep?: number;
		autoIntervalMs?: number;
		autoLoop?: boolean;
		class?: string;
		center?: Snippet<[{ value: number; pct: number }]>;
	}

	let {
		value = $bindable(64),
		max = 100,
		size = 96,
		thickness = 12,
		variant = 'solid',
		segments = 8,
		tone = 'accent',
		rounded = true,
		showValue = true,
		centerMode = 'value',
		centerText = 'Ready',
		label = '',
		autoIncrement = false,
		autoStep = 2,
		autoIntervalMs = 120,
		autoLoop = true,
		class: className = '',
		center
	}: Props = $props();

	const uid = $props.id();
	const smooth = createSmoothedValue(
		() => value,
		() => autoIncrement,
		() => autoIntervalMs
	);

	const clampedSize = $derived(Math.min(180, Math.max(52, size)));
	const ringW = $derived(Math.min(Math.floor(clampedSize / 3.4), Math.max(5, thickness)));
	const c = $derived(clampedSize / 2);
	const rOuter = $derived(Math.max(12, c - 3));
	const rInner = $derived(Math.max(4, rOuter - ringW));
	const rMid = $derived((rOuter + rInner) / 2);
	const capR = $derived((rOuter - rInner) / 2);
	const circumference = $derived(2 * Math.PI * rMid);

	const pct = $derived(max > 0 ? Math.min(100, Math.max(0, (smooth.current / max) * 100)) : 0);
	const dashOffset = $derived(circumference * (1 - pct / 100));
	const resolvedCenter = $derived(centerMode === 'value' && !showValue ? 'empty' : centerMode);

	function arcSweepPath(
		centerX: number,
		centerY: number,
		r: number,
		startDeg: number,
		sweepDeg: number
	): string {
		const s = Math.min(359.99, Math.max(0.01, sweepDeg));
		const a0 = (startDeg * Math.PI) / 180;
		const a1 = ((startDeg + s) * Math.PI) / 180;
		const x0 = centerX + r * Math.cos(a0);
		const y0 = centerY + r * Math.sin(a0);
		const x1 = centerX + r * Math.cos(a1);
		const y1 = centerY + r * Math.sin(a1);
		const largeArc = s > 180 ? 1 : 0;
		return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
	}

	/** Closed annular wedge capsule (flat or semicircular pill caps) with crisp outline path. */
	function segmentCapsulePath(
		centerX: number,
		centerY: number,
		innerR: number,
		outerR: number,
		startDeg: number,
		sweepDeg: number,
		pillEnds: boolean
	): string {
		const s = Math.min(359, Math.max(0.5, sweepDeg));
		const a0 = (startDeg * Math.PI) / 180;
		const a1 = ((startDeg + s) * Math.PI) / 180;
		const cos0 = Math.cos(a0);
		const sin0 = Math.sin(a0);
		const cos1 = Math.cos(a1);
		const sin1 = Math.sin(a1);

		const xo0 = centerX + outerR * cos0;
		const yo0 = centerY + outerR * sin0;
		const xo1 = centerX + outerR * cos1;
		const yo1 = centerY + outerR * sin1;
		const xi1 = centerX + innerR * cos1;
		const yi1 = centerY + innerR * sin1;
		const xi0 = centerX + innerR * cos0;
		const yi0 = centerY + innerR * sin0;
		const largeArc = s > 180 ? 1 : 0;

		if (!pillEnds) {
			return [
				`M ${xo0.toFixed(2)} ${yo0.toFixed(2)}`,
				`A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 ${largeArc} 1 ${xo1.toFixed(2)} ${yo1.toFixed(2)}`,
				`L ${xi1.toFixed(2)} ${yi1.toFixed(2)}`,
				`A ${innerR.toFixed(2)} ${innerR.toFixed(2)} 0 ${largeArc} 0 ${xi0.toFixed(2)} ${yi0.toFixed(2)}`,
				'Z'
			].join(' ');
		}

		const rCap = (outerR - innerR) / 2;
		return [
			`M ${xo0.toFixed(2)} ${yo0.toFixed(2)}`,
			`A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 ${largeArc} 1 ${xo1.toFixed(2)} ${yo1.toFixed(2)}`,
			`A ${rCap.toFixed(2)} ${rCap.toFixed(2)} 0 0 1 ${xi1.toFixed(2)} ${yi1.toFixed(2)}`,
			`A ${innerR.toFixed(2)} ${innerR.toFixed(2)} 0 ${largeArc} 0 ${xi0.toFixed(2)} ${yi0.toFixed(2)}`,
			`A ${rCap.toFixed(2)} ${rCap.toFixed(2)} 0 0 1 ${xo0.toFixed(2)} ${yo0.toFixed(2)}`,
			'Z'
		].join(' ');
	}

	const segCount = $derived(Math.min(16, Math.max(2, Math.round(segments))));

	const segData = $derived.by(() => {
		const stepDeg = 360 / segCount;
		const capDeg = rounded ? (capR / Math.max(10, rMid)) * (180 / Math.PI) : 0;
		const desiredGapDeg = Math.max(6, (6 / Math.max(10, rMid)) * (180 / Math.PI));
		const totalExcludedDeg = capDeg * 2 + desiredGapDeg;
		const arcSweepDeg = Math.max(2, stepDeg - totalExcludedDeg);
		const fillSpanDeg = arcSweepDeg + capDeg * 2;

		return Array.from({ length: segCount }, (_, i) => {
			const startDeg = -90 + i * stepDeg + totalExcludedDeg / 2;
			const capsuleD = segmentCapsulePath(c, c, rInner, rOuter, startDeg, arcSweepDeg, rounded);
			const segStartPct = (i / segCount) * 100;
			const segSpanPct = 100 / segCount;
			const fillRatio = Math.max(0, Math.min(1, (pct - segStartPct) / segSpanPct));
			const fillStartDeg = startDeg - capDeg;
			const fillArcD =
				fillRatio > 0
					? arcSweepPath(c, c, rMid, fillStartDeg, Math.max(0.5, fillSpanDeg * fillRatio))
					: '';
			return { i, capsuleD, fillArcD };
		});
	});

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

<div class="ui-ring-wrap {className}">
	<div
		class="ui-ring-box ui-ring-tone-{tone}"
		style:width="{clampedSize}px"
		style:height="{clampedSize}px"
		style:--ring-w="{ringW}px"
		role="progressbar"
		aria-labelledby={label ? `${uid}-label` : undefined}
		aria-label={label ? undefined : 'Progress ring'}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={variant === 'indeterminate'
			? undefined
			: Math.round(Math.min(max, Math.max(0, value)))}
		aria-valuetext={variant === 'indeterminate'
			? 'Working'
			: resolvedCenter === 'text' && centerText
				? centerText
				: `${Math.round(pct)}%`}
		aria-busy={variant === 'indeterminate' || undefined}
	>
		<svg
			class="ui-ring-svg"
			class:is-spinning={variant === 'indeterminate'}
			width={clampedSize}
			height={clampedSize}
			viewBox="0 0 {clampedSize} {clampedSize}"
			aria-hidden="true"
		>
			{#if variant === 'segmented'}
				<defs>
					{#each segData as seg (seg.i)}
						<clipPath id="{uid}-seg-{seg.i}">
							<path d={seg.capsuleD} />
						</clipPath>
					{/each}
				</defs>

				{#each segData as seg (seg.i)}
					<path class="ui-seg-bg" d={seg.capsuleD} />
					{#if seg.fillArcD}
						<path class="ui-seg-fill" d={seg.fillArcD} clip-path="url(#{uid}-seg-{seg.i})" />
					{/if}
					<path class="ui-seg-border" d={seg.capsuleD} />
				{/each}
			{:else}
				<defs>
					<mask id="{uid}-ring-mask">
						<circle cx={c} cy={c} r={rMid} fill="none" stroke="#ffffff" stroke-width={ringW} />
					</mask>
				</defs>

				<circle class="ui-ring-track" cx={c} cy={c} r={rMid} />

				{#if pct > 0 || variant === 'indeterminate'}
					<circle
						class="ui-ring-arc"
						cx={c}
						cy={c}
						r={rMid}
						mask="url(#{uid}-ring-mask)"
						stroke-linecap={rounded ? 'round' : 'butt'}
						stroke-dasharray={circumference}
						stroke-dashoffset={variant === 'indeterminate' ? circumference * 0.72 : dashOffset}
						transform="rotate(-90 {c} {c})"
					/>
				{/if}

				<circle class="ui-ring-border" cx={c} cy={c} r={rOuter} />
				<circle class="ui-ring-border" cx={c} cy={c} r={rInner} />
			{/if}
		</svg>

		{#if center}
			<div class="ui-ring-center">
				{@render center({ value, pct: Math.round(pct) })}
			</div>
		{:else if variant !== 'indeterminate' && resolvedCenter !== 'empty'}
			<span
				class="ui-ring-val"
				aria-hidden="true"
				style:font-size="{Math.max(
					11,
					Math.round(clampedSize * (resolvedCenter === 'text' ? 0.14 : 0.2))
				)}px"
			>
				{resolvedCenter === 'text' ? centerText : `${Math.round(pct)}%`}
			</span>
		{/if}
	</div>

	{#if label}
		<span id="{uid}-label" class="ui-ring-label">{label}</span>
	{/if}
</div>

<style>
	.ui-ring-wrap {
		display: inline-grid;
		justify-items: center;
		gap: 8px;
		font-family: var(--ui-font, inherit);
	}

	.ui-ring-box {
		position: relative;
		display: grid;
		place-items: center;
		border-radius: 9999px;
	}

	.ui-ring-tone-accent {
		--ring-fill: var(--ui-accent, #ffbfea);
		--ring-border: var(--ui-accent-border, var(--ui-border, #2b0f54));
		--ring-track: var(--ui-accent-track, var(--ui-surface-muted, #f1e6dc));
	}
	.ui-ring-tone-ink {
		--ring-fill: var(--ui-ink, #2b0f54);
		--ring-border: var(--ui-border, #2b0f54);
		--ring-track: var(--ui-surface-muted, #f1e6dc);
	}
	.ui-ring-tone-success {
		--ring-fill: var(--ui-success, #1b873f);
		--ring-border: var(--ui-success-border, var(--ui-border, #2b0f54));
		--ring-track: var(--ui-success-bg, var(--ui-surface-muted, #f1e6dc));
	}
	.ui-ring-tone-danger {
		--ring-fill: var(--ui-danger, #c62828);
		--ring-border: var(--ui-danger-border, var(--ui-border, #2b0f54));
		--ring-track: var(--ui-danger-bg, var(--ui-surface-muted, #f1e6dc));
	}

	.ui-ring-svg {
		display: block;
		overflow: visible;
	}

	.ui-ring-svg.is-spinning {
		animation: ui-ring-spin 0.95s linear infinite;
	}

	.ui-ring-track {
		fill: none;
		stroke: var(--ring-track, var(--ui-surface-muted, #f1e6dc));
		stroke-width: var(--ring-w, 12px);
	}

	.ui-ring-arc {
		fill: none;
		stroke: var(--ring-fill);
		stroke-width: var(--ring-w, 12px);
	}

	.ui-ring-border {
		fill: none;
		stroke: var(--ring-border, var(--ui-border, #2b0f54));
		stroke-width: var(--ui-border-width, 2px);
	}

	.ui-seg-bg {
		fill: var(--ring-track, var(--ui-surface-muted, #f1e6dc));
	}

	.ui-seg-fill {
		fill: none;
		stroke: var(--ring-fill);
		stroke-width: calc(var(--ring-w, 12px) + 4px);
		stroke-linecap: butt;
	}

	.ui-seg-border {
		fill: none;
		stroke: var(--ring-border, var(--ui-border, #2b0f54));
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-ring-val,
	.ui-ring-center {
		position: absolute;
		display: grid;
		place-items: center;
		text-align: center;
		max-width: 66%;
		font-family: var(--ui-font, var(--ui-font-mono, monospace));
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		color: var(--ui-ink, #2b0f54);
		pointer-events: none;
	}

	.ui-ring-label {
		font-size: 0.88rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	@keyframes ui-ring-spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
