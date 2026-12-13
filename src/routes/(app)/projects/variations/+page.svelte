<script lang="ts">
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const sample = $derived(data.sampleProjects[0]);
</script>

<svelte:head>
	<title>replaces options · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="top-row">
			<div>
				<h1>replaces · options</h1>
				<p class="lede">
					3 ways to show what a project replaces without crossing out the text.
				</p>
			</div>
			<Button variant="secondary" size="sm" onclick={() => (window.location.href = '/projects')}>
				back to /projects
			</Button>
		</div>
	</div>

	<hr class="perf" />

	<div class="part options-grid">
		<!-- Option 1: Tinted Chip with Icon -->
		<section class="option-block">
			<div class="option-head">
				<Badge variant="accent" size="sm">option 1</Badge>
				<h2>tinted chip with icon</h2>
			</div>
			<p class="option-desc">
				clean pill with a <code>repeat</code> icon — works inside both dithered cards and the detail page.
			</p>

			<div
				class="mini-card"
				style:--card-bg={sample.paletteBottom?.bg ?? '#2e3f4a'}
				style:--card-mid={sample.paletteBottom?.mid ?? '#546b78'}
				style:--card-ink={sample.paletteBottom?.ink ?? '#fff5ed'}
				style:--card-muted={sample.paletteBottom?.muted ?? '#cbd6dc'}
				style:--card-border={sample.paletteBottom?.border ?? '#586973'}
				style:--card-chip-bg={sample.paletteBottom?.chipBg ?? '#3e4f59'}
			>
				<div class="mini-media">
					<img src={sample.coverImage} alt={sample.name} />
					<div class="mini-seam">
						<DitherEdge
							side="bottom"
							bgColor="transparent"
							color={sample.paletteBottom?.bg ?? '#2e3f4a'}
							midColor={sample.paletteBottom?.mid ?? '#546b78'}
							cellSize={5}
							rows={14}
							layers={5}
							seed={77}
						/>
					</div>
				</div>
				<div class="mini-body">
					<h3>{sample.name}</h3>
					<div class="opt1-chip">
						<Icon name="repeat" size={14} />
						<span class="opt1-k">replaces</span>
						<span class="opt1-v">{sample.replacesWhat}</span>
					</div>
					<p class="mini-desc">{sample.description}</p>
				</div>
			</div>
		</section>

		<!-- Option 2: Before -> After Story Block -->
		<section class="option-block">
			<div class="option-head">
				<Badge variant="outline" size="sm">option 2</Badge>
				<h2>before → after block</h2>
			</div>
			<p class="option-desc">
				pairs <code>replaces</code> and <code>what got worse</code> into a two-step comparison (great for <code>/projects/[id]</code>).
			</p>

			<Card paper padding="md">
				<div class="opt2-box">
					<div class="opt2-row is-before">
						<span class="opt2-label">used to be</span>
						<p class="opt2-val">{sample.replacesWhat}</p>
						<p class="opt2-sub">
							infinite shorts, dark patterns, and algorithmic feeds pushed over subscriptions.
						</p>
					</div>
					<div class="opt2-arrow" aria-hidden="true">
						<Icon name="arrow-right" size={16} />
					</div>
					<div class="opt2-row is-after">
						<span class="opt2-label">this replacement</span>
						<p class="opt2-val">{sample.name}</p>
						<p class="opt2-sub">{sample.description}</p>
					</div>
				</div>
			</Card>
		</section>

		<!-- Option 3: Plain Muted Subtitle -->
		<section class="option-block">
			<div class="option-head">
				<Badge variant="outline" size="sm">option 3</Badge>
				<h2>plain muted subtitle</h2>
			</div>
			<p class="option-desc">
				minimal muted line right under the title: zero extra badges or boxes.
			</p>

			<div
				class="mini-card"
				style:--card-bg={sample.paletteBottom?.bg ?? '#2e3f4a'}
				style:--card-mid={sample.paletteBottom?.mid ?? '#546b78'}
				style:--card-ink={sample.paletteBottom?.ink ?? '#fff5ed'}
				style:--card-muted={sample.paletteBottom?.muted ?? '#cbd6dc'}
				style:--card-border={sample.paletteBottom?.border ?? '#586973'}
				style:--card-chip-bg={sample.paletteBottom?.chipBg ?? '#3e4f59'}
			>
				<div class="mini-media">
					<img src={sample.coverImage} alt={sample.name} />
					<div class="mini-seam">
						<DitherEdge
							side="bottom"
							bgColor="transparent"
							color={sample.paletteBottom?.bg ?? '#2e3f4a'}
							midColor={sample.paletteBottom?.mid ?? '#546b78'}
							cellSize={5}
							rows={14}
							layers={5}
							seed={91}
						/>
					</div>
				</div>
				<div class="mini-body">
					<h3>{sample.name}</h3>
					<p class="opt3-sub">alternative to {sample.replacesWhat}</p>
					<p class="mini-desc">{sample.description}</p>
				</div>
			</div>
		</section>
	</div>
</div>

<style>
	.top-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: 16px;
	}

	.options-grid {
		display: grid;
		gap: 28px;
	}

	.option-block {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.option-head {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.option-head h2 {
		margin: 0;
		font-size: 1.35rem;
	}

	.option-desc {
		margin: 0;
		color: var(--ui-muted);
		font-size: 0.92rem;
	}

	.mini-card {
		max-width: 420px;
		border: 2px solid var(--card-border);
		border-radius: var(--ui-radius, 10px);
		overflow: hidden;
		background: var(--card-bg);
		color: var(--card-ink);
	}

	.mini-media {
		position: relative;
		aspect-ratio: 16 / 9;
		overflow: hidden;
	}

	.mini-media img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.mini-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		pointer-events: none;
	}

	.mini-seam :global(.ui-dither-edge) {
		margin: 0;
	}

	.mini-body {
		position: relative;
		z-index: 2;
		margin-top: -2px;
		padding: 14px 18px 18px;
		background: var(--card-bg);
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.mini-body h3 {
		margin: 0;
		font-size: 1.25rem;
		color: var(--card-ink);
	}

	.mini-desc {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.45;
		color: var(--card-ink);
		opacity: 0.92;
	}

	/* Option 1 */
	.opt1-chip {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		align-self: flex-start;
		padding: 4px 10px;
		border-radius: 7px;
		background: var(--card-chip-bg);
		border: 1px solid var(--card-border);
		font-size: 0.85rem;
		line-height: 1.3;
	}

	.opt1-k {
		color: var(--card-muted);
	}

	.opt1-v {
		color: var(--card-ink);
		font-weight: 600;
	}

	/* Option 2 */
	.opt2-box {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 14px;
	}

	.opt2-row {
		padding: 10px 12px;
		border-radius: 8px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface, #fff);
	}

	.opt2-row.is-after {
		border-color: var(--ui-border, #230b47);
		background: var(--ui-selected-bg, color-mix(in srgb, var(--ui-pink) 22%, #fff));
	}

	.opt2-label {
		display: block;
		font-size: 0.75rem;
		color: var(--ui-muted);
		margin-bottom: 4px;
	}

	.opt2-val {
		margin: 0;
		font-weight: 600;
		color: var(--ui-ink);
	}

	.opt2-sub {
		margin: 4px 0 0;
		font-size: 0.85rem;
		color: var(--ui-muted);
		line-height: 1.4;
	}

	.opt2-arrow {
		color: var(--ui-ink);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	/* Option 3 */
	.opt3-sub {
		margin: 0;
		font-size: 0.88rem;
		color: var(--card-muted);
	}

	@media (max-width: 639px) {
		.opt2-box {
			grid-template-columns: 1fr;
		}

		.opt2-arrow {
			transform: rotate(90deg);
		}
	}
</style>
