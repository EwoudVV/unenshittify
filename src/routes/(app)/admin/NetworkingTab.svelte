<script lang="ts">
	import type {
		CrashReportRow,
		NetworkRange,
		NetworkSeriesPoint,
		NetworkStatsSnapshot
	} from '#lib/server/networkMetrics.ts';
	import Badge from '#ui/Badge.svelte';
	import Card from '#ui/Card.svelte';
	import Icon from '#ui/Icon.svelte';
	import Progress from '#ui/Progress.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import { Spring } from 'svelte/motion';
	import DonutChart, { type DonutSegment } from './DonutChart.svelte';

	interface Props {
		network: {
			ranges: Record<NetworkRange, NetworkStatsSnapshot>;
			crashReports: CrashReportRow[];
		};
	}

	let { network }: Props = $props();

	let range = $state<NetworkRange>('24h');
	let graphMode = $state<'overall' | 'sources' | 'countries'>('overall');
	let focusedLineKey = $state<string | null>(null);

	$effect(() => {
		void graphMode;
		void range;
		focusedLineKey = null;
	});

	const RANGE_ITEMS: TabItem[] = [
		{ value: '24h', label: 'last 24h' },
		{ value: '7d', label: '7 days' },
		{ value: '30d', label: '30 days' },
		{ value: 'all', label: 'all time' }
	];

	const MODE_ITEMS: TabItem[] = [
		{ value: 'overall', label: 'overall' },
		{ value: 'sources', label: 'by source' },
		{ value: 'countries', label: 'by country' }
	];

	const SERIES_COLORS = ['#7c5cff', '#2b9e5b', '#e59217', '#e5484d', '#0ea5e9'];

	const current = $derived(network.ranges[range]);
	const series = $derived(current.series);

	// Format timestamps strictly in the client's local system time
	function formatAxisLabel(ts: number, r: NetworkRange): string {
		const d = new Date(ts);
		if (r === '24h') {
			return `${String(d.getHours()).padStart(2, '0')}:00`;
		}
		return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	}

	function formatFullTime(ts: number, r: NetworkRange): string {
		const d = new Date(ts);
		if (r === '24h') {
			const hh = String(d.getHours()).padStart(2, '0');
			return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${hh}:00`;
		}
		return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
	}

	function formatEventTimestamp(ts: number): string {
		const d = new Date(ts);
		return d.toLocaleString('en-US', {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hour12: false
		});
	}

	// Series definitions for the active graphMode
	interface ChartLineSpec {
		key: string;
		label: string;
		color: string;
		values: number[];
	}

	const activeLines = $derived.by<ChartLineSpec[]>(() => {
		if (graphMode === 'sources') {
			return current.topSourceKeys.slice(0, 5).map((key, idx) => ({
				key,
				label: key,
				color: SERIES_COLORS[idx % SERIES_COLORS.length],
				values: series.map((pt) => pt.bySource[key] ?? 0)
			}));
		}
		if (graphMode === 'countries') {
			const nameMap = new Map(current.countries.map((c) => [c.code, c.name]));
			return current.topCountryKeys.slice(0, 5).map((code, idx) => ({
				key: code,
				label: nameMap.get(code) ?? code,
				color: SERIES_COLORS[idx % SERIES_COLORS.length],
				values: series.map((pt) => pt.byCountry[code] ?? 0)
			}));
		}
		return [
			{
				key: 'overall',
				label: 'requests',
				color: 'var(--ui-accent, #7c5cff)',
				values: series.map((pt) => pt.requests)
			}
		];
	});

	const maxY = $derived(
		Math.max(1, ...activeLines.flatMap((line) => line.values))
	);

	// Hero line chart geometry
	let chartWidth = $state(640);
	let hoveredIndex = $state<number | null>(null);
	let pointerActive = $state(false);
	const pointerSpring = new Spring({ x: 0, y: 0 }, { stiffness: 0.28, damping: 0.72 });

	const svgW = $derived(Math.max(260, chartWidth));
	const CHART_H = 184;
	const PAD_LEFT = 32;
	const PAD_RIGHT = 14;
	const PAD_TOP = 20;
	const PAD_BOTTOM = 18;

	type ChartPoint = { x: number; y: number };
	type BezierSeg = { p0: ChartPoint; c1: ChartPoint; c2: ChartPoint; p1: ChartPoint };

	function buildSmoothPath(values: number[]): {
		points: ChartPoint[];
		segments: BezierSeg[];
		linePath: string;
		areaPath: string;
	} {
		const count = values.length;
		const usableW = Math.max(40, svgW - PAD_LEFT - PAD_RIGHT);
		const usableH = CHART_H - PAD_TOP - PAD_BOTTOM;
		const points: ChartPoint[] = values.map((val, idx) => {
			const x = count <= 1 ? PAD_LEFT + usableW / 2 : PAD_LEFT + (idx / (count - 1)) * usableW;
			const y = CHART_H - PAD_BOTTOM - (val / maxY) * usableH;
			return { x, y };
		});

		if (points.length === 0) {
			return { points, segments: [], linePath: '', areaPath: '' };
		}
		if (points.length === 1) {
			return {
				points,
				segments: [],
				linePath: `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`,
				areaPath: ''
			};
		}

		const dx: number[] = [];
		const dy: number[] = [];
		const secant: number[] = [];
		for (let i = 0; i < points.length - 1; i++) {
			const xDiff = points[i + 1].x - points[i].x;
			const yDiff = points[i + 1].y - points[i].y;
			dx.push(xDiff);
			dy.push(yDiff);
			secant.push(xDiff === 0 ? 0 : yDiff / xDiff);
		}

		const tangents: number[] = new Array(points.length).fill(0);
		for (let i = 1; i < points.length - 1; i++) {
			const mPrev = secant[i - 1];
			const mNext = secant[i];
			tangents[i] = mPrev * mNext <= 0 ? 0 : (2 * mPrev * mNext) / (mPrev + mNext);
		}

		const TENSION = 0.48;
		const segments: BezierSeg[] = [];
		let linePath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
		for (let i = 0; i < points.length - 1; i++) {
			const h = dx[i] * TENSION;
			const minY = Math.min(points[i].y, points[i + 1].y);
			const maxPtY = Math.max(points[i].y, points[i + 1].y);
			const c1y = Math.min(maxPtY, Math.max(minY, points[i].y + h * tangents[i]));
			const c2y = Math.min(maxPtY, Math.max(minY, points[i + 1].y - h * tangents[i + 1]));
			const seg: BezierSeg = {
				p0: points[i],
				c1: { x: points[i].x + h, y: c1y },
				c2: { x: points[i + 1].x - h, y: c2y },
				p1: points[i + 1]
			};
			segments.push(seg);
			linePath += ` C ${seg.c1.x.toFixed(1)} ${seg.c1.y.toFixed(1)}, ${seg.c2.x.toFixed(1)} ${seg.c2.y.toFixed(1)}, ${seg.p1.x.toFixed(1)} ${seg.p1.y.toFixed(1)}`;
		}

		const first = points[0];
		const last = points[points.length - 1];
		const baseY = CHART_H - PAD_BOTTOM;
		const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;

		return { points, segments, linePath, areaPath };
	}

	const renderedLines = $derived(
		activeLines.map((spec) => ({
			...spec,
			...buildSmoothPath(spec.values)
		}))
	);

	// Primary curve for pointer Y tracking (first series, or overall)
	const primaryLine = $derived(renderedLines[0]);

	function evalCurveYAtX(targetX: number): { x: number; y: number; idx: number } {
		const pts = primaryLine?.points ?? [];
		const segs = primaryLine?.segments ?? [];
		if (pts.length === 0) return { x: PAD_LEFT, y: CHART_H - PAD_BOTTOM, idx: 0 };
		if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, idx: 0 };

		const minX = pts[0].x;
		const maxX = pts[pts.length - 1].x;
		const x = Math.min(maxX, Math.max(minX, targetX));
		const ratio = maxX > minX ? (x - minX) / (maxX - minX) : 0;
		const idx = Math.min(pts.length - 1, Math.max(0, Math.round(ratio * (pts.length - 1))));

		const seg = segs.find((s) => x >= s.p0.x && x <= s.p1.x) ?? segs[segs.length - 1];
		if (!seg) return { x: pts[idx].x, y: pts[idx].y, idx };

		let lo = 0;
		let hi = 1;
		for (let iter = 0; iter < 16; iter++) {
			const t = (lo + hi) / 2;
			const mt = 1 - t;
			const bx =
				mt * mt * mt * seg.p0.x +
				3 * mt * mt * t * seg.c1.x +
				3 * mt * t * t * seg.c2.x +
				t * t * t * seg.p1.x;
			if (bx < x) lo = t;
			else hi = t;
		}
		const t = (lo + hi) / 2;
		const mt = 1 - t;
		const y =
			mt * mt * mt * seg.p0.y +
			3 * mt * mt * t * seg.c1.y +
			3 * mt * t * t * seg.c2.y +
			t * t * t * seg.p1.y;
		return { x, y, idx };
	}

	function handleChartPointerMove(e: PointerEvent) {
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const localX = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * svgW : PAD_LEFT;
		const hit = evalCurveYAtX(localX);
		hoveredIndex = hit.idx;
		const snap = !pointerActive;
		pointerActive = true;
		pointerSpring.set({ x: hit.x, y: hit.y }, snap ? { instant: true } : undefined);
	}

	function handleChartPointerLeave() {
		pointerActive = false;
		hoveredIndex = null;
	}

	function handleChartKeyDown(e: KeyboardEvent) {
		if (series.length === 0) return;
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		const base = hoveredIndex ?? series.length - 1;
		const next =
			e.key === 'ArrowRight'
				? Math.min(series.length - 1, base + 1)
				: Math.max(0, base - 1);
		hoveredIndex = next;
		const pt = primaryLine?.points[next];
		if (pt) {
			pointerActive = true;
			pointerSpring.set({ x: pt.x, y: pt.y });
		}
	}

	const activeBucket = $derived<NetworkSeriesPoint | null>(
		hoveredIndex !== null ? series[hoveredIndex] ?? null : null
	);

	// Up to 5 entries in the floating hover tooltip for the inspected bucket
	const tooltipEntries = $derived.by(() => {
		if (hoveredIndex === null || !activeBucket) return [];
		if (graphMode === 'overall') {
			return [
				{ label: 'requests', value: `${activeBucket.requests.toLocaleString()}`, color: SERIES_COLORS[0] },
				{ label: 'avg latency', value: `${activeBucket.avgMs} ms`, color: '#0ea5e9' },
				{ label: 'errors', value: `${activeBucket.errors}`, color: '#e5484d' }
			];
		}
		return activeLines
			.map((line) => ({
				label: line.label,
				value: `${(line.values[hoveredIndex!] ?? 0).toLocaleString()} req`,
				count: line.values[hoveredIndex!] ?? 0,
				color: line.color
			}))
			.sort((a, b) => b.count - a.count)
			.slice(0, 5);
	});

	const tooltipFlipLeft = $derived(pointerSpring.current.x > svgW * 0.62);

	// Evenly spaced timeline ticks (6 labels) in client local time
	const axisTicks = $derived.by(() => {
		if (series.length === 0) return [];
		const targetCount = Math.min(6, series.length);
		if (targetCount === 1) return [formatAxisLabel(series[0].ts, range)];
		const out: string[] = [];
		for (let i = 0; i < targetCount; i++) {
			const idx = Math.round((i / (targetCount - 1)) * (series.length - 1));
			out.push(formatAxisLabel(series[idx].ts, range));
		}
		return out;
	});

	const statusSegments = $derived<DonutSegment[]>([
		{ label: '2xx ok', value: current.statusGroups.s2xx, color: '#2b9e5b' },
		{ label: '3xx redirect', value: current.statusGroups.s3xx, color: '#7c5cff' },
		{ label: '4xx client', value: current.statusGroups.s4xx, color: '#e59217' },
		{ label: '5xx server', value: current.statusGroups.s5xx, color: '#e5484d' }
	]);

	const statusTotal = $derived(
		current.statusGroups.s2xx +
			current.statusGroups.s3xx +
			current.statusGroups.s4xx +
			current.statusGroups.s5xx
	);

	function isoFlagEmoji(code: string): string | null {
		if (!/^[A-Z]{2}$/.test(code)) return null;
		return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
	}

	function formatUptime(secs: number): string {
		if (secs < 60) return `${secs}s`;
		const mins = Math.floor(secs / 60);
		if (mins < 60) return `${mins}m`;
		const hrs = Math.floor(mins / 60);
		const remMins = mins % 60;
		if (hrs < 24) return `${hrs}h ${remMins}m`;
		const days = Math.floor(hrs / 24);
		return `${days}d ${hrs % 24}h`;
	}
</script>

<div class="net-tab">
	<div class="net-toolbar">
		<div class="net-toolbar-copy">
			<h2>network traffic</h2>
			<p class="net-sub">
				live request telemetry, referrers, geo distribution, and crash reports.
			</p>
		</div>
		<div class="net-range-tabs">
			<Tabs bind:value={range} items={RANGE_ITEMS} size="sm" wobble="interact" label="network time range" />
		</div>
	</div>

	<!-- Hero line chart card -->
	<Card paper seed={910} padding="md">
		<div class="hero-stack">
			<div class="hero-head">
				<div class="hero-title-group">
					<span class="hero-title">
						<Icon name="chart-line" size={16} />
						<span>traffic over time</span>
					</span>
					<span class="hero-readout">
						{#if activeBucket}
							{formatFullTime(activeBucket.ts, range)} · {activeBucket.requests.toLocaleString()} req · {activeBucket.avgMs} ms avg
						{:else}
							{RANGE_ITEMS.find((i) => i.value === range)?.label ?? range} · hover chart to inspect
						{/if}
					</span>
				</div>

				<div class="hero-kpis">
					<div class="kpi">
						<strong class="kpi-val">{current.totals.requests.toLocaleString()}</strong>
						<span class="kpi-lbl">requests</span>
					</div>
					<div class="kpi">
						<strong class="kpi-val">{current.totals.uniqueVisitors.toLocaleString()}</strong>
						<span class="kpi-lbl">visitors</span>
					</div>
					<div class="kpi">
						<strong class="kpi-val">{current.totals.avgLatencyMs} ms</strong>
						<span class="kpi-lbl">avg latency</span>
					</div>
					<div class="kpi">
						<strong class="kpi-val">{current.totals.errorRate}%</strong>
						<span class="kpi-lbl">error rate</span>
					</div>
				</div>
			</div>

			<div class="hero-subbar">
				<Tabs
					bind:value={graphMode}
					items={MODE_ITEMS}
					size="sm"
					label="graph breakdown mode"
				/>

				{#if graphMode !== 'overall' && renderedLines.length > 0}
					<div class="chart-legend" role="list">
						{#each renderedLines as line (line.key)}
							{@const isDim = focusedLineKey !== null && focusedLineKey !== line.key}
							<button
								type="button"
								class="legend-pill"
								class:is-dim={isDim}
								class:is-active={focusedLineKey === line.key}
								onmouseenter={() => (focusedLineKey = line.key)}
								onmouseleave={() => (focusedLineKey = null)}
								onclick={() =>
									(focusedLineKey = focusedLineKey === line.key ? null : line.key)}
							>
								<span class="legend-dot" style:background={line.color}></span>
								<span>{line.label}</span>
							</button>
						{/each}
					</div>
				{/if}
			</div>

			<div class="line-chart-wrap" bind:clientWidth={chartWidth}>
				<svg
					class="line-chart-svg"
					width={svgW}
					height={CHART_H}
					viewBox="0 0 {svgW} {CHART_H}"
					role="img"
					aria-label="Network traffic over time line chart"
				>
					<defs>
						{#each renderedLines as line, lIdx (line.key)}
							<linearGradient id="net-area-grad-{lIdx}" x1="0" y1="0" x2="0" y2="1">
								<stop
									offset="0%"
									stop-color={line.color}
									stop-opacity={graphMode === 'overall' ? 0.28 : focusedLineKey === line.key ? 0.24 : 0.08}
								/>
								<stop offset="100%" stop-color={line.color} stop-opacity="0.01" />
							</linearGradient>
						{/each}
					</defs>

					<text x="0" y={PAD_TOP + 4} class="y-tick">{maxY}</text>
					{#if maxY >= 2}
						<text x="0" y={(PAD_TOP + CHART_H - PAD_BOTTOM) / 2 + 3} class="y-tick">
							{Math.round(maxY / 2)}
						</text>
					{/if}
					<text x="0" y={CHART_H - PAD_BOTTOM + 3} class="y-tick">0</text>

					<line x1={PAD_LEFT} y1={PAD_TOP} x2={svgW - PAD_RIGHT} y2={PAD_TOP} class="grid-line" />
					<line
						x1={PAD_LEFT}
						y1={(PAD_TOP + CHART_H - PAD_BOTTOM) / 2}
						x2={svgW - PAD_RIGHT}
						y2={(PAD_TOP + CHART_H - PAD_BOTTOM) / 2}
						class="grid-line"
					/>
					<line
						x1={PAD_LEFT}
						y1={CHART_H - PAD_BOTTOM}
						x2={svgW - PAD_RIGHT}
						y2={CHART_H - PAD_BOTTOM}
						class="grid-line"
					/>

					{#each renderedLines as line, lIdx (line.key)}
						{@const isDim = focusedLineKey !== null && focusedLineKey !== line.key}
						{#if line.areaPath}
							<path
								d={line.areaPath}
								fill="url(#net-area-grad-{lIdx})"
								class="chart-area-path"
								class:is-dim={isDim}
							/>
						{/if}
					{/each}

					{#each renderedLines as line (line.key)}
						{@const isDim = focusedLineKey !== null && focusedLineKey !== line.key}
						{#if line.linePath}
							<path
								d={line.linePath}
								class="chart-line-path"
								class:is-dim={isDim}
								style:stroke={line.color}
							/>
						{/if}
						{#each line.points as pt, idx (idx)}
							{#if (line.values[idx] ?? 0) > 0 && (graphMode === 'overall' || focusedLineKey === line.key)}
								<circle
									cx={pt.x}
									cy={pt.y}
									r={hoveredIndex === idx ? 4 : 2.3}
									style:fill={line.color}
									class="point-dot"
									class:is-dim={isDim}
								/>
							{/if}
						{/each}
					{/each}

					<g class="hover-tracker" class:is-visible={pointerActive}>
						<line
							x1={pointerSpring.current.x}
							y1={PAD_TOP}
							x2={pointerSpring.current.x}
							y2={CHART_H - PAD_BOTTOM}
							class="hover-guide"
						/>
						{#if graphMode === 'overall'}
							<circle cx={pointerSpring.current.x} cy={pointerSpring.current.y} r="9" class="hover-halo" />
							<circle cx={pointerSpring.current.x} cy={pointerSpring.current.y} r="4.5" class="hover-dot" />
						{:else if hoveredIndex !== null}
							{#each renderedLines as line (line.key)}
								{@const pt = line.points[hoveredIndex]}
								{@const isDim = focusedLineKey !== null && focusedLineKey !== line.key}
								{#if pt && !isDim}
									<circle
										cx={pt.x}
										cy={pt.y}
										r="4.2"
										class="hover-dot"
										style:stroke={line.color}
									/>
								{/if}
							{/each}
						{/if}
					</g>
				</svg>

				{#if pointerActive && activeBucket && tooltipEntries.length > 0}
					<div
						class="chart-tooltip"
						class:is-left={tooltipFlipLeft}
						style:left="{pointerSpring.current.x}px"
						style:top="{Math.max(8, Math.min(CHART_H - 96, pointerSpring.current.y - 14))}px"
						aria-hidden="true"
					>
						<div class="tooltip-time">{formatFullTime(activeBucket.ts, range)}</div>
						<div class="tooltip-rows">
							{#each tooltipEntries as entry (entry.label)}
								<div class="tooltip-row">
									<span class="tooltip-key">
										<span class="legend-dot" style:background={entry.color}></span>
										<span>{entry.label}</span>
									</span>
									<strong>{entry.value}</strong>
								</div>
							{/each}
						</div>
					</div>
				{/if}

				<div
					class="chart-pointer-layer"
					role="slider"
					tabindex="0"
					aria-label="Inspect network traffic bucket"
					aria-valuemin={0}
					aria-valuemax={Math.max(0, series.length - 1)}
					aria-valuenow={hoveredIndex ?? Math.max(0, series.length - 1)}
					onpointermove={handleChartPointerMove}
					onpointerleave={handleChartPointerLeave}
					onkeydown={handleChartKeyDown}
				></div>

				<div class="chart-axis-labels">
					{#each axisTicks as tick, idx (idx)}
						<span>{tick}</span>
					{/each}
				</div>
			</div>
		</div>
	</Card>

	<!-- Top 5 Traffic Sources + Country-wise Traffic -->
	<div class="net-two-col">
		<Card paper seed={911} padding="md">
			<div class="card-stack">
				<div class="card-head">
					<h3>
						<Icon name="link" size={16} />
						<span>top 5 traffic sources</span>
					</h3>
					<Badge variant="outline" size="sm">{current.topSources.length} / 5</Badge>
				</div>

				{#if current.topSources.length === 0}
					<p class="empty-note">no traffic recorded in this window yet.</p>
				{:else}
					<div class="bar-list">
						{#each current.topSources as src, i (src.source)}
							<div class="bar-row">
								<div class="bar-row-head">
									<span class="bar-name">
										<span class="rank-num">#{i + 1}</span>
										<span>{src.source}</span>
									</span>
									<strong class="bar-count">{src.requests.toLocaleString()} req</strong>
								</div>
								<div class="bar-track-row">
									<Progress value={src.share} max={100} showValue={false} thickness="sm" />
									<span class="bar-pct">{src.share}%</span>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</Card>

		<Card paper seed={912} padding="md">
			<div class="card-stack">
				<div class="card-head">
					<h3>
						<Icon name="globe" size={16} />
						<span>country-wise traffic</span>
					</h3>
					<Badge variant="outline" size="sm">{current.countries.length}</Badge>
				</div>

				{#if current.countries.length === 0}
					<p class="empty-note">no regional traffic recorded in this window yet.</p>
				{:else}
					<div class="bar-list">
						{#each current.countries as c (c.code)}
							{@const flag = isoFlagEmoji(c.code)}
							<div class="bar-row">
								<div class="bar-row-head">
									<span class="bar-name">
										{#if flag}
											<span class="flag" aria-hidden="true">{flag}</span>
										{:else if c.code === 'LOCAL'}
											<Icon name="home" size={14} />
										{:else}
											<Icon name="globe" size={14} />
										{/if}
										<span>{c.name}</span>
										{#if flag}
											<code class="iso-code">{c.code}</code>
										{/if}
									</span>
									<strong class="bar-count">{c.requests.toLocaleString()} req</strong>
								</div>
								<div class="bar-track-row">
									<Progress value={c.share} max={100} showValue={false} thickness="sm" />
									<span class="bar-pct">{c.share}%</span>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</Card>
	</div>

	<!-- Basic Network Telemetry: Status Codes / Latency / Top Endpoints -->
	<div class="net-two-col">
		<Card paper seed={913} padding="md">
			<div class="card-stack">
				<div class="card-head">
					<h3>
						<Icon name="shield" size={16} />
						<span>status &amp; health</span>
					</h3>
					<Badge variant="outline" size="sm">uptime {formatUptime(current.uptimeSeconds)}</Badge>
				</div>

				<div class="status-split">
					<DonutChart
						segments={statusSegments}
						total={statusTotal}
						centerLabel="responses"
						size={128}
						thickness={18}
					/>
					<div class="health-facts">
						<div class="fact-row">
							<span>2xx success</span>
							<strong>{current.statusGroups.s2xx.toLocaleString()}</strong>
						</div>
						<div class="fact-row">
							<span>3xx redirect</span>
							<strong>{current.statusGroups.s3xx.toLocaleString()}</strong>
						</div>
						<div class="fact-row">
							<span>4xx / 5xx errors</span>
							<strong>
								{current.totals.errors4xx} / {current.totals.errors5xx}
							</strong>
						</div>
						<div class="fact-row">
							<span>p95 latency</span>
							<strong>{current.totals.p95LatencyMs} ms</strong>
						</div>
						<div class="fact-row">
							<span>methods (GET / POST / other)</span>
							<strong>
								{current.methods.get} / {current.methods.post} / {current.methods.other}
							</strong>
						</div>
					</div>
				</div>
			</div>
		</Card>

		<Card paper seed={914} padding="md">
			<div class="card-stack">
				<div class="card-head">
					<h3>
						<Icon name="code" size={16} />
						<span>top routes</span>
					</h3>
					<Badge variant="outline" size="sm">{current.topRoutes.length}</Badge>
				</div>

				{#if current.topRoutes.length === 0}
					<p class="empty-note">no routes recorded yet.</p>
				{:else}
					<div class="routes-table">
						{#each current.topRoutes as r (r.path)}
							<div class="route-row">
								<code class="route-path">{r.path}</code>
								<span class="route-stats">
									<strong>{r.requests.toLocaleString()} req</strong>
									<span class="route-ms">{r.avgMs} ms</span>
								</span>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</Card>
	</div>

	<!-- Crash & Error Reports Table -->
	<Card paper seed={915} padding="md">
		<div class="card-stack">
			<div class="card-head">
				<h3>
					<Icon name="warning-diamond" size={16} />
					<span>crash &amp; error reports</span>
				</h3>
				<Badge variant={network.crashReports.length > 0 ? 'danger' : 'outline'} size="sm">
					{network.crashReports.length}
				</Badge>
			</div>

			{#if network.crashReports.length === 0}
				<p class="empty-note">no error pages or crashes recorded yet.</p>
			{:else}
				<div class="log-table-wrap">
					<table class="log-table">
						<thead>
							<tr>
								<th>time</th>
								<th>status</th>
								<th>page</th>
								<th>previous page</th>
								<th>action</th>
								<th>message</th>
							</tr>
						</thead>
						<tbody>
							{#each network.crashReports as cr (cr.id)}
								<tr>
									<td class="mono-cell">{formatEventTimestamp(cr.ts)}</td>
									<td>
										<Badge variant={cr.status >= 500 ? 'danger' : 'accent'} size="sm">
											{cr.status}
										</Badge>
									</td>
									<td class="mono-cell">{cr.path}</td>
									<td class="mono-cell muted">{cr.previousPath ?? '—'}</td>
									<td class="action-cell">{cr.action ?? '—'}</td>
									<td class="msg-cell">{cr.message}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</div>
	</Card>

	<!-- Recent Network Telemetry Log Table -->
	<Card paper seed={916} padding="md">
		<div class="card-stack">
			<div class="card-head">
				<h3>
					<Icon name="clock" size={16} />
					<span>recent telemetry log</span>
				</h3>
				<Badge variant="outline" size="sm">latest {current.recentEvents.length}</Badge>
			</div>

			{#if current.recentEvents.length === 0}
				<p class="empty-note">no requests logged in this window yet.</p>
			{:else}
				<div class="log-table-wrap">
					<table class="log-table">
						<thead>
							<tr>
								<th>time</th>
								<th>method</th>
								<th>status</th>
								<th>route</th>
								<th>source</th>
								<th>country</th>
								<th>latency</th>
							</tr>
						</thead>
						<tbody>
							{#each current.recentEvents as ev, idx (ev.ts + ':' + ev.path + ':' + idx)}
								<tr>
									<td class="mono-cell">{formatEventTimestamp(ev.ts)}</td>
									<td class="mono-cell">{ev.method}</td>
									<td>
										<Badge
											variant={ev.status >= 500
												? 'danger'
												: ev.status >= 400
													? 'accent'
													: 'success'}
											size="sm"
										>
											{ev.status}
										</Badge>
									</td>
									<td class="mono-cell">{ev.path}</td>
									<td>{ev.source}</td>
									<td class="mono-cell">{ev.country}</td>
									<td class="mono-cell">{ev.durationMs} ms</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</div>
	</Card>
</div>

<style>
	.net-tab {
		display: grid;
		gap: 18px;
	}

	.net-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.net-toolbar-copy {
		display: grid;
		gap: 3px;
	}

	.net-toolbar-copy h2 {
		font-size: 1.25rem;
		line-height: 1.15;
	}

	.net-sub {
		font-size: 0.9rem;
		color: var(--ui-muted);
	}

	.hero-stack,
	.card-stack {
		display: grid;
		gap: 14px;
	}

	.hero-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 14px;
	}

	.hero-title-group {
		display: grid;
		gap: 4px;
	}

	.hero-subbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 16px;
	}

	.hero-title {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-family: var(--ui-font-heading);
		font-size: 1.05rem;
	}

	.hero-readout {
		font-size: 0.84rem;
		color: var(--ui-muted);
	}

	.hero-kpis {
		display: flex;
		flex-wrap: wrap;
		gap: 18px;
	}

	.kpi {
		display: grid;
		gap: 1px;
		text-align: right;
	}

	.kpi-val {
		font-family: var(--ui-font-heading);
		font-size: 1rem;
	}

	.kpi-lbl {
		font-size: 0.76rem;
		color: var(--ui-muted);
	}

	.chart-legend {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.legend-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 9px;
		border-radius: 999px;
		border: 1.5px solid color-mix(in srgb, var(--ui-border) 28%, transparent);
		background: color-mix(in srgb, var(--ui-border) 8%, transparent);
		color: var(--ui-ink);
		font-family: var(--ui-font-sans);
		font-size: 0.78rem;
		cursor: pointer;
		transition:
			opacity 0.14s ease,
			border-color 0.14s ease;
	}

	.legend-pill.is-dim {
		opacity: 0.38;
	}

	.legend-pill.is-active,
	.legend-pill:hover {
		border-color: var(--ui-border);
	}

	.legend-dot {
		width: 8px;
		height: 8px;
		border-radius: 999px;
		flex: none;
	}

	.line-chart-wrap {
		position: relative;
		display: grid;
		gap: 4px;
		width: 100%;
	}

	.line-chart-svg {
		display: block;
		width: 100%;
		height: 184px;
		overflow: visible;
	}

	.y-tick {
		fill: var(--ui-muted);
		font-size: 10px;
	}

	.grid-line {
		stroke: color-mix(in srgb, var(--ui-border) 20%, transparent);
		stroke-width: 1;
		stroke-dasharray: 4 4;
	}

	.chart-area-path {
		transition: opacity 0.16s ease;
	}

	.chart-area-path.is-dim {
		opacity: 0.15;
	}

	.chart-line-path {
		fill: none;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: opacity 0.16s ease;
	}

	.chart-line-path.is-dim {
		opacity: 0.2;
	}

	.point-dot {
		transition:
			r 0.14s ease,
			opacity 0.16s ease;
	}

	.point-dot.is-dim {
		opacity: 0.18;
	}

	.hover-tracker {
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.16s ease;
	}

	.hover-tracker.is-visible {
		opacity: 1;
	}

	.hover-guide {
		stroke: color-mix(in srgb, var(--ui-ink) 35%, transparent);
		stroke-width: 1;
		stroke-dasharray: 3 3;
	}

	.hover-halo {
		fill: color-mix(in srgb, var(--ui-accent, #7c5cff) 25%, transparent);
	}

	.hover-dot {
		fill: var(--ui-bg, #fff5ed);
		stroke: var(--ui-accent, #7c5cff);
		stroke-width: 2.5;
	}

	.chart-tooltip {
		position: absolute;
		z-index: 6;
		transform: translateX(12px);
		min-width: 168px;
		max-width: 240px;
		padding: 8px 10px;
		border-radius: 8px;
		border: 2px solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		box-shadow: 0 8px 22px rgba(20, 8, 38, 0.24);
		pointer-events: none;
		display: grid;
		gap: 6px;
		font-size: 0.78rem;
	}

	.chart-tooltip.is-left {
		transform: translateX(calc(-100% - 12px));
	}

	.tooltip-time {
		font-family: var(--ui-font-heading);
		font-size: 0.76rem;
		color: var(--ui-muted);
		border-bottom: 1px dashed color-mix(in srgb, var(--ui-border) 25%, transparent);
		padding-bottom: 4px;
	}

	.tooltip-rows {
		display: grid;
		gap: 4px;
	}

	.tooltip-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.tooltip-key {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.chart-pointer-layer {
		position: absolute;
		inset: 0 0 20px 0;
		cursor: crosshair;
		outline: none;
	}

	.chart-axis-labels {
		display: flex;
		justify-content: space-between;
		font-size: 0.74rem;
		color: var(--ui-muted);
	}

	.net-two-col {
		display: grid;
		gap: 18px;
		align-items: stretch;
	}

	@media (min-width: 780px) {
		.net-two-col {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.card-head h3 {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-size: 1rem;
	}

	.empty-note {
		font-size: 0.88rem;
		color: var(--ui-muted);
		font-style: italic;
	}

	.bar-list {
		display: grid;
		gap: 10px;
	}

	.bar-row {
		display: grid;
		gap: 4px;
	}

	.bar-row-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		font-size: 0.86rem;
	}

	.bar-count {
		font-size: 0.82rem;
		flex: none;
	}

	.bar-track-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 10px;
	}

	.bar-pct {
		font-family: var(--ui-font-heading);
		font-size: 0.78rem;
		color: var(--ui-muted);
		text-align: right;
		white-space: nowrap;
	}

	.bar-name {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.rank-num {
		font-family: var(--ui-font-heading);
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.iso-code {
		font-size: 0.72rem;
		padding: 1px 5px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--ui-border) 14%, transparent);
		color: var(--ui-muted);
	}

	.status-split {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 18px;
	}

	.health-facts {
		flex: 1 1 200px;
		display: grid;
		gap: 8px;
	}

	.fact-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		font-size: 0.86rem;
		border-bottom: 1px dashed color-mix(in srgb, var(--ui-border) 22%, transparent);
		padding-bottom: 4px;
	}

	.fact-row span {
		color: var(--ui-muted);
	}

	.routes-table {
		display: grid;
		gap: 8px;
	}

	.route-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 6px 8px;
		border-radius: 6px;
		background: color-mix(in srgb, var(--ui-border) 8%, transparent);
	}

	.route-path {
		font-size: 0.82rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.route-stats {
		display: inline-flex;
		align-items: baseline;
		gap: 8px;
		flex: none;
		font-size: 0.82rem;
	}

	.route-ms {
		color: var(--ui-muted);
	}

	.log-table-wrap {
		overflow-x: auto;
	}

	.log-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.82rem;
	}

	.log-table th {
		text-align: left;
		font-family: var(--ui-font-heading);
		font-size: 0.76rem;
		color: var(--ui-muted);
		padding: 6px 8px;
		border-bottom: 1.5px solid color-mix(in srgb, var(--ui-border) 28%, transparent);
		white-space: nowrap;
	}

	.log-table td {
		padding: 7px 8px;
		border-bottom: 1px dashed color-mix(in srgb, var(--ui-border) 18%, transparent);
		vertical-align: middle;
	}

	.mono-cell {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.78rem;
		white-space: nowrap;
	}

	.mono-cell.muted {
		color: var(--ui-muted);
	}

	.action-cell {
		max-width: 190px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--ui-muted);
	}

	.msg-cell {
		max-width: 260px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
