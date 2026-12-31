<script lang="ts">
	import { paperTexture } from '#lib/paper.ts';
	import { outline, type TornEdge } from '#lib/wobble.ts';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHEVRON_DOWN, ICON_CHEVRON_UP } from './builtin-icons.ts';

	export interface TableColumn {
		key: string;
		label: string;
		align?: 'left' | 'center' | 'right';
		sortable?: boolean;
		numeric?: boolean;
	}

	export type TableRow = Record<string, string | number | boolean>;

	interface Props {
		columns: TableColumn[];
		rows: TableRow[];
		caption?: string;
		striped?: boolean;
		compact?: boolean;
		paper?: boolean;
		torn?: boolean;
		tornEdges?: TornEdge[];
		sortKey?: string;
		sortDir?: 'asc' | 'desc';
		emptyText?: string;
		label?: string;
		class?: string;
	}

	let {
		columns,
		rows,
		caption = '',
		striped = true,
		compact = false,
		paper = false,
		torn = false,
		tornEdges = ['bottom'],
		sortKey = $bindable(''),
		sortDir = $bindable<'asc' | 'desc'>('asc'),
		emptyText = 'No rows yet.',
		label = '',
		class: className = ''
	}: Props = $props();

	let boxW = $state(0);
	let boxH = $state(0);

	const tearPath = $derived(
		torn && boxW && boxH
			? outline(boxW, boxH, 108, 0, {
					jitter: 0,
					radius: 10,
					tear: 12,
					tearEdges: tornEdges.length > 0 ? tornEdges : ['bottom']
				})
			: ''
	);

	function toggleSort(col: TableColumn) {
		if (!col.sortable) return;
		if (sortKey === col.key) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = col.key;
			sortDir = 'asc';
		}
	}

	const sortedRows = $derived.by(() => {
		if (!sortKey) return rows;
		const dir = sortDir === 'asc' ? 1 : -1;
		return [...rows].sort((a, b) => {
			const av = a[sortKey];
			const bv = b[sortKey];
			if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
			return String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true }) * dir;
		});
	});
	const captionId = $props.id();
</script>

<figure class="ui-table-wrap {className}">
	<div
		class="ui-table-shell"
		class:is-torn={torn}
		class:is-torn-top={torn && tornEdges.includes('top')}
		class:is-torn-bottom={torn && tornEdges.includes('bottom')}
		class:has-drawn-tear={Boolean(tearPath)}
		bind:clientWidth={boxW}
		bind:clientHeight={boxH}
	>
		{#if tearPath}
			<svg
				class="ui-table-tear-svg"
				width={boxW}
				height={boxH}
				viewBox="0 0 {boxW} {boxH}"
				aria-hidden="true"
			>
				<path class="ui-table-tear-fill" d={tearPath} />
				<path class="ui-table-tear-stroke" d={tearPath} />
			</svg>
		{/if}

		{#if paper}
			<canvas
				class="ui-table-paper"
				use:paperTexture={{ seed: 419, tileWidth: 420, tileHeight: 525 }}
				style:clip-path={tearPath ? `path('${tearPath}')` : undefined}
				aria-hidden="true"
			></canvas>
		{/if}

		<div
			class="ui-table-scroll"
			role="region"
			tabindex="0"
			aria-labelledby={caption ? captionId : undefined}
			aria-label={!caption ? label || 'Data table' : undefined}
		>
			<table
				class="ui-table"
				class:is-striped={striped}
				class:is-compact={compact}
				aria-labelledby={caption ? captionId : undefined}
				aria-label={!caption && label ? label : undefined}
			>
				<thead>
					<tr>
						{#each columns as col (col.key)}
							{@const isSorted = sortKey === col.key}
							<th
								scope="col"
								style:text-align={col.align ?? (col.numeric ? 'right' : 'left')}
								aria-sort={col.sortable
									? isSorted
										? sortDir === 'asc'
											? 'ascending'
											: 'descending'
										: 'none'
									: undefined}
							>
								{#if col.sortable}
									<button
										type="button"
										class="ui-th-btn"
										class:is-right={(col.align ?? (col.numeric ? 'right' : 'left')) === 'right'}
										aria-label="Sort by {col.label}{isSorted
											? sortDir === 'asc'
												? ', currently sorted ascending'
												: ', currently sorted descending'
											: ''}"
										onclick={() => toggleSort(col)}
									>
										<span>{col.label}</span>
										<SvgIcon
											def={isSorted && sortDir === 'desc' ? ICON_CHEVRON_UP : ICON_CHEVRON_DOWN}
											size={13}
										/>
									</button>
								{:else}
									{col.label}
								{/if}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#if sortedRows.length === 0}
						<tr>
							<td class="ui-td-empty" colspan={columns.length}>{emptyText}</td>
						</tr>
					{:else}
						{#each sortedRows as row, idx (idx)}
							<tr>
								{#each columns as col (col.key)}
									<td
										class:is-num={col.numeric}
										style:text-align={col.align ?? (col.numeric ? 'right' : 'left')}
									>
										{row[col.key] ?? '—'}
									</td>
								{/each}
							</tr>
						{/each}
					{/if}
				</tbody>
			</table>
		</div>
	</div>

	{#if caption}
		<figcaption id={captionId} class="ui-table-caption">{caption}</figcaption>
	{/if}
</figure>

<style>
	.ui-table-wrap {
		margin: 0;
		display: grid;
		gap: 8px;
		width: 100%;
	}

	.ui-table-caption {
		text-align: center;
		font-family: var(--ui-font, inherit);
		font-size: 0.8rem;
		color: var(--ui-muted, #6b4718);
		padding: 0 4px;
	}

	.ui-table-shell {
		position: relative;
		isolation: isolate;
		width: 100%;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font, inherit);
		overflow: hidden;
	}

	.ui-table-shell.is-torn-top {
		padding-top: 14px;
	}
	.ui-table-shell.is-torn-bottom {
		padding-bottom: 14px;
	}

	.ui-table-shell.has-drawn-tear {
		background: transparent;
		border-color: transparent;
		overflow: visible;
	}

	.ui-table-tear-svg {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-table-tear-fill {
		fill: var(--ui-surface, #ffffff);
	}
	.ui-table-tear-stroke {
		fill: none;
		stroke: var(--ui-border, #2b0f54);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-table-paper {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		z-index: 0;
		opacity: 0.85;
		pointer-events: none;
	}

	:global([data-ui-mode='dark']) .ui-table-paper {
		opacity: 0.45;
	}

	.ui-table-scroll {
		position: relative;
		z-index: 1;
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		overscroll-behavior-x: contain;
	}

	.ui-table-scroll:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: -2px;
	}

	thead {
		position: sticky;
		top: 0;
		z-index: 2;
	}

	.ui-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}

	th,
	td {
		padding: 10px 14px;
		border-bottom: 1.5px dashed var(--ui-border-soft, #d5c6bd);
	}

	.ui-table.is-compact th,
	.ui-table.is-compact td {
		padding: 7px 11px;
		font-size: 0.84rem;
	}

	th {
		font-family: var(--ui-font-heading, inherit);
		font-weight: var(--ui-heading-weight, 600);
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 92%, var(--ui-surface, #ffffff));
		border-bottom: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		white-space: nowrap;
	}

	tbody tr:last-child td {
		border-bottom: 0;
	}

	.ui-table.is-striped tbody tr:nth-child(even) {
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 38%, transparent);
	}

	.ui-th-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		border: 0;
		padding: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
		touch-action: manipulation;
	}

	@media (pointer: coarse) {
		.ui-th-btn {
			min-height: 36px;
		}
	}

	.ui-th-btn.is-right {
		flex-direction: row-reverse;
	}

	.ui-th-btn:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
		border-radius: 4px;
	}

	td.is-num {
		font-family: var(--ui-font-mono, monospace);
		font-variant-numeric: tabular-nums;
	}

	.ui-td-empty {
		text-align: center;
		padding: 20px;
		color: var(--ui-muted, #6b4718);
	}
</style>
