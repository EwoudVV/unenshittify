<script lang="ts">
	import LazyIcon from './LazyIcon.svelte';
	import type { PixelIconName } from './pixelarticons.ts';

	export interface TimelineItem {
		id: string;
		title: string;
		description?: string;
		date?: string;
		status?: 'done' | 'active' | 'pending' | 'danger';
		icon?: PixelIconName;
	}

	interface Props {
		items: TimelineItem[];
		compact?: boolean;
		label?: string;
		class?: string;
	}

	let { items, compact = false, label = '', class: className = '' }: Props = $props();

	function defaultIcon(status?: TimelineItem['status']): PixelIconName {
		if (status === 'done') return 'check';
		if (status === 'danger') return 'warning-diamond';
		if (status === 'active') return 'sparkles';
		return 'calendar';
	}

	function statusLabel(status: TimelineItem['status']): string {
		if (status === 'done') return 'Completed';
		if (status === 'active') return 'In progress';
		if (status === 'danger') return 'Attention needed';
		return 'Pending';
	}
</script>

<ol class="ui-timeline {compact ? 'is-compact' : ''} {className}" aria-label={label || undefined}>
	{#each items as item, i (item.id)}
		{@const status = item.status ?? 'pending'}
		{@const isLast = i === items.length - 1}
		<li class="ui-tl-item ui-tl-{status}" aria-current={status === 'active' ? 'step' : undefined}>
			<div class="ui-tl-rail" aria-hidden="true">
				<span class="ui-tl-node">
					<LazyIcon name={item.icon ?? defaultIcon(status)} size={14} />
				</span>
				{#if !isLast}
					<span class="ui-tl-line"></span>
				{/if}
			</div>

			<div class="ui-tl-content">
				<div class="ui-tl-head">
					<strong class="ui-tl-title">
						{item.title}<span class="ui-sr-only"> ({statusLabel(status)})</span>
					</strong>
					{#if item.date}
						<span class="ui-tl-date">{item.date}</span>
					{/if}
				</div>
				{#if item.description}
					<p class="ui-tl-desc">{item.description}</p>
				{/if}
			</div>
		</li>
	{/each}
</ol>

<style>
	.ui-timeline {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		font-family: var(--ui-font, inherit);
		color: var(--ui-ink, #2b0f54);
	}

	.ui-tl-item {
		display: grid;
		grid-template-columns: 30px minmax(0, 1fr);
		gap: 12px;
	}

	.ui-tl-rail {
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.ui-tl-node {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--ui-radius-sm, 7px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		flex: none;
	}

	.ui-tl-done .ui-tl-node {
		background: var(--ui-success-bg, #e6f6ec);
		border-color: var(--ui-success, #1b873f);
		color: var(--ui-success, #1b873f);
	}

	.ui-tl-active .ui-tl-node {
		background: var(--ui-accent, #ffbfea);
		border-color: var(--ui-accent-border, var(--ui-border, #2b0f54));
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-tl-danger .ui-tl-node {
		background: var(--ui-danger-bg, #fff0f0);
		border-color: var(--ui-danger, #c62828);
		color: var(--ui-danger, #c62828);
	}

	.ui-tl-pending .ui-tl-node {
		background: var(--ui-surface-muted, #f1e6dc);
		color: var(--ui-muted, #6b4718);
	}

	.ui-tl-line {
		width: 0;
		flex: 1;
		min-height: 18px;
		margin: 4px 0;
		border-left: 2px dashed var(--ui-border-soft, #d5c6bd);
	}

	.ui-tl-content {
		padding: 2px 0 18px;
		display: grid;
		gap: 4px;
	}

	.ui-timeline.is-compact .ui-tl-content {
		padding-bottom: 12px;
	}

	.ui-tl-item:last-child .ui-tl-content {
		padding-bottom: 2px;
	}

	.ui-tl-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.ui-tl-title {
		font-family: var(--ui-font-heading, inherit);
		font-weight: var(--ui-heading-weight, 600);
		font-size: 0.96rem;
	}

	.ui-tl-date {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.76rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-tl-desc {
		margin: 0;
		font-size: 0.87rem;
		line-height: 1.45;
		color: var(--ui-muted, #6b4718);
	}

	.ui-sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
