<script lang="ts">
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import { outline } from '#lib/wobble.ts';
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import LazyIcon from './LazyIcon.svelte';
	import type { PixelIconName } from './pixelarticons.ts';

	interface Props {
		icon?: PixelIconName;
		title?: string;
		description?: string;
		actionLabel?: string;
		dashed?: boolean;
		torn?: boolean;
		paper?: boolean;
		onAction?: () => void;
		action?: Snippet;
		class?: string;
	}

	let {
		icon = 'sparkles',
		title = 'Nothing here yet',
		description = 'Start building a project or adjust your filters to see results.',
		actionLabel = '',
		dashed = true,
		torn = false,
		paper = false,
		onAction,
		action,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;
	const descId = `${uid}-desc`;

	let boxW = $state(0);
	let boxH = $state(0);
	let paperUrl = $state('');

	$effect(() => {
		if (!paper) return;
		paperUrl = getResponsiveCrumpledPaperUrl(523);
	});

	const tearPath = $derived(
		torn && boxW && boxH
			? outline(boxW, boxH, 317, 0, {
					jitter: 0,
					radius: 10,
					tear: 12,
					tearEdges: ['bottom']
				})
			: ''
	);
</script>

<div
	class="ui-empty {dashed && !torn ? 'is-dashed' : ''} {torn ? 'is-torn' : ''} {tearPath
		? 'has-drawn-tear'
		: ''} {className}"
	role="region"
	aria-labelledby={title ? titleId : undefined}
	aria-label={!title ? 'Empty state' : undefined}
	aria-describedby={description ? descId : undefined}
	bind:clientWidth={boxW}
	bind:clientHeight={boxH}
>
	{#if tearPath}
		<svg
			class="ui-empty-tear"
			width={boxW}
			height={boxH}
			viewBox="0 0 {boxW} {boxH}"
			aria-hidden="true"
		>
			<path class="ui-empty-fill" d={tearPath} />
			<path class="ui-empty-stroke" d={tearPath} />
		</svg>
	{/if}

	{#if paper && paperUrl}
		<div
			class="ui-empty-paper"
			style:background-image={`url("${paperUrl}")`}
			style:clip-path={tearPath ? `path('${tearPath}')` : undefined}
			aria-hidden="true"
		></div>
	{/if}

	<div class="ui-empty-inner">
		<span class="ui-empty-badge" aria-hidden="true">
			<LazyIcon name={icon} size={32} />
		</span>
		{#if title}<h3 id={titleId} class="ui-empty-title">{title}</h3>{/if}
		{#if description}<p id={descId} class="ui-empty-desc">{description}</p>{/if}

		{#if action}
			<div class="ui-empty-act">{@render action()}</div>
		{:else if actionLabel}
			<div class="ui-empty-act">
				<Button size="sm" onclick={onAction}>{actionLabel}</Button>
			</div>
		{/if}
	</div>
</div>

<style>
	.ui-empty {
		position: relative;
		isolation: isolate;
		width: 100%;
		padding: 28px 20px;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font, inherit);
	}

	.ui-empty.is-dashed {
		border-style: dashed;
		background: color-mix(
			in srgb,
			var(--ui-surface-muted, #f1e6dc) 45%,
			var(--ui-surface, #ffffff)
		);
	}

	.ui-empty.is-torn {
		padding-bottom: 34px;
	}

	.ui-empty.has-drawn-tear {
		background: transparent;
		border-color: transparent;
	}

	.ui-empty-tear {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-empty-fill {
		fill: var(--ui-surface, #ffffff);
	}
	.ui-empty-stroke {
		fill: none;
		stroke: var(--ui-border, #2b0f54);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-empty-paper {
		position: absolute;
		inset: 0;
		z-index: 0;
		background-size: 420px 525px;
		opacity: 0.85;
		pointer-events: none;
	}

	:global([data-ui-mode='dark']) .ui-empty-paper {
		opacity: 0.45;
	}

	.ui-empty-inner {
		position: relative;
		z-index: 1;
		display: grid;
		justify-items: center;
		text-align: center;
		gap: 8px;
		max-width: 340px;
		margin: 0 auto;
	}

	.ui-empty-badge {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		margin-bottom: 4px;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-empty-title {
		margin: 0;
		font-family: var(--ui-font-heading, inherit);
		font-size: 1.12rem;
		font-weight: var(--ui-heading-weight, normal);
	}

	.ui-empty-desc {
		margin: 0;
		font-size: 0.88rem;
		line-height: 1.45;
		color: var(--ui-muted, #6b4718);
	}

	.ui-empty-act {
		margin-top: 6px;
	}
</style>
