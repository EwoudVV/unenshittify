<script lang="ts">
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import { outline } from '#lib/wobble.ts';
	import Icon, { type PixelIconName } from './Icon.svelte';

	export interface SidebarNavItem {
		id: string;
		label: string;
		icon?: PixelIconName;
		badge?: string;
		href?: string;
		disabled?: boolean;
	}

	export interface SidebarSection {
		id: string;
		title?: string;
		items: SidebarNavItem[];
	}

	interface Props {
		brand?: string;
		brandSub?: string;
		brandIcon?: PixelIconName;
		sections: SidebarSection[];
		activeId?: string;
		floating?: boolean;
		offsetLeft?: number;
		width?: number;
		paper?: boolean;
		torn?: boolean;
		perforated?: boolean;
		footerNote?: string;
		onSelect?: (item: SidebarNavItem) => void;
		class?: string;
	}

	let {
		brand = 'unenshittify',
		brandSub = 'sheet nav',
		brandIcon = 'sparkles',
		sections,
		activeId = $bindable(''),
		floating = false,
		offsetLeft = 18,
		width = 246,
		paper = true,
		torn = true,
		perforated = true,
		footerNote = '100% recycled pixels',
		onSelect,
		class: className = ''
	}: Props = $props();

	let sheetW = $state(0);
	let sheetH = $state(0);
	let paperUrl = $state('');

	$effect(() => {
		if (!paper) return;
		paperUrl = getResponsiveCrumpledPaperUrl(812);
	});

	const tearPath = $derived(
		torn && sheetW && sheetH
			? outline(sheetW, sheetH, 808, 0, {
					jitter: 0,
					radius: 3,
					tear: 12,
					tearEdges: ['top', 'bottom']
				})
			: ''
	);

	function handleSelect(item: SidebarNavItem) {
		if (item.disabled) return;
		activeId = item.id;
		onSelect?.(item);
	}
</script>

<aside
	class="ui-tp-wrap {floating ? 'is-floating' : ''} {className}"
	style:--tp-offset="{offsetLeft}px"
	style:--tp-width="{width}px"
	aria-label="{brand} sidebar navigation"
>
	<!-- Floating perforated toilet-paper sheet -->
	<div
		class="ui-tp-sheet"
		class:is-torn={torn}
		class:has-drawn-tear={Boolean(tearPath)}
		bind:clientWidth={sheetW}
		bind:clientHeight={sheetH}
	>
		{#if tearPath}
			<svg
				class="ui-tp-tear-svg"
				width={sheetW}
				height={sheetH}
				viewBox="0 0 {sheetW} {sheetH}"
				aria-hidden="true"
			>
				<path class="ui-tp-tear-fill" d={tearPath} />
				<path class="ui-tp-tear-stroke" d={tearPath} />
			</svg>
		{/if}

		{#if paper && paperUrl}
			<div
				class="ui-tp-paper"
				style:background-image={`url("${paperUrl}")`}
				style:clip-path={tearPath ? `path('${tearPath}')` : undefined}
				aria-hidden="true"
			></div>
		{/if}

		<div class="ui-tp-inner">
			<!-- Brand header square -->
			<header class="ui-tp-brand">
				<span class="ui-tp-brand-mark" aria-hidden="true">
					<Icon name={brandIcon} size={15} />
				</span>
				<div class="ui-tp-brand-text">
					<strong>{brand}</strong>
					{#if brandSub}
						<span>{brandSub}</span>
					{/if}
				</div>
			</header>

			{#each sections as section, sIdx (section.id)}
				{#if perforated || sIdx > 0}
					<div class="ui-tp-perf" aria-hidden="true">
						<span class="ui-tp-notch is-left"></span>
						<span class="ui-tp-dash"></span>
						<span class="ui-tp-notch is-right"></span>
					</div>
				{/if}

				<div class="ui-tp-section">
					{#if section.title}
						<div class="ui-tp-title">{section.title}</div>
					{/if}
					<ul class="ui-tp-list">
						{#each section.items as item (item.id)}
							{@const active = activeId === item.id}
							<li>
								{#if item.href && !item.disabled}
									<a
										href={item.href}
										class="ui-tp-item"
										class:is-active={active}
										aria-current={active ? 'page' : undefined}
										onclick={() => handleSelect(item)}
									>
										<span class="ui-tp-item-left">
											{#if item.icon}
												<Icon name={item.icon} size={15} />
											{/if}
											<span>{item.label}</span>
										</span>
										{#if item.badge}
											<span class="ui-tp-badge">{item.badge}</span>
										{/if}
									</a>
								{:else}
									<button
										type="button"
										class="ui-tp-item"
										class:is-active={active}
										disabled={item.disabled}
										aria-current={active ? 'page' : undefined}
										onclick={() => handleSelect(item)}
									>
										<span class="ui-tp-item-left">
											{#if item.icon}
												<Icon name={item.icon} size={15} />
											{/if}
											<span>{item.label}</span>
										</span>
										{#if item.badge}
											<span class="ui-tp-badge">{item.badge}</span>
										{/if}
									</button>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/each}

			{#if footerNote}
				<div class="ui-tp-perf" aria-hidden="true">
					<span class="ui-tp-notch is-left"></span>
					<span class="ui-tp-dash"></span>
					<span class="ui-tp-notch is-right"></span>
				</div>
				<footer class="ui-tp-foot">{footerNote}</footer>
			{/if}
		</div>
	</div>
</aside>

<style>
	.ui-tp-wrap {
		position: relative;
		display: inline-block;
		width: min(var(--tp-width, 246px), calc(100% - var(--tp-offset, 18px)));
		margin-left: var(--tp-offset, 18px);
		max-width: 100%;
		box-sizing: border-box;
		font-family: var(--ui-font, inherit);
	}

	.ui-tp-wrap.is-floating {
		position: fixed;
		top: 18px;
		left: var(--tp-offset, 18px);
		margin-left: 0;
		z-index: 40;
	}

	/* Hanging perforated paper strip */
	.ui-tp-sheet {
		position: relative;
		isolation: isolate;
		width: 100%;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius, 10px);
		box-sizing: border-box;
		filter: drop-shadow(0 10px 20px rgba(35, 11, 71, 0.13));
	}

	.ui-tp-sheet.is-torn {
		padding-top: 14px;
		padding-bottom: 14px;
	}

	.ui-tp-sheet.has-drawn-tear {
		background: transparent;
		border-color: transparent;
	}

	.ui-tp-tear-svg {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-tp-tear-fill {
		fill: var(--ui-surface, #ffffff);
	}

	.ui-tp-tear-stroke {
		fill: none;
		stroke: var(--ui-border, #2b0f54);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-tp-paper {
		position: absolute;
		inset: 0;
		z-index: 0;
		background-size: 320px 400px;
		opacity: 0.85;
		pointer-events: none;
	}

	:global([data-ui-mode='dark']) .ui-tp-paper {
		opacity: 0.42;
	}

	.ui-tp-inner {
		position: relative;
		z-index: 1;
		display: grid;
		gap: 8px;
		padding: 6px 12px;
	}

	.ui-tp-brand {
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 4px 2px 2px;
	}

	.ui-tp-brand-mark {
		width: 28px;
		height: 28px;
		border-radius: 7px;
		border: 1.5px solid var(--ui-border, #2b0f54);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		display: grid;
		place-items: center;
		flex: none;
	}

	.ui-tp-brand-text {
		display: grid;
		line-height: 1.15;
		min-width: 0;
	}

	.ui-tp-brand-text strong {
		font-family: var(--ui-font-heading, inherit);
		font-size: 0.94rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.ui-tp-brand-text span {
		font-size: 0.72rem;
		color: var(--ui-muted, #6b4718);
		font-family: var(--ui-font-mono, monospace);
	}

	/* Perforated toilet-paper tear line + edge notches */
	.ui-tp-perf {
		position: relative;
		display: flex;
		align-items: center;
		height: 10px;
		margin: 0 -12px;
	}

	.ui-tp-dash {
		flex: 1;
		border-top: 1.5px dashed color-mix(in srgb, var(--ui-border-soft, #d5c6bd) 90%, transparent);
	}

	.ui-tp-notch {
		width: 6px;
		height: 10px;
		background: var(--ui-bg, #fff5ed);
		border: 1.5px solid var(--ui-border, #2b0f54);
		flex: none;
	}
	.ui-tp-notch.is-left {
		margin-left: -1px;
		border-left: 0;
		border-radius: 0 999px 999px 0;
	}
	.ui-tp-notch.is-right {
		margin-right: -1px;
		border-right: 0;
		border-radius: 999px 0 0 999px;
	}

	.ui-tp-section {
		display: grid;
		gap: 4px;
	}

	.ui-tp-title {
		padding: 0 6px;
		font-size: 0.68rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ui-muted, #6b4718);
	}

	.ui-tp-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 2px;
	}

	.ui-tp-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		width: 100%;
		padding: 7px 8px;
		border-radius: var(--ui-radius-sm, 7px);
		border: 1.5px solid transparent;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		font: inherit;
		font-size: 0.85rem;
		font-weight: 500;
		text-align: left;
		cursor: pointer;
		transition:
			background-color 0.12s ease,
			border-color 0.12s ease;
	}

	.ui-tp-item:hover:not(:disabled):not(.is-active) {
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 75%, transparent);
	}

	.ui-tp-item.is-active {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		border-color: var(--ui-border, #2b0f54);
		font-weight: 600;
	}

	.ui-tp-item:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.ui-tp-item-left {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.ui-tp-item-left span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.ui-tp-badge {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.68rem;
		padding: 1px 6px;
		border-radius: 9999px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-muted, #6b4718);
		flex: none;
	}

	.ui-tp-item.is-active .ui-tp-badge {
		border-color: var(--ui-border, #2b0f54);
		color: var(--ui-ink, #2b0f54);
		background: var(--ui-surface, #ffffff);
	}

	.ui-tp-foot {
		padding: 2px 6px 4px;
		font-size: 0.72rem;
		text-align: center;
		color: var(--ui-muted, #6b4718);
		font-family: var(--ui-font-mono, monospace);
	}
</style>
