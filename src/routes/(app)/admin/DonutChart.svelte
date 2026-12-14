<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import { motionMs } from '#ui/motion.svelte.ts';

	export interface DonutSegment {
		label: string;
		value: number;
		color: string;
	}

	interface Props {
		segments: DonutSegment[];
		total: number;
		centerLabel: string;
		size?: number;
		thickness?: number;
	}

	let { segments, total, centerLabel, size = 136, thickness = 20 }: Props = $props();

	let hoveredLabel = $state<string | null>(null);
	let leaveTimer: ReturnType<typeof setTimeout> | undefined;

	function enterSegment(label: string) {
		clearTimeout(leaveTimer);
		hoveredLabel = label;
	}

	function scheduleLeave() {
		clearTimeout(leaveTimer);
		leaveTimer = setTimeout(() => {
			hoveredLabel = null;
		}, 65);
	}

	function clearHoverNow() {
		clearTimeout(leaveTimer);
		hoveredLabel = null;
	}

	const clampedSize = $derived(Math.max(96, Math.round(size)));
	const ringW = $derived(Math.min(Math.floor(clampedSize / 3.4), Math.max(10, Math.round(thickness))));
	const c = $derived(clampedSize / 2);
	const rOuter = $derived(c - 4);
	const rInner = $derived(Math.max(14, rOuter - ringW));
	const rMid = $derived((rOuter + rInner) / 2);
	const cornerR = 3.5;

	function segmentWedgePath(
		centerX: number,
		centerY: number,
		innerR: number,
		outerR: number,
		startDeg: number,
		sweepDeg: number
	): string {
		const s = Math.min(359, Math.max(1, sweepDeg));
		const a0 = (startDeg * Math.PI) / 180;
		const a1 = ((startDeg + s) * Math.PI) / 180;
		const rOutCorner = Math.min(cornerR, (outerR - innerR) / 3);
		const dOut = (rOutCorner / outerR) * (180 / Math.PI);
		const dIn = (rOutCorner / innerR) * (180 / Math.PI);

		if (s <= dIn * 2.4) {
			const xo0 = centerX + outerR * Math.cos(a0);
			const yo0 = centerY + outerR * Math.sin(a0);
			const xo1 = centerX + outerR * Math.cos(a1);
			const yo1 = centerY + outerR * Math.sin(a1);
			const xi1 = centerX + innerR * Math.cos(a1);
			const yi1 = centerY + innerR * Math.sin(a1);
			const xi0 = centerX + innerR * Math.cos(a0);
			const yi0 = centerY + innerR * Math.sin(a0);
			const largeArc = s > 180 ? 1 : 0;
			return [
				`M ${xo0.toFixed(2)} ${yo0.toFixed(2)}`,
				`A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 ${largeArc} 1 ${xo1.toFixed(2)} ${yo1.toFixed(2)}`,
				`L ${xi1.toFixed(2)} ${yi1.toFixed(2)}`,
				`A ${innerR.toFixed(2)} ${innerR.toFixed(2)} 0 ${largeArc} 0 ${xi0.toFixed(2)} ${yi0.toFixed(2)}`,
				'Z'
			].join(' ');
		}

		const ao0 = ((startDeg + dOut) * Math.PI) / 180;
		const ao1 = ((startDeg + s - dOut) * Math.PI) / 180;
		const ai0 = ((startDeg + dIn) * Math.PI) / 180;
		const ai1 = ((startDeg + s - dIn) * Math.PI) / 180;

		const rOInset = outerR - rOutCorner;
		const rIInset = innerR + rOutCorner;

		const p0x = centerX + rOInset * Math.cos(a0);
		const p0y = centerY + rOInset * Math.sin(a0);
		const p1x = centerX + outerR * Math.cos(ao0);
		const p1y = centerY + outerR * Math.sin(ao0);
		const p2x = centerX + outerR * Math.cos(ao1);
		const p2y = centerY + outerR * Math.sin(ao1);
		const p3x = centerX + rOInset * Math.cos(a1);
		const p3y = centerY + rOInset * Math.sin(a1);
		const p4x = centerX + rIInset * Math.cos(a1);
		const p4y = centerY + rIInset * Math.sin(a1);
		const p5x = centerX + innerR * Math.cos(ai1);
		const p5y = centerY + innerR * Math.sin(ai1);
		const p6x = centerX + innerR * Math.cos(ai0);
		const p6y = centerY + innerR * Math.sin(ai0);
		const p7x = centerX + rIInset * Math.cos(a0);
		const p7y = centerY + rIInset * Math.sin(a0);

		const largeOut = s - dOut * 2 > 180 ? 1 : 0;
		const largeIn = s - dIn * 2 > 180 ? 1 : 0;

		return [
			`M ${p0x.toFixed(2)} ${p0y.toFixed(2)}`,
			`Q ${(centerX + outerR * Math.cos(a0)).toFixed(2)} ${(centerY + outerR * Math.sin(a0)).toFixed(2)} ${p1x.toFixed(2)} ${p1y.toFixed(2)}`,
			`A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 ${largeOut} 1 ${p2x.toFixed(2)} ${p2y.toFixed(2)}`,
			`Q ${(centerX + outerR * Math.cos(a1)).toFixed(2)} ${(centerY + outerR * Math.sin(a1)).toFixed(2)} ${p3x.toFixed(2)} ${p3y.toFixed(2)}`,
			`L ${p4x.toFixed(2)} ${p4y.toFixed(2)}`,
			`Q ${(centerX + innerR * Math.cos(a1)).toFixed(2)} ${(centerY + innerR * Math.sin(a1)).toFixed(2)} ${p5x.toFixed(2)} ${p5y.toFixed(2)}`,
			`A ${innerR.toFixed(2)} ${innerR.toFixed(2)} 0 ${largeIn} 0 ${p6x.toFixed(2)} ${p6y.toFixed(2)}`,
			`Q ${(centerX + innerR * Math.cos(a0)).toFixed(2)} ${(centerY + innerR * Math.sin(a0)).toFixed(2)} ${p7x.toFixed(2)} ${p7y.toFixed(2)}`,
			'Z'
		].join(' ');
	}

	const computed = $derived.by(() => {
		const sum = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
		const activeCount = segments.filter((s) => s.value > 0).length;
		const gapDeg = activeCount > 1 ? 3.5 : 0;

		let cursorDeg = -90;
		return segments.map((s) => {
			const val = Math.max(0, s.value);
			const pct = sum > 0 ? Math.round((val / sum) * 100) : 0;
			const spanDeg = sum > 0 ? (val / sum) * 360 : 0;
			const startDeg = cursorDeg + gapDeg / 2;
			const sweepDeg = Math.max(2, spanDeg - gapDeg);
			cursorDeg += spanDeg;

			const path =
				val > 0 && activeCount > 1
					? segmentWedgePath(c, c, rInner, rOuter, startDeg, sweepDeg)
					: '';

			return { ...s, val, pct, spanDeg, path };
		});
	});

	const activeSegments = $derived(computed.filter((s) => s.val > 0));
	const singleFullSeg = $derived(activeSegments.length === 1 ? activeSegments[0] : null);
	const hoveredSeg = $derived(
		hoveredLabel ? (computed.find((s) => s.label === hoveredLabel) ?? null) : null
	);
	const centerKey = $derived(hoveredSeg ? hoveredSeg.label : '__total__');
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="donut-wrap" onmouseleave={clearHoverNow}>
	<div class="ring-stage" style:width="{clampedSize}px" style:height="{clampedSize}px">
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<svg
			viewBox="0 0 {clampedSize} {clampedSize}"
			width={clampedSize}
			height={clampedSize}
			class="donut-svg"
			shape-rendering="geometricPrecision"
			role="img"
			aria-label={`${total} ${centerLabel}`}
			onmouseleave={scheduleLeave}
		>
			<circle
				cx={c}
				cy={c}
				r={rMid}
				fill="none"
				stroke="var(--ui-surface-muted, #f1e6dc)"
				stroke-width={ringW}
			/>

			{#if activeSegments.length === 0}
				<circle
					cx={c}
					cy={c}
					r={rOuter}
					fill="none"
					stroke="var(--ui-border, #230b47)"
					stroke-width="2"
				/>
				<circle
					cx={c}
					cy={c}
					r={rInner}
					fill="none"
					stroke="var(--ui-border, #230b47)"
					stroke-width="2"
				/>
			{:else if singleFullSeg}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<circle
					cx={c}
					cy={c}
					r={rMid}
					fill="none"
					stroke={singleFullSeg.color}
					stroke-width={ringW}
					class="ring-seg"
					class:hovered={hoveredLabel === singleFullSeg.label}
					style:transform-origin="{c}px {c}px"
					onmouseenter={() => enterSegment(singleFullSeg.label)}
					onmouseleave={scheduleLeave}
				/>
				<circle
					cx={c}
					cy={c}
					r={rOuter}
					fill="none"
					stroke="var(--ui-border, #230b47)"
					stroke-width="2"
					pointer-events="none"
				/>
				<circle
					cx={c}
					cy={c}
					r={rInner}
					fill="none"
					stroke="var(--ui-border, #230b47)"
					stroke-width="2"
					pointer-events="none"
				/>
			{:else}
				{#each activeSegments as seg (seg.label)}
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<path
						d={seg.path}
						fill={seg.color}
						stroke="var(--ui-border, #230b47)"
						stroke-width="2"
						stroke-linejoin="round"
						class="ring-seg"
						class:hovered={hoveredLabel === seg.label}
						class:dimmed={hoveredLabel !== null && hoveredLabel !== seg.label}
						style:transform-origin="{c}px {c}px"
						onmouseenter={() => enterSegment(seg.label)}
						onmouseleave={scheduleLeave}
					/>
				{/each}
			{/if}
		</svg>

		<div class="ring-center" aria-hidden="true">
			{#key centerKey}
				<div
					class="ring-center-inner"
					in:fade={{ duration: motionMs(140), easing: cubicOut }}
				>
					<strong class="center-num">
						{hoveredSeg ? `${hoveredSeg.pct}%` : total.toLocaleString()}
					</strong>
					<span class="center-sub">
						{hoveredSeg ? hoveredSeg.label : centerLabel}
					</span>
				</div>
			{/key}
		</div>
	</div>

	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<ul class="legend" onmouseleave={scheduleLeave}>
		{#each computed as seg (seg.label)}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<li
				class:active={hoveredLabel === seg.label}
				onmouseenter={() => enterSegment(seg.label)}
			>
				<span class="legend-left">
					<span class="swatch" style:background={seg.color} aria-hidden="true"></span>
					<span class="legend-name">{seg.label}</span>
				</span>
				<span class="legend-right">
					<strong>{seg.val.toLocaleString()}</strong>
					<span class="pct">{seg.pct}%</span>
				</span>
			</li>
		{/each}
	</ul>
</div>

<style>
	.donut-wrap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 18px 22px;
	}

	.ring-stage {
		position: relative;
		flex-shrink: 0;
	}

	.donut-svg {
		display: block;
		overflow: visible;
	}

	.ring-seg {
		cursor: pointer;
		transition:
			opacity 0.18s cubic-bezier(0.22, 1, 0.36, 1),
			transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.ring-seg.hovered {
		transform: scale(1.035);
	}

	.ring-seg.dimmed {
		opacity: 0.38;
	}

	.ring-center {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		pointer-events: none;
		text-align: center;
	}

	.ring-center-inner {
		display: grid;
		gap: 1px;
		padding: 0 12px;
	}

	.center-num {
		color: var(--ui-ink, var(--color-ink));
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: 1.22rem;
		line-height: 1;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.center-sub {
		color: var(--ui-muted, var(--color-muted));
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.72rem;
		line-height: 1.1;
		white-space: nowrap;
	}

	.legend {
		list-style: none;
		padding: 0;
		margin: 0;
		flex: 1;
		min-width: 170px;
		display: grid;
		gap: 0;
	}

	.legend li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		font-size: 0.88rem;
		padding: 6px 10px;
		border-radius: 999px;
		cursor: pointer;
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.legend li.active {
		background: var(--ui-surface-hover);
		transform: translateX(2px);
	}

	.legend-left {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.swatch {
		width: 11px;
		height: 11px;
		border-radius: 999px;
		border: 1.5px solid var(--ui-border, var(--color-ink));
		flex-shrink: 0;
	}

	.legend-name {
		color: var(--ui-ink, var(--color-ink));
	}

	.legend-right {
		display: flex;
		align-items: baseline;
		gap: 10px;
		font-variant-numeric: tabular-nums;
	}

	.pct {
		min-width: 2.4rem;
		text-align: right;
		color: var(--ui-muted, var(--color-muted));
		font-size: 0.82rem;
	}

	:global([data-ui-motion='reduced']) .ring-seg,
	:global([data-ui-motion='reduced']) .legend li {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.ring-seg,
		.legend li {
			transition: none;
		}
	}
</style>
