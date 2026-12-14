<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { formatDuration } from '#lib/time.ts';
	import type { PreflightReport, PreflightStatus } from '#lib/server/preflight.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import Icon from '#ui/Icon.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let preflight = $state<PreflightReport | null>(null);
	let preflightLoading = $state(true);
	let preflightError = $state('');
	let sending = $state(false);
	let hardwareStage = $state<'design' | 'build' | ''>('');
	const STAGE_TABS: TabItem[] = [
		{ value: 'design', label: 'design review' },
		{ value: 'build', label: 'final build' }
	];

	async function loadPreflight(refresh = false) {
		preflightLoading = true;
		preflightError = '';
		try {
			const res = await fetch(
				`/api/projects/${data.project.id}/preflight${refresh ? '?refresh=1' : ''}`
			);
			if (!res.ok) {
				preflightError = 'could not run pre-flight checks right now.';
				return;
			}
			preflight = (await res.json()) as PreflightReport;
		} catch {
			preflightError = 'could not run pre-flight checks right now.';
		} finally {
			preflightLoading = false;
		}
	}

	onMount(() => {
		void loadPreflight(false);
	});

	const canShip = $derived(Boolean(preflight?.summary.canShip));
	const preflightPercent = $derived.by(() => {
		if (!preflight || preflight.checks.length === 0) return 0;
		return Math.round((preflight.summary.pass / preflight.checks.length) * 100);
	});

	function statusLabel(s: PreflightStatus): string {
		if (s === 'pass') return 'PASS';
		if (s === 'warn') return 'WARN';
		return 'FAIL';
	}
</script>

<svelte:head>
	<title>ship {data.project.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="cover-zone">
		<a class="cover-back-btn" href="/projects/{data.project.id}">
			<Icon name="arrow-left" size={14} />
			<span>back to project</span>
		</a>

		<div class="top-cover">
			<div class="cover-visual">
				{#if data.project.coverImageUrl}
					<img src={data.project.coverImageUrl} alt={data.project.name} />
				{:else}
					<div class="media-fallback" style:background="#1f172b">
						<span class="no-cover-badge">no cover image</span>
					</div>
				{/if}
			</div>
			<div class="cover-seam">
				<DitherEdge
					side="bottom"
					bgColor="transparent"
					color="var(--ui-bg, #fff5ed)"
					cellSize={6}
					rows={16}
					layers={5}
					seed={77 + data.project.id}
				/>
			</div>
		</div>
	</div>

	<div class="part header-part">
		<div class="title-row">
			<h1><EmojiText text={data.project.name} /></h1>
			<div class="title-actions">
				{#if data.project.repoUrl}
					<a class="meta-link" href={data.project.repoUrl} target="_blank" rel="noreferrer">
						<Icon name="code" size={14} />
						<span>repository</span>
					</a>
				{/if}
				{#if data.project.demoUrl}
					<a class="meta-link" href={data.project.demoUrl} target="_blank" rel="noreferrer">
						<Icon name="external-link" size={14} />
						<span>demo</span>
					</a>
				{/if}
			</div>
		</div>

		<div class="badge-row">
			<Badge variant="outline" size="sm">{data.project.kind}</Badge>
			{#if data.project.hackatimeProject}
				<Badge variant="outline" size="sm">
					{formatDuration(data.project.trackedSeconds)} tracked
				</Badge>
			{/if}
			<Badge variant="neutral" size="sm">
				{data.project.journalsCount} {data.project.journalsCount === 1 ? 'journal' : 'journals'}
			</Badge>
		</div>

		{#if data.project.description}
			<p class="project-desc"><EmojiText text={data.project.description} /></p>
		{/if}

		{#if data.project.replacesWhat || data.project.whatGotWorse}
			<div class="replaces-card is-split">
				<div class="replaces-section">
					<span class="replaces-head">
						<Icon name="repeat" size={16} />
						<span>replaces</span>
					</span>
					<p class="replaces-v">
						{#if data.project.replacesWhat}
							<EmojiText text={data.project.replacesWhat} />
						{:else}
							<span class="is-empty">none set</span>
						{/if}
					</p>
				</div>

				<svg
					class="replaces-divider-svg"
					viewBox="0 0 200 8"
					preserveAspectRatio="none"
					aria-hidden="true"
				>
					<path d="M0 4 C45 2.4 115 5.6 200 4" />
				</svg>

				<div class="replaces-section">
					<div class="section-head-row">
						<span class="replaces-head">
							<Icon name="warning-diamond" size={16} />
							<span>what got worse</span>
						</span>
						{#if data.project.gotWorseLink}
							<a
								class="source-btn"
								href={data.project.gotWorseLink}
								target="_blank"
								rel="noopener nofollow"
							>
								<Icon name="external-link" size={12} />
								<span>source</span>
							</a>
						{/if}
					</div>
					<p class="replaces-v">
						{#if data.project.whatGotWorse}
							<EmojiText text={data.project.whatGotWorse} />
						{:else}
							<span class="is-empty">none set</span>
						{/if}
					</p>
				</div>
			</div>
		{/if}
	</div>

	<hr class="perf" />

	<section class="part checklist-part" aria-label="Submission checklist">
		<div class="title-row">
			<div>
				<h2>{data.isUpdate ? 'ship an update' : 'ship it'}</h2>
				<p class="lede">
					every check below has to pass before shipping. a reviewer looks at it within 3 days.
				</p>
			</div>
			<Button
				type="button"
				variant="outline"
				size="sm"
				wobble="interact"
				loading={preflightLoading}
				onclick={() => void loadPreflight(true)}
			>
				<Icon name="repeat" size={13} />
				<span>{preflightLoading ? 'checking...' : 're-run checks'}</span>
			</Button>
		</div>

		{#if preflight}
			<div class="summary-bar-wrap">
				<div class="summary-pills">
					<span class="pf-pill is-pass">{preflight.summary.pass} pass</span>
					{#if preflight.summary.warn > 0}
						<span class="pf-pill is-warn">{preflight.summary.warn} warn</span>
					{/if}
					{#if preflight.summary.fail > 0}
						<span class="pf-pill is-fail">{preflight.summary.fail} fail</span>
					{/if}
				</div>
				<div class="preflight-bar" aria-hidden="true">
					<div
						class="preflight-bar-fill"
						class:has-fail={preflight.summary.fail > 0}
						style:width="{preflightPercent}%"
					></div>
				</div>
			</div>
		{/if}

		{#if form?.problem}
			<Alert variant="danger">{form.problem}</Alert>
		{/if}

		{#if preflightError}
			<Alert variant="danger">{preflightError}</Alert>
		{:else if preflightLoading && !preflight}
			<div class="pf-card is-loading">
				<p class="preflight-loading">
					running {data.project.kind} pre-flight checks...
				</p>
			</div>
		{:else if preflight}
			<ul class="preflight-list">
				{#each preflight.checks as item (item.id)}
					<li class="pf-card is-{item.status}">
						<div class="pf-top">
							<div class="pf-left">
								<span class="pf-badge is-{item.status}">
									<Icon
										name={item.status === 'pass'
											? 'check'
											: item.status === 'warn'
												? 'zap'
												: 'close'}
										size={12}
									/>
									<span>{statusLabel(item.status)}</span>
								</span>
								<strong class="pf-title">{item.title}</strong>
							</div>
							<span class="pf-rule">{item.rule}</span>
						</div>
						<p class="pf-detail">{item.detail}</p>
						{#if item.items && item.items.length > 0}
							<ul class="pf-items">
								{#each item.items as sub (sub)}
									<li>{sub}</li>
								{/each}
							</ul>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<hr class="perf" />

	<form
		method="POST"
		class="part ship-footer"
		use:enhance={() => {
			sending = true;
			return async ({ update }) => {
				await update({ reset: false });
				sending = false;
			};
		}}
	>
		{#if preflight && !canShip}
			<Alert variant="danger">
				fix the failing check(s) above on your project or GitHub repo, then click re-run checks.
			</Alert>
		{/if}
		{#if data.project.kind === 'hardware'}
			<input type="hidden" name="stage" value={hardwareStage} />
			<div class="stage-picker">
				<span class="stage-label">hardware review stage</span>
				<Tabs
					bind:value={hardwareStage}
					items={STAGE_TABS}
					size="sm"
					wobble="interact"
					allowEmpty
					label="hardware review stage"
				/>
			</div>
			{#if canShip && !hardwareStage}
				<p class="stage-hint">pick design review or final build before shipping.</p>
			{/if}
		{/if}
		<div class="actions">
			<Button
				type="submit"
				variant="primary"
				wobble="interact"
				loading={sending}
				disabled={preflightLoading || !canShip || (data.project.kind === 'hardware' && !hardwareStage)}
			>
				<Icon name="ship" size={15} />
				<span>{sending ? 'shipping...' : 'ship it'}</span>
			</Button>
			<Button
				type="button"
				variant="outline"
				wobble="interact"
				onclick={() => void goto(`/projects/${data.project.id}`)}
			>
				back to project
			</Button>
		</div>
	</form>
</div>

<style>
	.cover-zone {
		position: relative;
		width: 100%;
	}

	.cover-back-btn {
		position: absolute;
		top: 28px;
		left: 28px;
		z-index: 4;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 11px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(in srgb, var(--ui-bg, #fff5ed) 92%, transparent);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.85rem;
		line-height: 1.2;
		text-decoration: none;
		box-shadow: 0 2px 8px rgba(35, 11, 71, 0.14);
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.cover-back-btn:hover {
		background: var(--ui-surface, #ffffff);
		transform: translateY(-1px);
	}

	.top-cover {
		position: relative;
		width: 100%;
		aspect-ratio: 21 / 9;
		min-height: 170px;
		max-height: 250px;
		overflow: hidden;
		background: var(--ui-bg, #fff5ed);
	}

	.cover-visual,
	.cover-visual img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.media-fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding-bottom: 40px;
		color: #fff5ed;
	}

	.no-cover-badge {
		font-size: 0.84rem;
		opacity: 0.85;
	}

	.cover-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -2px;
		pointer-events: none;
		z-index: 2;
	}

	.cover-seam :global(.ui-dither-edge) {
		margin: 0;
	}

	.header-part {
		padding-top: 8px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.title-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 12px;
	}

	.project-desc {
		margin: 14px 0 0;
		font-size: 1rem;
		line-height: 1.5;
		color: var(--ui-ink);
		max-width: 72ch;
	}

	.meta-link {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 11px;
		border: var(--ui-border-width, 2px) solid color-mix(in srgb, var(--ui-border) 45%, transparent);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
		font-size: 0.84rem;
		text-decoration: none;
	}

	.meta-link:hover {
		border-color: var(--ui-border);
		background: var(--ui-surface-hover, var(--ui-surface-muted));
	}

	.replaces-card {
		display: flex;
		flex-direction: column;
		justify-content: flex-start;
		gap: 16px;
		width: 100%;
		margin-top: 18px;
		padding: 16px 18px;
		border-radius: 8px;
		background: var(--ui-surface-muted, #f1e6dc);
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	.replaces-card.is-split {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: 1fr auto 1fr;
		gap: 0;
		padding: 0;
	}

	.replaces-section {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 6px;
		padding: 14px 18px;
	}

	.replaces-divider-svg {
		display: block;
		width: 100%;
		height: 8px;
		overflow: visible;
	}

	.replaces-divider-svg path {
		fill: none;
		stroke: var(--ui-border-soft, #d5c6bd);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.section-head-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.replaces-head {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-family: var(--ui-font-heading);
		font-size: 0.86rem;
		color: var(--ui-muted);
	}

	.replaces-v {
		margin: 0;
		font-size: 0.96rem;
		line-height: 1.45;
		color: var(--ui-ink);
	}

	.replaces-v .is-empty {
		color: var(--ui-muted);
	}

	.source-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 9px;
		border: 1.5px solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		font-family: var(--ui-font-heading);
		font-size: 0.78rem;
		line-height: 1.2;
		transition: background-color 0.14s ease;
	}

	.source-btn:hover {
		background: var(--ui-surface-hover);
	}

	.checklist-part h2 {
		font-size: 1.8rem;
		line-height: 1.1;
		margin: 0;
	}

	.checklist-part .lede {
		margin-top: 6px;
		color: var(--ui-muted);
	}

	.summary-bar-wrap {
		display: grid;
		gap: 10px;
		margin-top: 18px;
	}

	.summary-pills {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.pf-pill {
		display: inline-flex;
		align-items: center;
		padding: 2px 10px;
		border-radius: 999px;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.76rem;
		font-weight: 700;
	}

	.pf-pill.is-pass {
		background: color-mix(in srgb, #22c55e 22%, transparent);
		color: #4ade80;
	}

	.pf-pill.is-warn {
		background: color-mix(in srgb, #f59e0b 24%, transparent);
		color: #fbbf24;
	}

	.pf-pill.is-fail {
		background: color-mix(in srgb, #ef4444 24%, transparent);
		color: #f87171;
	}

	.preflight-bar {
		height: 6px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--ui-border) 22%, transparent);
		overflow: hidden;
	}

	.preflight-bar-fill {
		height: 100%;
		border-radius: 999px;
		background: #22c55e;
		transition: width 0.28s ease;
	}

	.preflight-bar-fill.has-fail {
		background: #ef4444;
	}

	.checklist-part {
		display: grid;
		gap: 14px;
	}

	.preflight-loading {
		margin: 0;
		color: var(--ui-muted);
	}

	.preflight-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 12px;
	}

	.pf-card {
		display: grid;
		gap: 8px;
		padding: 15px 18px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: var(--ui-radius-sm, 8px);
		background: color-mix(in srgb, var(--ui-surface, #ffffff) 60%, transparent);
	}

	.pf-card.is-pass {
		border-color: color-mix(in srgb, #22c55e 45%, transparent);
		background: color-mix(in srgb, #22c55e 8%, var(--ui-surface, #ffffff));
	}

	.pf-card.is-warn {
		border-color: color-mix(in srgb, #f59e0b 50%, transparent);
		background: color-mix(in srgb, #f59e0b 9%, var(--ui-surface, #ffffff));
	}

	.pf-card.is-fail {
		border-color: color-mix(in srgb, #ef4444 55%, transparent);
		background: color-mix(in srgb, #ef4444 9%, var(--ui-surface, #ffffff));
	}

	.pf-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.pf-left {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.pf-badge {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 9px;
		border-radius: 999px;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.74rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		flex: 0 0 auto;
	}

	.pf-badge.is-pass {
		background: #22c55e;
		color: #052e16;
	}

	.pf-badge.is-warn {
		background: #f59e0b;
		color: #1f1300;
	}

	.pf-badge.is-fail {
		background: #ef4444;
		color: #ffffff;
	}

	.pf-title {
		font-family: var(--ui-font-heading);
		font-size: 1.05rem;
		color: var(--ui-ink);
	}

	.pf-rule {
		flex: 0 0 auto;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.72rem;
		letter-spacing: 0.08em;
		color: var(--ui-muted);
	}

	.pf-detail {
		margin: 0;
		font-size: 0.9rem;
		color: color-mix(in srgb, var(--ui-ink) 86%, transparent);
		overflow-wrap: anywhere;
	}

	.pf-items {
		margin: 2px 0 0;
		padding-left: 18px;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.ship-footer {
		display: grid;
		gap: 16px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.stage-picker {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
	}

	.stage-label {
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		color: var(--ui-muted);
	}

	.stage-hint {
		margin: 0;
		font-size: 0.85rem;
		color: var(--ui-muted);
	}
</style>
