<script module lang="ts">
	const shadesCache = new Map<string, Array<{ fill: string; d: string }>>();
</script>

<script lang="ts">
	import { paperTexture } from '#lib/paper.ts';

	interface Props {
		side?: 'bottom' | 'top' | 'left' | 'right';
		tone?: 'auto' | 'accent' | 'ink' | 'muted';
		color?: string;
		midColor?: string;
		bgColor?: string;
		cellSize?: number;
		rows?: number;
		cols?: number;
		layers?: number;
		seed?: number;
		spread?: number;
		paper?: boolean;
		class?: string;
	}

	let {
		side = 'bottom',
		tone = 'auto',
		color = '',
		midColor = '',
		bgColor = '',
		cellSize = 5,
		rows = 22,
		cols = 160,
		layers = 3,
		seed = 77,
		spread = 0.56,
		paper = false,
		class: className = ''
	}: Props = $props();

	const patId = $props.id();
	const PAD = 20;

	const cell = $derived(Math.min(10, Math.max(3, Math.round(cellSize))));
	const rowCount = $derived(Math.min(36, Math.max(6, Math.round(rows))));
	const colCount = $derived(Math.min(160, Math.max(16, Math.round(cols))));
	const layerCount = $derived(Math.min(8, Math.max(3, Math.round(layers))));
	const W = $derived(colCount * cell);
	const H = $derived(rowCount * cell);
	const isVertical = $derived(side === 'left' || side === 'right');

	function mulberry32(s0: number) {
		let s = s0 | 0;
		return () => {
			s = (s + 0x6d2b79f5) | 0;
			let t = Math.imul(s ^ (s >>> 15), 1 | s);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	const shades = $derived.by(() => {
		const normalizedSeed = Math.round(seed) || 1;
		const cacheKey = `${colCount}|${cell}|${rowCount}|${layerCount}|${normalizedSeed}|${spread}`;
		const hit = shadesCache.get(cacheKey);
		if (hit) return hit;

		const rng = mulberry32(normalizedSeed);
		const p1 = rng() * Math.PI * 2;
		const p2 = rng() * Math.PI * 2;
		const p3 = rng() * Math.PI * 2;
		const grid: number[][] = Array.from({ length: rowCount }, () => new Array(colCount).fill(0));

		for (let r = 0; r < rowCount; r++) {
			const base = r / (rowCount - 1);
			for (let c = 0; c < colCount; c++) {
				const a = (2 * Math.PI * c) / colCount;
				const rawWave =
					0.45 * Math.sin(a + p1) +
					0.3 * Math.sin(2 * a + p2) +
					0.17 * Math.sin(3 * a + p3) +
					0.08 * Math.sin(5 * a + p1 * 0.7);
				const center = 0.5 + 0.14 * rawWave;
				const noise = (rng() - 0.5) * 0.28;
				const s = Math.max(0.25, Math.min(1.1, spread));
				let val = Math.max(0, Math.min(1, 0.5 + (base - center) / s + noise));
				if (r === 0) val = 0;
				if (r === rowCount - 1) val = 1;
				grid[r][c] = val;
			}
		}

		const levels = Array.from({ length: layerCount + 1 }, (_, i) => i / layerCount);
		const tones =
			layerCount === 5
				? ['', 'var(--d5-1)', 'var(--d5-2)', 'var(--d5-3)', 'var(--d5-4)', 'var(--d5-5)']
				: layerCount === 4
					? ['', 'var(--d4-1)', 'var(--d4-2)', 'var(--d4-3)', 'var(--d4-4)']
					: layerCount === 3
						? ['', 'var(--d1)', 'var(--d2)', 'var(--d3)']
						: Array.from({ length: layerCount + 1 }, (_, k) => {
								if (k === 0) return '';
								const t = k / layerCount;
								const mid = 0.35;
								if (t <= mid) {
									const u = Math.round((t / mid) * 100);
									return u === 100
										? 'var(--d-accent)'
										: `color-mix(in srgb, var(--d-accent) ${u}%, var(--d-base))`;
								}
								const u = Math.round(((t - mid) / (1 - mid)) * 100);
								return u === 100
									? 'var(--d-deep)'
									: `color-mix(in srgb, var(--d-deep) ${u}%, var(--d-accent))`;
							});
		// one path per shade instead of one <rect> per cell: a 160 x 14 edge used to be ~1,600
		// rects (17k on the shop items page), which stalled page changes on phones. runs of
		// same-shade cells in a row are merged into one rectangle in the path
		const runs = new Map<string, string[]>();
		let runFill = '';
		let runStart = 0;
		let runRow = 0;
		const flush = (endCol: number) => {
			if (!runFill) return;
			const w = (endCol - runStart) * cell;
			const d = `M${runStart * cell} ${runRow * cell + PAD}h${w}v${cell}h${-w}z`;
			const list = runs.get(runFill);
			if (list) list.push(d);
			else runs.set(runFill, [d]);
			runFill = '';
		};

		for (let r = 0; r < rowCount; r++) {
			for (let c = 0; c < colCount; c++) {
				const old = Math.max(0, Math.min(1, grid[r][c]));
				let lvl = 0;
				if (r === rowCount - 1) {
					lvl = layerCount;
				} else {
					let best = Infinity;
					for (let k = 0; k <= layerCount; k++) {
						const diff = Math.abs(old - levels[k]);
						if (diff < best) {
							best = diff;
							lvl = k;
						}
					}
				}
				const fill = lvl > 0 ? tones[lvl] : '';
				if (fill !== runFill) {
					flush(c);
					if (fill) {
						runFill = fill;
						runStart = c;
						runRow = r;
					}
				}
				const err = old - levels[lvl];
				grid[r][(c + 1) % colCount] += (err * 7) / 16;
				if (r + 1 < rowCount) {
					grid[r + 1][(c - 1 + colCount) % colCount] += (err * 3) / 16;
					grid[r + 1][c] += (err * 5) / 16;
					grid[r + 1][(c + 1) % colCount] += (err * 1) / 16;
				}
			}
			flush(colCount);
		}
		const result = [...runs].map(([fill, parts]) => ({ fill, d: parts.join('') }));
		if (shadesCache.size > 400) shadesCache.clear();
		shadesCache.set(cacheKey, result);
		return result;
	});

	const patTransform = $derived(
		side === 'top'
			? `translate(0, ${H + PAD}) scale(1, -1)`
			: side === 'left'
				? `translate(${H + PAD}, 0) rotate(90)`
				: side === 'right'
					? `translate(${-PAD}, 0) rotate(90) scale(1, -1)`
					: `translate(0, ${-PAD})`
	);
</script>

<div
	class="ui-dither-edge ui-dither-side-{side} ui-dither-tone-{tone} {className}"
	class:is-vertical={isVertical}
	style:--d-custom={color || undefined}
	style:--d-mid-custom={midColor || undefined}
	style:--d-bg-custom={bgColor || undefined}
	style:--d-band="{H}px"
	aria-hidden="true"
>
	<svg
		class="ui-dither-svg"
		width={isVertical ? H : '100%'}
		height={isVertical ? '100%' : H}
		shape-rendering="crispEdges"
	>
		<defs>
			<!-- 20px vertical buffer above & below prevents fractional-DPR tile wrapping seams -->
			<pattern
				id={patId}
				width={W}
				height={H + PAD * 2}
				patternUnits="userSpaceOnUse"
				patternTransform={patTransform}
			>
				{#if bgColor !== 'transparent'}
					<rect x="0" y="0" width={W} height={PAD} fill="var(--d-base)" />
				{/if}
				{#each shades as shade (shade.fill)}
					<path d={shade.d} fill={shade.fill} />
				{/each}
				<rect x="0" y={H + PAD} width={W} height={PAD} fill="var(--d-deep)" />
			</pattern>
		</defs>
		{#if bgColor !== 'transparent'}
			<rect width="100%" height="100%" fill="var(--d-base)" />
		{/if}
		<rect width="100%" height="100%" fill="url(#{patId})" />
	</svg>
	{#if paper}
		<canvas
			class="ui-dither-paper"
			use:paperTexture={{ seed: 707, tileWidth: 480, tileHeight: 600, centered: true }}
			aria-hidden="true"
		></canvas>
	{/if}
</div>

<style>
	.ui-dither-edge {
		--d-base: var(--d-bg-custom, var(--ui-bg, #fff5ed));
		--d-deep: var(--d-custom, var(--ui-border, #2b0f54));
		--d-accent: var(--d-mid-custom, color-mix(in srgb, var(--d-deep) 52%, var(--d-base)));
		--d1: color-mix(in srgb, var(--d-accent) 36%, var(--d-base));
		--d2: var(--d-accent);
		--d3: var(--d-deep);
		--d4-1: color-mix(in srgb, var(--d-accent) 32%, var(--d-base));
		--d4-2: color-mix(in srgb, var(--d-accent) 72%, var(--d-base));
		--d4-3: color-mix(in srgb, var(--d-deep) 48%, var(--d-accent));
		--d4-4: var(--d-deep);
		--d5-1: color-mix(in srgb, var(--d-accent) 28%, var(--d-base));
		--d5-2: color-mix(in srgb, var(--d-accent) 64%, var(--d-base));
		--d5-3: var(--d-accent);
		--d5-4: color-mix(in srgb, var(--d-deep) 55%, var(--d-accent));
		--d5-5: var(--d-deep);
		position: relative;
		display: block;
		width: 100%;
		height: var(--d-band, 110px);
		margin: -1px 0;
		line-height: 0;
		pointer-events: none;
		user-select: none;
		overflow: hidden;
		flex: none;
	}

	.ui-dither-edge.is-vertical {
		width: var(--d-band, 110px);
		height: auto;
		min-height: 200px;
		margin: 0 -1px;
	}

	.ui-dither-tone-accent {
		--d-accent: var(--d-mid-custom, var(--ui-accent, #ffbfea));
	}

	.ui-dither-tone-ink {
		--d-deep: var(--d-custom, var(--ui-ink, #2b0f54));
		--d-accent: var(--d-mid-custom, color-mix(in srgb, var(--d-deep) 44%, var(--d-base)));
	}

	.ui-dither-tone-muted {
		--d-deep: var(--d-custom, var(--ui-muted, #6b4718));
		--d-accent: var(--d-mid-custom, color-mix(in srgb, var(--d-deep) 45%, var(--d-base)));
	}

	.ui-dither-svg {
		display: block;
		width: calc(100% + 4px);
		height: calc(100% + 4px);
		margin: -2px;
	}

	.ui-dither-paper {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		pointer-events: none;
		opacity: 0.92;
	}

	:global([data-ui-mode='dark']) .ui-dither-paper {
		opacity: 0.55;
	}
</style>
