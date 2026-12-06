<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHEVRON_LEFT, ICON_CHEVRON_RIGHT } from './builtin-icons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		page?: number;
		totalPages?: number;
		siblingCount?: number;
		showEdges?: boolean;
		size?: 'sm' | 'md';
		label?: string;
		wobble?: WobbleMode;
		class?: string;
	}

	let {
		page = $bindable(1),
		totalPages = 8,
		siblingCount = 1,
		showEdges = true,
		size = 'md',
		label = 'Pagination',
		wobble = 'off',
		class: className = ''
	}: Props = $props();

	const wob = createWobbleState(() => wobble);

	const safeTotal = $derived(Math.max(1, Math.round(totalPages)));
	const current = $derived(Math.min(safeTotal, Math.max(1, Math.round(page))));

	type PageToken = number | 'dots-left' | 'dots-right';

	const tokens = $derived.by<PageToken[]>(() => {
		if (safeTotal <= 5 + siblingCount * 2) {
			return Array.from({ length: safeTotal }, (_, i) => i + 1);
		}
		const left = Math.max(2, current - siblingCount);
		const right = Math.min(safeTotal - 1, current + siblingCount);
		const out: PageToken[] = [1];
		if (left > 2) out.push('dots-left');
		for (let p = left; p <= right; p++) out.push(p);
		if (right < safeTotal - 1) out.push('dots-right');
		out.push(safeTotal);
		return out;
	});

	function go(target: number) {
		const next = Math.min(safeTotal, Math.max(1, target));
		if (next === page) return;
		page = next;
	}
</script>

<nav aria-label={label} class="ui-pag ui-pag-{size} {className}">
	{#if showEdges}
		<button
			type="button"
			class="ui-pg-btn is-edge"
			disabled={current <= 1}
			onclick={() => {
				wob.onpointerdown();
				go(current - 1);
			}}
			aria-label="Previous page"
		>
			<SvgIcon def={ICON_CHEVRON_LEFT} size={16} />
		</button>
	{/if}

	{#each tokens as tok (tok)}
		{#if typeof tok === 'string'}
			<span class="ui-pg-dots" aria-hidden="true">…</span>
		{:else}
			{@const active = tok === current}
			<button
				type="button"
				class="ui-pg-btn"
				class:is-active={active}
				class:has-wobble={active && wob.active}
				aria-label="Page {tok}"
				aria-current={active ? 'page' : undefined}
				onpointerdown={active ? wob.onpointerdown : undefined}
				onclick={() => {
					wob.onpointerdown();
					go(tok);
				}}
			>
				{#if active && wob.active}
					<Wobble radius={8} jitter={wobble === 'interact' ? 0.9 : 0.65} />
				{/if}
				<span class="ui-pg-num">{tok}</span>
			</button>
		{/if}
	{/each}

	{#if showEdges}
		<button
			type="button"
			class="ui-pg-btn is-edge"
			disabled={current >= safeTotal}
			onclick={() => {
				wob.onpointerdown();
				go(current + 1);
			}}
			aria-label="Next page"
		>
			<SvgIcon def={ICON_CHEVRON_RIGHT} size={16} />
		</button>
	{/if}
</nav>

<style>
	.ui-pag {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		font-family: var(--ui-font, inherit);
	}

	.ui-pg-btn {
		position: relative;
		isolation: isolate;
		--fill: transparent;
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: inline-flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		min-width: 36px;
		height: 36px;
		padding: 0 8px;
		border-radius: var(--ui-radius-sm, 7px);
		border: var(--ui-border-width, 2px) solid transparent;
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 600;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		text-align: center;
		cursor: pointer;
		transition:
			background-color 0.14s ease,
			border-color 0.14s ease;
	}

	.ui-pg-num {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
	}

	.ui-pag-sm .ui-pg-btn {
		min-width: 30px;
		height: 30px;
		padding: 0 6px;
		font-size: 0.82rem;
	}

	.ui-pg-btn.is-edge {
		--fill: var(--ui-surface, #ffffff);
		border-color: var(--wobble-stroke);
	}

	.ui-pg-btn:hover:not(:disabled):not(.is-active):not(.is-edge) {
		--fill: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 75%, transparent);
		border-color: color-mix(in srgb, var(--ui-border-soft, #d5c6bd) 65%, transparent);
	}

	.ui-pg-btn.is-edge:hover:not(:disabled) {
		--fill: var(--ui-surface-muted, #f1e6dc);
	}

	.ui-pg-btn.is-active {
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-accent-border, var(--ui-border, #2b0f54));
		border-color: var(--wobble-stroke);
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-pg-btn.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-pg-btn:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-pg-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.ui-pg-dots {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 24px;
		height: 36px;
		line-height: 1;
		color: var(--ui-muted, #6b4718);
		font-weight: 700;
	}

	.ui-pag-sm .ui-pg-dots {
		height: 30px;
		min-width: 20px;
	}
</style>
