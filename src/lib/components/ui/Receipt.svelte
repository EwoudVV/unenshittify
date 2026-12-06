<script module lang="ts">
	export type { ReceiptLine, ReceiptStampVariant } from './receiptStamp.ts';
</script>

<script lang="ts">
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import { outline, type TornEdge } from '#lib/wobble.ts';
	import type { Snippet } from 'svelte';
	import {
		resolveReceiptStampVariant,
		type ReceiptLine,
		type ReceiptStampVariant
	} from './receiptStamp.ts';

	interface Props {
		title?: string;
		subtitle?: string;
		ticketId?: string;
		items: ReceiptLine[];
		totalLabel?: string;
		totalValue?: string;
		stamp?: string;
		stampVariant?: ReceiptStampVariant;
		perforated?: boolean;
		torn?: boolean;
		tornEdges?: TornEdge[];
		paper?: boolean;
		seed?: number;
		footer?: Snippet;
		class?: string;
	}

	let {
		title = 'Roll Claim',
		subtitle = 'Unenshittify ledger slip',
		ticketId = '#UN-042',
		items,
		totalLabel = 'TOTAL',
		totalValue = '',
		stamp = '',
		stampVariant = 'auto',
		perforated = true,
		torn = true,
		tornEdges = ['top', 'bottom'],
		paper = true,
		seed = 303,
		footer,
		class: className = ''
	}: Props = $props();

	const titleId = $props.id();
	let cardEl: HTMLElement | undefined = $state();
	let perfEl: HTMLDivElement | undefined = $state();
	let cardW = $state(0);
	let cardH = $state(0);
	let perfY = $state<number | undefined>(undefined);
	let paperUrl = $state('');

	const resolvedStampVariant = $derived(resolveReceiptStampVariant(stamp, stampVariant));

	$effect(() => {
		if (!paper) return;
		paperUrl = getResponsiveCrumpledPaperUrl(seed);
	});

	$effect(() => {
		void cardW;
		void cardH;
		void title;
		void subtitle;
		void items;
		void stamp;
		if (!perforated || !perfEl || !cardEl) {
			perfY = undefined;
			return;
		}
		perfY = perfEl.offsetTop + perfEl.offsetHeight / 2;
	});

	const needsShape = $derived(torn || perforated);
	const shapePath = $derived(
		needsShape && cardW && cardH
			? outline(cardW, cardH, seed, 0, {
					jitter: 0,
					radius: torn ? 6 : 8,
					tear: torn ? 12 : 0,
					tearEdges: torn ? (tornEdges.length > 0 ? tornEdges : ['bottom']) : [],
					notchY: perforated ? perfY : undefined,
					notchRadius: 7
				})
			: ''
	);
</script>

<article
	bind:this={cardEl}
	class="ui-receipt {className}"
	class:is-torn-top={torn && tornEdges.includes('top')}
	class:is-torn-bottom={torn && tornEdges.includes('bottom')}
	class:has-drawn-shape={Boolean(shapePath)}
	aria-labelledby={title ? titleId : undefined}
	bind:clientWidth={cardW}
	bind:clientHeight={cardH}
>
	{#if shapePath}
		<svg
			class="ui-receipt-svg"
			width={cardW}
			height={cardH}
			viewBox="0 0 {cardW} {cardH}"
			aria-hidden="true"
		>
			<path class="ui-receipt-fill" d={shapePath} />
			<path class="ui-receipt-stroke" d={shapePath} />
		</svg>
	{/if}

	{#if paper && paperUrl}
		<div
			class="ui-receipt-paper"
			style:background-image={`url("${paperUrl}")`}
			style:clip-path={shapePath ? `path('${shapePath}')` : undefined}
			aria-hidden="true"
		></div>
	{/if}

	<header class="ui-receipt-head" class:has-stamp={Boolean(stamp)}>
		<div class="ui-receipt-copy">
			<div class="ui-receipt-meta">
				<h3 id={titleId} class="ui-receipt-title">{title}</h3>
				{#if ticketId}<code class="ui-receipt-id">{ticketId}</code>{/if}
			</div>
			{#if subtitle}<p class="ui-receipt-sub">{subtitle}</p>{/if}
		</div>
		{#if stamp}
			<span class="ui-receipt-stamp is-{resolvedStampVariant}">{stamp}</span>
		{/if}
	</header>

	{#if perforated}
		<div bind:this={perfEl} class="ui-receipt-perf" aria-hidden="true">
			<span class="ui-perf-line"></span>
		</div>
	{/if}

	<dl class="ui-receipt-lines">
		{#each items as item, idx (`${item.label}-${idx}`)}
			<div
				class="ui-receipt-row"
				class:is-deflation={item.tone === 'deflation'}
				class:is-bonus={item.tone === 'bonus'}
			>
				<dt>
					<span>{item.label}</span>
					{#if item.note}<small>{item.note}</small>{/if}
				</dt>
				<dd>{item.value}</dd>
			</div>
		{/each}
	</dl>

	{#if totalValue}
		<div class="ui-receipt-total">
			<span>{totalLabel}</span>
			<strong>{totalValue}</strong>
		</div>
	{/if}

	{#if footer}
		<footer class="ui-receipt-foot">
			{@render footer()}
		</footer>
	{/if}
</article>

<style>
	.ui-receipt {
		position: relative;
		isolation: isolate;
		display: grid;
		gap: 12px;
		width: min(360px, 100%);
		padding: 18px 20px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius-sm, 7px);
		font-family: var(--ui-font, inherit);
	}

	.ui-receipt.is-torn-top {
		padding-top: 24px;
	}
	.ui-receipt.is-torn-bottom {
		padding-bottom: 24px;
	}

	.ui-receipt.has-drawn-shape {
		background: transparent;
		border-color: transparent;
	}

	.ui-receipt-svg {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-receipt-fill {
		fill: var(--ui-surface, #ffffff);
	}
	.ui-receipt-stroke {
		fill: none;
		stroke: var(--ui-border, #2b0f54);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-receipt-paper {
		position: absolute;
		inset: 0;
		z-index: 0;
		background-size: 420px 525px;
		opacity: 0.88;
		pointer-events: none;
	}

	:global([data-ui-mode='dark']) .ui-receipt-paper {
		opacity: 0.45;
	}

	.ui-receipt-head,
	.ui-receipt-perf,
	.ui-receipt-lines,
	.ui-receipt-total,
	.ui-receipt-foot {
		position: relative;
		z-index: 1;
	}

	.ui-receipt-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 10px;
	}

	.ui-receipt-copy {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 4px;
	}

	.ui-receipt-meta {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 4px 10px;
	}

	.ui-receipt-head.has-stamp .ui-receipt-meta {
		justify-content: flex-start;
	}

	.ui-receipt-title {
		margin: 0;
		font-family: var(--ui-font-heading, inherit);
		font-size: 1.15rem;
		font-weight: var(--ui-heading-weight, normal);
		line-height: 1.2;
	}

	.ui-receipt-id {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.78rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-receipt-sub {
		margin: 0;
		font-size: 0.84rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-receipt-stamp {
		--stamp-ink: var(--ui-success, #1b873f);
		--stamp-bg: var(--ui-success-bg, #e6f6ec);
		flex-shrink: 0;
		max-width: 152px;
		padding: 3px 8px;
		border-radius: 5px;
		border: 2px solid var(--stamp-ink);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--stamp-ink) 28%, transparent);
		color: var(--stamp-ink);
		background: color-mix(in srgb, var(--stamp-bg) 86%, transparent);
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.7rem;
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: 0.05em;
		text-align: center;
		text-transform: uppercase;
		transform: rotate(-4deg);
	}

	.ui-receipt-stamp.is-changes {
		--stamp-ink: #b45309;
		--stamp-bg: #fef3c7;
		transform: rotate(-3deg);
	}

	.ui-receipt-stamp.is-rejected {
		--stamp-ink: var(--ui-danger, #c62828);
		--stamp-bg: var(--ui-danger-bg, #fdecec);
		transform: rotate(3deg);
	}

	.ui-receipt-stamp.is-neutral {
		--stamp-ink: var(--ui-ink, #2b0f54);
		--stamp-bg: var(--ui-surface-muted, #f1e6dc);
	}

	:global([data-ui-mode='dark']) .ui-receipt-stamp.is-approved {
		--stamp-ink: #7ee787;
		--stamp-bg: #162b1c;
	}

	:global([data-ui-mode='dark']) .ui-receipt-stamp.is-changes {
		--stamp-ink: #fbbf24;
		--stamp-bg: #33240d;
	}

	:global([data-ui-mode='dark']) .ui-receipt-stamp.is-rejected {
		--stamp-ink: #ff8a8a;
		--stamp-bg: #331919;
	}

	:global([data-ui-mode='dark']) .ui-receipt-stamp.is-neutral {
		--stamp-ink: var(--ui-ink, #fff5ed);
		--stamp-bg: var(--ui-surface-muted, #262523);
	}

	.ui-receipt-perf {
		display: flex;
		align-items: center;
		margin: 0 -10px;
		height: 14px;
	}

	.ui-perf-line {
		width: 100%;
		border-top: 2px dashed var(--ui-border-soft, #d5c6bd);
	}

	.ui-receipt-lines {
		margin: 0;
		display: grid;
		gap: 8px;
	}

	.ui-receipt-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		font-size: 0.88rem;
	}

	dt {
		display: grid;
		gap: 1px;
		min-width: 0;
	}
	dt small {
		font-size: 0.76rem;
		color: var(--ui-muted, #6b4718);
	}

	dd {
		margin: 0;
		font-family: var(--ui-font-mono, monospace);
		font-weight: 600;
		white-space: nowrap;
	}

	.ui-receipt-row.is-deflation dt,
	.ui-receipt-row.is-deflation dd {
		color: var(--ui-danger, #c62828);
	}

	.ui-receipt-row.is-deflation dt small {
		color: color-mix(in srgb, var(--ui-danger, #c62828) 78%, var(--ui-muted, #6b4718));
	}

	.ui-receipt-row.is-bonus dd {
		color: var(--ui-success, #1b873f);
	}

	:global([data-ui-mode='dark']) .ui-receipt-row.is-deflation dt,
	:global([data-ui-mode='dark']) .ui-receipt-row.is-deflation dd {
		color: #ff8a8a;
	}

	:global([data-ui-mode='dark']) .ui-receipt-row.is-deflation dt small {
		color: color-mix(in srgb, #ff8a8a 78%, var(--ui-muted, #bfb0a0));
	}

	:global([data-ui-mode='dark']) .ui-receipt-row.is-bonus dd {
		color: #7ee787;
	}

	.ui-receipt-total {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 10px;
		padding-top: 10px;
		border-top: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		font-size: 0.96rem;
	}

	.ui-receipt-total strong {
		font-family: var(--ui-font-mono, monospace);
		font-size: 1.05rem;
	}

	.ui-receipt-foot {
		font-size: 0.8rem;
		color: var(--ui-muted, #6b4718);
	}
</style>
