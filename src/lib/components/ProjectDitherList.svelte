<script lang="ts">
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { extractImagePalette, type ExtractedPalette } from '#lib/imagePalette.ts';
	import { shipStatusBadge, shipStatusLabel } from '#lib/ships.ts';
	import { formatDuration } from '#lib/time.ts';
	import Badge from '#ui/Badge.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import Icon from '#ui/Icon.svelte';
	import ToggleGroup from '#ui/ToggleGroup.svelte';

	export interface DitherProjectItem {
		id: string | number;
		name: string;
		kind: 'software' | 'hardware';
		replacesWhat: string;
		description: string;
		hackatimeProject: string | null;
		trackedSeconds: number;
		latestStatus: string | null;
		coverImage?: string | null;
		updatedLabel?: string;
		paletteBottom?: ExtractedPalette | null;
		paletteRight?: ExtractedPalette | null;
	}

	interface Props {
		projects: DitherProjectItem[];
		emojis?: Readonly<Record<string, string>>;
		viewMode?: 'card' | 'list';
		showToolbar?: boolean;
	}

	let {
		projects,
		emojis = {},
		viewMode = $bindable<'card' | 'list'>('card'),
		showToolbar = true
	}: Props = $props();

	let isMobile = $state(false);
	let palettes = $state<Record<string, ExtractedPalette>>({});
	const imgRefs: Record<string, HTMLImageElement | undefined> = {};

	const viewOptions = [
		{ value: 'card', label: 'cards view', icon: 'grid-2x2-2' as const, iconOnly: true },
		{ value: 'list', label: 'list view', icon: 'list-box' as const, iconOnly: true }
	];

	const activeEdge = $derived<'bottom' | 'right'>(
		viewMode === 'list' && !isMobile ? 'right' : 'bottom'
	);

	function updatePaletteFor(
		project: DitherProjectItem,
		img: HTMLImageElement | undefined,
		edge: 'bottom' | 'right'
	) {
		const key = String(project.id);
		const precomputed = edge === 'right' ? project.paletteRight : project.paletteBottom;
		if (precomputed) return;
		if (!img || !img.complete || img.naturalWidth === 0) return;
		const extracted = extractImagePalette(img, edge);
		if (extracted) {
			palettes[key] = extracted;
		}
	}

	function registerImage(
		node: HTMLImageElement,
		params: { project: DitherProjectItem; edge: 'bottom' | 'right' }
	) {
		let current = params;
		imgRefs[String(current.project.id)] = node;

		const handleLoad = () => updatePaletteFor(current.project, node, current.edge);
		node.addEventListener('load', handleLoad);

		if (node.complete && node.naturalWidth > 0) {
			handleLoad();
		}

		return {
			update(next: { project: DitherProjectItem; edge: 'bottom' | 'right' }) {
				if (String(next.project.id) !== String(current.project.id)) {
					delete imgRefs[String(current.project.id)];
					imgRefs[String(next.project.id)] = node;
				}
				current = next;
				updatePaletteFor(current.project, node, current.edge);
			},
			destroy() {
				node.removeEventListener('load', handleLoad);
				if (imgRefs[String(current.project.id)] === node) {
					delete imgRefs[String(current.project.id)];
				}
			}
		};
	}

	$effect(() => {
		if (typeof window === 'undefined') return;
		const mq = window.matchMedia('(max-width: 639px)');
		const sync = () => {
			isMobile = mq.matches;
		};
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});

	$effect(() => {
		const edge = activeEdge;
		for (const project of projects) {
			const img = imgRefs[String(project.id)];
			if (img) {
				updatePaletteFor(project, img, edge);
			}
		}
	});

	function fallbackScene(index: number) {
		const scenes = [
			{ sky: '#2b0f54', cloud: '#4d267a', far: '#59296b', near: '#382247', accent: '#ffbfea' },
			{ sky: '#1b3a4b', cloud: '#2a5266', far: '#2f5a70', near: '#233044', accent: '#f1e6dc' },
			{ sky: '#4a1d24', cloud: '#6b2a34', far: '#7d3440', near: '#59292c', accent: '#ffbfea' },
			{ sky: '#19352f', cloud: '#254c43', far: '#2f5c50', near: '#223e36', accent: '#fff5ed' }
		];
		return scenes[index % scenes.length];
	}

	function fallbackPalette(index: number): ExtractedPalette {
		const presets: ExtractedPalette[] = [
			{
				bg: '#27143b',
				mid: '#4a2668',
				ink: '#fff5ed',
				muted: '#d8c4d4',
				border: '#5c3c78',
				chipBg: '#3c2554'
			},
			{
				bg: '#1c2a38',
				mid: '#2d4b61',
				ink: '#fff5ed',
				muted: '#c6cfd9',
				border: '#43586b',
				chipBg: '#2c3d4f'
			},
			{
				bg: '#421c22',
				mid: '#6e2e38',
				ink: '#fff5ed',
				muted: '#dec2c4',
				border: '#78444c',
				chipBg: '#572830'
			},
			{
				bg: '#19302a',
				mid: '#2a5247',
				ink: '#fff5ed',
				muted: '#c2d3cd',
				border: '#416359',
				chipBg: '#26423a'
			}
		];
		return presets[index % presets.length];
	}
</script>

<section class="dither-split-wrap" aria-label="projects list">
	{#if showToolbar}
		<header class="toolbar">
			<div class="toolbar-meta">
				<span class="count">
					{projects.length}
					{projects.length === 1 ? 'project' : 'projects'}
				</span>
			</div>
			<ToggleGroup
				bind:value={viewMode}
				options={viewOptions}
				type="single"
				label="layout mode"
				size="sm"
			/>
		</header>
	{/if}

	<div class="projects-collection" class:is-list={viewMode === 'list'}>
		{#each projects as project, index (project.id)}
			{@const seamSide = viewMode === 'list' && !isMobile ? 'right' : 'bottom'}
			{@const seamRows = viewMode === 'list' && !isMobile ? 22 : 16}
			{@const palette =
				(seamSide === 'right' ? project.paletteRight : project.paletteBottom) ??
				palettes[String(project.id)] ??
				(!project.coverImage ? fallbackPalette(index) : undefined)}
			<a
				class="split-card"
				class:is-list={viewMode === 'list'}
				href="/projects/{project.id}"
				style:--card-bg={palette?.bg ?? 'var(--ui-surface, #ffffff)'}
				style:--card-mid={palette?.mid ?? 'var(--ui-accent, #ffbfea)'}
				style:--card-ink={palette?.ink ?? 'var(--ui-ink, #2b0f54)'}
				style:--card-muted={palette?.muted ?? 'var(--ui-muted, #6b4718)'}
				style:--card-border={palette?.border ?? 'var(--ui-border, #230b47)'}
				style:--card-chip-bg={palette?.chipBg ?? 'var(--ui-surface-muted, #f1e6dc)'}
			>
				<div class="card-media" class:is-list={viewMode === 'list'}>
					{#if project.coverImage}
						<img
							src={project.coverImage}
							alt="{project.name} cover"
							crossorigin="anonymous"
							loading="eager"
							decoding="async"
							use:registerImage={{ project, edge: activeEdge }}
						/>
					{:else}
						{@const scene = fallbackScene(index)}
						<div
							class="media-fallback"
							class:is-list={viewMode === 'list'}
							style:background-color={scene.sky}
							aria-hidden="true"
						>
							<svg
								class="pixel-bg-svg"
								viewBox="0 0 160 100"
								preserveAspectRatio="xMidYMid slice"
								shape-rendering="crispEdges"
							>
								<rect width="160" height="100" fill={scene.sky} />
								<!-- pixel stars & moon -->
								<rect x="20" y="14" width="3" height="3" fill={scene.accent} opacity="0.65" />
								<rect x="58" y="22" width="2" height="2" fill={scene.accent} opacity="0.45" />
								<rect x="96" y="10" width="2" height="2" fill={scene.accent} opacity="0.55" />
								<rect x="132" y="16" width="10" height="10" fill={scene.accent} opacity="0.22" />
								<rect x="134" y="14" width="6" height="14" fill={scene.accent} opacity="0.22" />
								<!-- pixel clouds -->
								<rect x="14" y="30" width="24" height="4" fill={scene.cloud} />
								<rect x="18" y="26" width="14" height="4" fill={scene.cloud} />
								<rect x="108" y="34" width="30" height="4" fill={scene.cloud} />
								<rect x="114" y="30" width="18" height="4" fill={scene.cloud} />
								<!-- far pixel hills -->
								<rect x="0" y="64" width="160" height="36" fill={scene.far} />
								<rect x="8" y="58" width="28" height="6" fill={scene.far} />
								<rect x="14" y="54" width="16" height="4" fill={scene.far} />
								<rect x="92" y="56" width="36" height="8" fill={scene.far} />
								<rect x="102" y="52" width="16" height="4" fill={scene.far} />
								<!-- near pixel hills -->
								<rect x="0" y="76" width="160" height="24" fill={scene.near} />
								<rect x="44" y="70" width="44" height="6" fill={scene.near} />
								<rect x="54" y="66" width="24" height="4" fill={scene.near} />
								<rect x="128" y="72" width="32" height="4" fill={scene.near} />
							</svg>
							<div class="no-cover-badge">
								<svg
									class="no-cover-svg"
									viewBox="0 0 48 40"
									fill="none"
									xmlns="http://www.w3.org/2000/svg"
									shape-rendering="crispEdges"
								>
									<!-- pixel frame -->
									<rect
										x="4"
										y="4"
										width="40"
										height="32"
										stroke="currentColor"
										stroke-width="2"
										stroke-dasharray="4 3"
										opacity="0.6"
									/>
									<!-- pixel mountain + sun -->
									<rect x="13" y="12" width="4" height="4" fill="currentColor" opacity="0.85" />
									<path
										d="M8 30 L17 20 L23 26 L29 18 L40 30 Z"
										fill="currentColor"
										opacity="0.35"
									/>
									<!-- diagonal slash -->
									<path d="M10 34 L38 6" stroke="currentColor" stroke-width="2.5" opacity="0.9" />
								</svg>
								<span>no cover image</span>
							</div>
						</div>
					{/if}

					<div class="seam-layer" class:is-vertical={seamSide === 'right'}>
						<DitherEdge
							side={seamSide}
							bgColor="transparent"
							color={palette?.bg ?? 'var(--ui-surface, #ffffff)'}
							midColor={palette?.mid ?? 'var(--ui-accent, #ffbfea)'}
							cellSize={5}
							rows={seamRows}
							cols={64}
							layers={5}
							seed={77 + index * 13}
						/>
					</div>
				</div>

				<div class="card-body">
					<div class="body-top">
						<div class="title-row">
							<h2 class="project-title"><EmojiText text={project.name} {emojis} /></h2>
							{#if project.updatedLabel}
								<span class="updated-label">{project.updatedLabel}</span>
							{/if}
						</div>

						<div class="badge-row">
							<Badge variant="neutral" size="sm">{project.kind}</Badge>
							{#if project.hackatimeProject}
								<Badge variant="neutral" size="sm">
									{formatDuration(project.trackedSeconds)} tracked
								</Badge>
							{/if}
							<Badge variant={shipStatusBadge(project.latestStatus)} size="sm" dot>
								{shipStatusLabel(project.latestStatus)}
							</Badge>
						</div>

						{#if project.replacesWhat}
							<div class="replaces-chip" title={project.replacesWhat}>
								<span class="replaces-head">
									<Icon name="repeat" size={13} />
									<span class="replaces-k">replaces</span>
								</span>
								<span class="replaces-v"><EmojiText text={project.replacesWhat} {emojis} /></span>
							</div>
						{/if}

						{#if project.description}
							<p class="description"><EmojiText text={project.description} {emojis} /></p>
						{/if}
					</div>
				</div>
			</a>
		{/each}
	</div>
</section>

<style>
	.dither-split-wrap {
		display: flex;
		flex-direction: column;
		gap: 18px;
		min-width: 0;
		max-width: 100%;
	}

	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		min-width: 0;
	}

	.count {
		font-size: 0.9rem;
		color: var(--ui-muted, #6b4718);
	}

	.projects-collection {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		grid-auto-rows: 1fr;
		gap: 16px;
		min-width: 0;
	}

	.projects-collection.is-list {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.split-card {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-width: 0;
		max-width: 100%;
		text-decoration: none;
		border: var(--ui-border-width, 2px) solid var(--card-border, var(--ui-border, #230b47));
		border-radius: var(--ui-radius, 10px);
		overflow: hidden;
		background: var(--card-bg);
		color: var(--card-ink);
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 280ms ease-out;
		transition-timing-function: linear(0, 0.45 16%, 0.92 34%, 1.08 52%, 0.98 72%, 1.01 86%, 1);
	}

	.split-card:active {
		transform: scale(0.96, 0.94);
		transition: transform 90ms ease-out;
	}

	@media (hover: hover) and (pointer: fine) {
		.split-card:hover {
			transform: translateY(-2px);
		}
	}

	.split-card:focus-visible {
		outline: 2px solid var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.split-card.is-list {
		flex-direction: row;
		align-items: stretch;
	}

	.card-media {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 10;
		min-height: 150px;
		overflow: hidden;
		background: var(--card-bg);
		flex: none;
	}

	.card-media.is-list {
		width: clamp(260px, 42%, 360px);
		aspect-ratio: auto;
		min-height: 205px;
	}

	.card-media img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.media-fallback {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding-bottom: 52px;
		color: #fff5ed;
		overflow: hidden;
	}

	.pixel-bg-svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}

	.media-fallback.is-list {
		padding-bottom: 0;
		padding-right: 64px;
	}

	.no-cover-badge {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		font-size: 0.78rem;
		letter-spacing: 0.03em;
		opacity: 0.9;
		text-align: center;
	}

	.no-cover-svg {
		width: 44px;
		height: 36px;
	}

	.seam-layer {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		pointer-events: none;
		z-index: 2;
	}

	.seam-layer.is-vertical {
		left: auto;
		top: 0;
		bottom: 0;
		right: -1px;
		height: 100%;
	}

	.seam-layer :global(.ui-dither-edge) {
		margin: 0;
	}

	.seam-layer.is-vertical :global(.ui-dither-edge.is-vertical) {
		height: 100%;
		min-height: 0;
		margin: 0;
	}

	.card-body {
		--color-ink: var(--card-ink);
		--ui-surface-muted: var(--card-chip-bg);
		--ui-surface: var(--card-bg);
		--ui-ink: var(--card-ink);
		--ui-muted: var(--card-muted);
		--ui-border: var(--card-border);

		position: relative;
		z-index: 3;
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 16px;
		margin-top: -2px;
		padding: 14px 18px 18px;
		background: var(--card-bg);
		color: var(--card-ink);
		transition:
			background-color 0.25s ease,
			color 0.25s ease;
	}

	.split-card.is-list .card-body {
		margin-top: 0;
		margin-left: -4px;
		padding: 16px 20px 18px 6px;
		gap: 14px;
	}

	.split-card.is-list .body-top {
		gap: 8px;
	}

	.split-card.is-list .description {
		display: -webkit-box;
		line-clamp: 2;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.body-top {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-width: 0;
	}

	.title-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 6px 10px;
		flex-wrap: wrap;
		min-width: 0;
	}

	.project-title {
		margin: 0;
		font-family: var(--ui-font-heading, inherit);
		font-weight: var(--ui-heading-weight, normal);
		font-size: clamp(1.08rem, 4.5vw, 1.25rem);
		line-height: 1.2;
		color: var(--card-ink);
		overflow-wrap: anywhere;
		min-width: 0;
	}

	.updated-label {
		font-size: 0.78rem;
		color: var(--card-muted);
		white-space: nowrap;
		flex-shrink: 0;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 5px 6px;
		min-width: 0;
	}

	.replaces-chip {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 3px;
		width: 100%;
		min-width: 0;
		padding: 6px 10px;
		border-radius: 7px;
		background: var(--card-chip-bg);
		border: 1px solid var(--card-border);
		font-size: 0.84rem;
		line-height: 1.35;
		color: var(--card-muted);
	}

	.replaces-head {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.76rem;
		color: var(--card-muted);
	}

	.replaces-k {
		color: var(--card-muted);
	}

	.replaces-v {
		width: 100%;
		display: -webkit-box;
		line-clamp: 2;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		color: var(--card-ink);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.description {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.45;
		color: var(--card-ink);
		opacity: 0.92;
		overflow-wrap: anywhere;
		display: -webkit-box;
		line-clamp: 3;
		-webkit-line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	@media (max-width: 1020px) {
		.projects-collection {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 680px) {
		.projects-collection {
			grid-template-columns: 1fr;
			gap: 14px;
		}
	}

	@media (max-width: 639px) {
		.toolbar {
			position: sticky;
			top: 0;
			z-index: 8;
			padding: 8px 0;
			background: var(--ui-bg, var(--color-paper));
		}

		.toolbar :global(.ui-tg-btn) {
			min-height: 44px;
			min-width: 44px;
			touch-action: manipulation;
			-webkit-tap-highlight-color: transparent;
		}

		.projects-collection.is-list {
			gap: 12px;
		}

		.split-card.is-list {
			flex-direction: column;
		}

		.card-media {
			aspect-ratio: 16 / 10;
			min-height: 140px;
		}

		.card-media.is-list {
			width: 100%;
			aspect-ratio: 16 / 9;
			min-height: 132px;
			max-height: 168px;
		}

		.media-fallback.is-list {
			padding-right: 0;
			padding-bottom: 42px;
		}

		.split-card.is-list .card-body {
			margin-left: 0;
			margin-top: -2px;
			padding: 12px 14px 14px;
			gap: 10px;
		}
	}

	@media (max-width: 430px) {
		.card-body {
			padding: 12px 14px 15px;
			gap: 12px;
		}

		.body-top {
			gap: 8px;
		}

		.description {
			font-size: 0.88rem;
			line-height: 1.42;
		}
	}

	@media (pointer: coarse) {
		.toolbar :global(.ui-tg-btn) {
			min-height: 44px;
			min-width: 44px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.split-card,
		.split-card:hover,
		.split-card:active {
			transform: none !important;
			transition: none !important;
		}
	}

	:global([data-ui-motion='reduced']) .split-card,
	:global([data-ui-motion='reduced']) .split-card:hover,
	:global([data-ui-motion='reduced']) .split-card:active {
		transform: none !important;
		transition: none !important;
	}
</style>
