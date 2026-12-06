<script lang="ts" module>
	// Remember already-decoded paper data URLs so remounting Sidebar never waits on image decode.
	const decodedPaperUrls = new Set<string>();
</script>

<script lang="ts">
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import { outline } from '#lib/wobble.ts';
	import LazyIcon from './LazyIcon.svelte';
	import type { PixelIconName } from './pixelarticons.ts';
	import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { projectSlidingPill, trackPointerDrag } from './drag.ts';

	export interface SidebarNavItem {
		id: string;
		label: string;
		icon?: PixelIconName;
		badge?: string;
		href?: string;
		disabled?: boolean;
		mobile?: boolean;
		mobileLabel?: string;
	}

	export interface SidebarSection {
		id: string;
		title?: string;
		items: SidebarNavItem[];
		mobile?: boolean;
	}

	interface Props {
		brand?: string;
		brandSub?: string;
		brandIcon?: PixelIconName;
		brandLogo?: string;
		sections: SidebarSection[];
		activeId?: string;
		floating?: boolean;
		offsetLeft?: number;
		width?: number;
		paper?: boolean;
		torn?: boolean;
		perforated?: boolean;
		footerNote?: string;
		mobileMode?: 'dock' | 'sheet';
		mobileItems?: readonly string[];
		showSelectedLabel?: boolean;
		previewLayout?: 'auto' | 'desktop' | 'mobile';
		label?: string;
		onSelect?: (item: SidebarNavItem) => void;
		class?: string;
	}

	let {
		brand = 'unenshittify',
		brandSub = 'sheet nav',
		brandIcon,
		brandLogo = '/favicon.svg',
		sections,
		activeId = $bindable(''),
		floating = false,
		offsetLeft = 18,
		width = 246,
		paper = true,
		torn = true,
		perforated = true,
		footerNote = '100% recycled pixels',
		mobileMode = 'dock',
		mobileItems,
		showSelectedLabel = true,
		previewLayout = 'auto',
		label = '',
		onSelect,
		class: className = ''
	}: Props = $props();

	const baseId = $props.id();
	let sheetEl: HTMLDivElement | undefined = $state();
	let sheetW = $state(0);
	let sheetH = $state(0);
	let perfYs = $state<number[]>([]);

	let dockEl: HTMLElement | undefined = $state();
	let dockW = $state(0);
	let dockH = $state(0);
	let dockTrackEl: HTMLDivElement | undefined = $state();
	let dockBtnEls: (HTMLElement | undefined)[] = $state([]);
	let pillX = $state(0);
	let pillY = $state(0);
	let pillW = $state(0);
	let pillH = $state(0);
	let hasPill = $state(false);
	let draggingDock = $state(false);
	let pendingDockId = $state<string | null>(null);
	let suppressDockClick = false;

	// Non-reactive geometry cache prevents $effect measurement self-cycles & duplicate path builds.
	let prevSheetW = 0;
	let prevSheetH = 0;
	let prevPerfYs: number[] = [];
	let prevDockW = 0;
	let prevDockH = 0;

	let paperUrl = $state('');
	let paperReady = $state(false);
	let hasMounted = $state(false);
	let revealed = $state(false);

	function measureSheet() {
		if (!sheetEl) {
			if (prevSheetW !== 0) {
				prevSheetW = 0;
				sheetW = 0;
			}
			if (prevSheetH !== 0) {
				prevSheetH = 0;
				sheetH = 0;
			}
			if (prevPerfYs.length !== 0) {
				prevPerfYs = [];
				perfYs = [];
			}
			return;
		}

		const sheetRect = sheetEl.getBoundingClientRect();
		const w = Math.round(sheetRect.width);
		const h = Math.round(sheetRect.height);
		if (w !== prevSheetW) {
			prevSheetW = w;
			sheetW = w;
		}
		if (h !== prevSheetH) {
			prevSheetH = h;
			sheetH = h;
		}

		const nextPerf: number[] = [];
		if (perforated && w && h && sheetRect.height) {
			const els = sheetEl.querySelectorAll<HTMLElement>('.ui-tp-perf');
			for (const el of els) {
				const r = el.getBoundingClientRect();
				const y = Math.round((r.top - sheetRect.top + r.height / 2) * 10) / 10;
				if (Number.isFinite(y)) nextPerf.push(y);
			}
		}

		const perfChanged =
			nextPerf.length !== prevPerfYs.length || nextPerf.some((v, i) => v !== prevPerfYs[i]);
		if (perfChanged) {
			prevPerfYs = nextPerf;
			perfYs = nextPerf;
		}
	}

	$effect(() => {
		void sections;
		void perforated;
		void torn;
		void footerNote;
		void width;
		void previewLayout;
		void mobileMode;
		void className;
		measureSheet();
	});

	$effect(() => {
		if (!sheetEl || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => measureSheet());
		ro.observe(sheetEl);
		return () => ro.disconnect();
	});

	const needsSheetShape = $derived(torn || (perforated && perfYs.length > 0));
	const tearPath = $derived(
		needsSheetShape && sheetW && sheetH
			? outline(sheetW, sheetH, 808, 0, {
					jitter: 0,
					radius: 6,
					tear: torn ? 12 : 0,
					tearEdges: torn ? ['top', 'bottom'] : [],
					notchYs: perforated && perfYs.length > 0 ? perfYs : undefined,
					notchRadius: 5.5
				})
			: ''
	);

	const itemById = $derived(
		new Map(sections.flatMap((section) => section.items.map((item) => [item.id, item] as const)))
	);

	const mobileDockItems = $derived.by(() => {
		if (mobileItems !== undefined) {
			const picked: SidebarNavItem[] = [];
			for (const id of mobileItems) {
				const found = itemById.get(id);
				if (found) picked.push(found);
			}
			return picked;
		}
		const picked: SidebarNavItem[] = [];
		for (const section of sections) {
			if (section.mobile === false) continue;
			for (const item of section.items) {
				if (item.mobile === false) continue;
				picked.push(item);
			}
		}
		return picked;
	});

	const visualDockActiveId = $derived(
		draggingDock && pendingDockId !== null ? pendingDockId : activeId
	);
	const isDockDisabled = (index: number) => Boolean(mobileDockItems[index]?.disabled);

	const dockPath = $derived(
		torn && dockW && dockH
			? outline(dockW, dockH, 913, 0, {
					jitter: 0,
					radius: Math.min(20, dockH / 2),
					tear: 5,
					tearEdges: ['left', 'right']
				})
			: ''
	);

	function syncDockPill() {
		if (draggingDock) return;
		const idx = mobileDockItems.findIndex((item) => item.id === activeId);
		const el = idx >= 0 ? dockBtnEls[idx] : undefined;
		if (!el) {
			hasPill = false;
			return;
		}
		const count = mobileDockItems.length;
		const w0 = 40;
		const w1 = showSelectedLabel ? 76 : 40;
		const gap = 4;
		const rowW = count * w0 + Math.max(0, count - 1) * gap + (w1 - w0);
		const trackW = dockTrackEl?.clientWidth ?? 0;

		if (trackW >= rowW) {
			const startX = (trackW - rowW) / 2;
			pillX = Math.round((startX + idx * (w0 + gap)) * 10) / 10;
			pillY = el.offsetTop;
			pillW = w1;
			pillH = el.offsetHeight;
			hasPill = pillH > 0;
		} else {
			pillX = el.offsetLeft;
			pillY = el.offsetTop;
			pillW = el.offsetWidth;
			pillH = el.offsetHeight;
			hasPill = pillW > 0 && pillH > 0;
		}
	}

	function measureDock() {
		if (!dockEl) {
			if (prevDockW !== 0) {
				prevDockW = 0;
				dockW = 0;
			}
			if (prevDockH !== 0) {
				prevDockH = 0;
				dockH = 0;
			}
			return;
		}
		const rect = dockEl.getBoundingClientRect();
		const w = Math.round(rect.width);
		const h = Math.round(rect.height);
		if (w !== prevDockW) {
			prevDockW = w;
			dockW = w;
		}
		if (h !== prevDockH) {
			prevDockH = h;
			dockH = h;
		}
		if (!draggingDock) syncDockPill();
	}

	$effect(() => {
		void activeId;
		void mobileDockItems;
		void showSelectedLabel;
		void previewLayout;
		void mobileMode;
		void torn;
		void className;
		measureDock();
	});

	$effect(() => {
		if ((!dockEl && !dockTrackEl) || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => measureDock());
		if (dockEl) ro.observe(dockEl);
		if (dockTrackEl) ro.observe(dockTrackEl);
		return () => ro.disconnect();
	});

	$effect(() => {
		hasMounted = true;
	});

	$effect(() => {
		if (!paper) {
			paperUrl = '';
			paperReady = true;
			return;
		}
		const url = getResponsiveCrumpledPaperUrl(812);
		paperUrl = url;
		if (!url || decodedPaperUrls.has(url) || typeof Image === 'undefined') {
			paperReady = true;
			return;
		}
		paperReady = false;
		let cancelled = false;
		const img = new Image();
		img.src = url;
		const finish = () => {
			decodedPaperUrls.add(url);
			if (!cancelled) paperReady = true;
		};
		if (typeof img.decode === 'function') {
			img.decode().then(finish, finish);
		} else if (img.complete) {
			finish();
		} else {
			img.onload = finish;
			img.onerror = finish;
		}
		return () => {
			cancelled = true;
		};
	});

	const sheetGeometryReady = $derived(
		sheetW > 0 &&
			sheetH > 0 &&
			(!torn || Boolean(tearPath)) &&
			(!perforated || sections.length === 0 || perfYs.length > 0)
	);

	const dockGeometryReady = $derived(
		dockW > 0 &&
			dockH > 0 &&
			(!torn || Boolean(dockPath)) &&
			(!activeId || !mobileDockItems.some((item) => item.id === activeId) || hasPill)
	);

	const geometryReady = $derived(sheetGeometryReady || dockGeometryReady);

	$effect(() => {
		if (hasMounted && geometryReady && paperReady) {
			revealed = true;
		}
	});

	function handleSelect(item: SidebarNavItem) {
		if (item.disabled) return;
		activeId = item.id;
		onSelect?.(item);
	}

	function onDockPointerDown(index: number, item: SidebarNavItem, e: PointerEvent) {
		if (item.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
		suppressDockClick = true;

		const btns = dockBtnEls.slice(0, mobileDockItems.length);
		const startX = e.clientX;
		const startY = e.clientY;
		const btnEl = btns[index];
		const rect = dockTrackEl?.getBoundingClientRect();
		const downLocalX = dockTrackEl && rect ? startX - (rect.left + dockTrackEl.clientLeft) : 0;
		const startCenter = btnEl ? btnEl.offsetLeft + btnEl.offsetWidth / 2 : downLocalX;
		const grabCenterOffsetX = downLocalX - startCenter;

		pendingDockId = item.id;
		let activeDrag = false;

		trackPointerDrag(
			(mv) => {
				if (
					!activeDrag &&
					(Math.abs(mv.clientX - startX) >= 4 || Math.abs(mv.clientY - startY) >= 4)
				) {
					activeDrag = true;
					draggingDock = true;
				}
				if (activeDrag && dockTrackEl) {
					const proj = projectSlidingPill(
						dockTrackEl,
						btns,
						mv.clientX,
						mv.clientY,
						grabCenterOffsetX
					);
					if (!proj) return;
					pillX = proj.x;
					pillY = proj.y;
					pillW = proj.w;
					pillH = proj.h;
					hasPill = true;
					const hit = mobileDockItems[proj.nearestIdx];
					if (hit && !hit.disabled && hit.id !== pendingDockId) {
						const curIdx = mobileDockItems.findIndex((entry) => entry.id === pendingDockId);
						const curBtn = curIdx >= 0 ? btns[curIdx] : undefined;
						const hitBtn = btns[proj.nearestIdx];
						if (curBtn && hitBtn) {
							const trackRect = dockTrackEl.getBoundingClientRect();
							const localX =
								mv.clientX - (trackRect.left + dockTrackEl.clientLeft) - grabCenterOffsetX;
							const curDist = Math.abs(localX - (curBtn.offsetLeft + curBtn.offsetWidth / 2));
							const hitDist = Math.abs(localX - (hitBtn.offsetLeft + hitBtn.offsetWidth / 2));
							if (hitDist + 6 < curDist) {
								pendingDockId = hit.id;
							}
						} else {
							pendingDockId = hit.id;
						}
					}
				}
			},
			(endEvt) => {
				const commitId = pendingDockId;
				pendingDockId = null;
				if (activeDrag) draggingDock = false;
				if (endEvt.type !== 'pointercancel' && commitId !== null) {
					const targetIdx = mobileDockItems.findIndex((entry) => entry.id === commitId);
					const targetItem = targetIdx >= 0 ? mobileDockItems[targetIdx] : undefined;
					if (targetItem && !targetItem.disabled) {
						if (
							activeDrag &&
							targetItem.href &&
							dockBtnEls[targetIdx] instanceof HTMLAnchorElement
						) {
							handleSelect(targetItem);
							dockBtnEls[targetIdx].click();
						} else if (activeId !== targetItem.id || !activeDrag) {
							handleSelect(targetItem);
						}
					}
				}
				syncDockPill();
				setTimeout(() => (suppressDockClick = false), 0);
			}
		);
	}

	function onDockKeyDown(index: number, e: KeyboardEvent) {
		let targetIdx = -1;
		if (e.key === 'ArrowRight') {
			targetIdx = nextEnabledIndex(mobileDockItems.length, index, 1, isDockDisabled);
		} else if (e.key === 'ArrowLeft') {
			targetIdx = nextEnabledIndex(mobileDockItems.length, index, -1, isDockDisabled);
		} else if (e.key === 'Home') {
			targetIdx = firstEnabledIndex(mobileDockItems.length, isDockDisabled);
		} else if (e.key === 'End') {
			targetIdx = lastEnabledIndex(mobileDockItems.length, isDockDisabled);
		} else {
			return;
		}
		e.preventDefault();
		if (targetIdx >= 0) {
			const nextItem = mobileDockItems[targetIdx];
			handleSelect(nextItem);
			dockBtnEls[targetIdx]?.focus();
		}
	}
</script>

<aside
	class="ui-tp-wrap {floating ? 'is-floating' : ''} {mobileMode === 'dock'
		? 'has-mobile-dock'
		: ''} ui-tp-layout-{previewLayout} {className}"
	class:is-ready={revealed}
	style:--tp-offset="{offsetLeft}px"
	style:--tp-width="{width}px"
	aria-label="{brand} sidebar"
>
	<!-- Upright perforated toilet-paper sheet -->
	<div
		bind:this={sheetEl}
		class="ui-tp-sheet"
		class:is-torn={torn}
		class:is-perforated={perforated}
		class:has-paper={paper}
		class:has-drawn-tear={Boolean(tearPath)}
	>
		{#if tearPath}
			<svg
				class="ui-tp-tear-svg"
				width={sheetW}
				height={sheetH}
				viewBox="0 0 {sheetW} {sheetH}"
				aria-hidden="true"
			>
				<path class="ui-tp-tear-shadow" transform="translate(0, 5)" d={tearPath} />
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
					{#if brandIcon}
						<LazyIcon name={brandIcon} size={15} />
					{:else if brandLogo}
						<img class="ui-tp-brand-logo" src={brandLogo} alt="" decoding="sync" />
					{/if}
				</span>
				<div class="ui-tp-brand-text">
					<strong>{brand}</strong>
					{#if brandSub}
						<span>{brandSub}</span>
					{/if}
				</div>
			</header>

			<nav class="ui-tp-nav" aria-label={label || `${brand} navigation`}>
				{#each sections as section, sIdx (section.id)}
					{@const secTitleId = `${baseId}-sec-${sIdx}`}
					{#if perforated || sIdx > 0}
						<div class="ui-tp-perf" aria-hidden="true">
							<span class="ui-tp-dash"></span>
						</div>
					{/if}

					<div class="ui-tp-section">
						{#if section.title}
							<div id={secTitleId} class="ui-tp-title">{section.title}</div>
						{/if}
						<ul class="ui-tp-list" aria-labelledby={section.title ? secTitleId : undefined}>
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
													<LazyIcon name={item.icon} size={15} />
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
													<LazyIcon name={item.icon} size={15} />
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
			</nav>

			{#if footerNote}
				<div class="ui-tp-perf" aria-hidden="true">
					<span class="ui-tp-dash"></span>
				</div>
				<footer class="ui-tp-foot">{footerNote}</footer>
			{/if}
		</div>
	</div>

	{#if mobileMode === 'dock' && mobileDockItems.length > 0}
		<!-- Phone bottom compact torn-paper pill with click & drag sliding indicator -->
		<div class="ui-tp-dock-wrap">
			<nav
				bind:this={dockEl}
				class="ui-tp-dock"
				class:is-torn={torn}
				class:has-paper={paper}
				class:has-drawn-tear={Boolean(dockPath)}
				aria-label={label || `${brand} mobile navigation`}
			>
				{#if dockPath}
					<svg
						class="ui-tp-dock-svg"
						width={dockW}
						height={dockH}
						viewBox="0 0 {dockW} {dockH}"
						aria-hidden="true"
					>
						<path class="ui-tp-tear-shadow" transform="translate(0, 4)" d={dockPath} />
						<path class="ui-tp-tear-fill" d={dockPath} />
						<path class="ui-tp-tear-stroke" d={dockPath} />
					</svg>
				{/if}

				{#if paper && paperUrl}
					<div
						class="ui-tp-dock-paper"
						style:background-image={`url("${paperUrl}")`}
						style:clip-path={dockPath ? `path('${dockPath}')` : undefined}
						aria-hidden="true"
					></div>
				{/if}

				<div
					bind:this={dockTrackEl}
					class="ui-tp-dock-track"
					class:is-dragging={draggingDock}
					class:has-pill={hasPill}
				>
					{#if hasPill}
						<span
							class="ui-tp-dock-pill"
							aria-hidden="true"
							style:transform="translate3d({pillX}px, {pillY}px, 0)"
							style:width="{pillW}px"
							style:height="{pillH}px"
						></span>
					{/if}

					{#snippet dockItemInner(item: SidebarNavItem, showName: boolean, shortLabel: string)}
						{#if item.icon}
							<span class="ui-tp-dock-ico">
								<LazyIcon name={item.icon} size={16} />
							</span>
						{:else}
							<span class="ui-tp-dock-ico ui-tp-dock-mono">{shortLabel.slice(0, 2)}</span>
						{/if}
						{#if showSelectedLabel}
							<span class="ui-tp-dock-label" aria-hidden={!showName}>{shortLabel}</span>
						{/if}
					{/snippet}

					{#each mobileDockItems as item, idx (item.id)}
						{@const active = visualDockActiveId === item.id}
						{@const isRealActive = activeId === item.id}
						{@const shortLabel = item.mobileLabel ?? item.label}
						{@const showName = showSelectedLabel && active}
						{@const ariaText = item.badge ? `${item.label} (${item.badge})` : item.label}
						{#if item.href && !item.disabled}
							<a
								bind:this={dockBtnEls[idx]}
								href={item.href}
								class="ui-tp-dock-btn"
								class:is-active={active}
								class:has-selected-label={showName}
								aria-label={ariaText}
								title={item.label}
								aria-current={isRealActive ? 'page' : undefined}
								onpointerdown={(e) => onDockPointerDown(idx, item, e)}
								onkeydown={(e) => onDockKeyDown(idx, e)}
								onclick={() => {
									if (suppressDockClick) return;
									handleSelect(item);
								}}
							>
								{@render dockItemInner(item, showName, shortLabel)}
							</a>
						{:else}
							<button
								bind:this={dockBtnEls[idx]}
								type="button"
								class="ui-tp-dock-btn"
								class:is-active={active}
								class:has-selected-label={showName}
								disabled={item.disabled}
								aria-label={ariaText}
								title={item.label}
								aria-current={isRealActive ? 'page' : undefined}
								onpointerdown={(e) => onDockPointerDown(idx, item, e)}
								onkeydown={(e) => onDockKeyDown(idx, e)}
								onclick={() => {
									if (suppressDockClick) return;
									handleSelect(item);
								}}
							>
								{@render dockItemInner(item, showName, shortLabel)}
							</button>
						{/if}
					{/each}
				</div>
			</nav>
		</div>
	{/if}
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
		opacity: 0;
		visibility: hidden;
		transition: opacity 0.14s ease-out;
	}

	.ui-tp-wrap:not(.is-ready) {
		pointer-events: none;
	}

	.ui-tp-wrap.is-ready {
		opacity: 1;
		visibility: visible;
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
	}

	.ui-tp-sheet.is-torn {
		border-radius: 6px;
		padding-top: 14px;
		padding-bottom: 14px;
	}

	.ui-tp-sheet.has-paper:not(.has-drawn-tear),
	.ui-tp-dock.has-paper:not(.has-drawn-tear) {
		background-image:
			linear-gradient(
				132deg,
				color-mix(in srgb, var(--ui-bg, #fff5ed) 55%, transparent) 0%,
				transparent 45%,
				color-mix(in srgb, var(--ui-border-soft, #d5c6bd) 22%, transparent) 100%
			),
			linear-gradient(28deg, rgba(107, 71, 24, 0.04) 20%, transparent 65%);
	}

	.ui-tp-sheet.has-drawn-tear {
		background: transparent;
		border-color: transparent;
	}

	.ui-tp-tear-svg,
	.ui-tp-dock-svg {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-tp-tear-shadow {
		fill: color-mix(in srgb, var(--ui-border, #2b0f54) 13%, transparent);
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

	.ui-tp-paper,
	.ui-tp-dock-paper {
		position: absolute;
		inset: 0;
		z-index: 0;
		background-size: 320px 400px;
		opacity: 0.85;
		pointer-events: none;
	}

	.ui-tp-dock-paper {
		border-radius: var(--ui-radius-pill, 9999px);
	}

	.ui-tp-dock.has-drawn-tear .ui-tp-dock-paper {
		border-radius: 0;
	}

	:global([data-ui-mode='dark']) .ui-tp-paper,
	:global([data-ui-mode='dark']) .ui-tp-dock-paper {
		opacity: 0.42;
	}

	.ui-tp-inner {
		position: relative;
		z-index: 1;
		display: grid;
		gap: 8px;
		padding: 6px 12px;
	}

	.ui-tp-nav {
		display: grid;
		gap: 8px;
	}

	.ui-tp-brand {
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 4px 2px 2px;
	}

	.ui-tp-brand-mark {
		width: 30px;
		height: 30px;
		border-radius: 8px;
		border: 1.5px solid var(--ui-border, #2b0f54);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		display: grid;
		place-items: center;
		flex: none;
		overflow: hidden;
	}

	.ui-tp-brand-logo {
		width: 26px;
		height: 26px;
		display: block;
		object-fit: contain;
		pointer-events: none;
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

	/* Dashed perforation line aligned to SVG side notches */
	.ui-tp-perf {
		position: relative;
		display: flex;
		align-items: center;
		height: 10px;
		margin: 0 -4px;
	}

	.ui-tp-sheet.is-perforated:not(.has-drawn-tear) .ui-tp-perf::before,
	.ui-tp-sheet.is-perforated:not(.has-drawn-tear) .ui-tp-perf::after {
		content: '';
		position: absolute;
		top: 50%;
		width: 11px;
		height: 11px;
		border-radius: 50%;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-bg, #fff5ed);
		box-sizing: border-box;
		transform: translateY(-50%);
		pointer-events: none;
	}

	.ui-tp-sheet.is-perforated:not(.has-drawn-tear) .ui-tp-perf::before {
		left: -14.5px;
		clip-path: inset(0 0 0 50%);
	}

	.ui-tp-sheet.is-perforated:not(.has-drawn-tear) .ui-tp-perf::after {
		right: -14.5px;
		clip-path: inset(0 50% 0 0);
	}

	.ui-tp-dash {
		flex: 1;
		border-top: 1.5px dashed color-mix(in srgb, var(--ui-border-soft, #d5c6bd) 90%, transparent);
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

	.ui-tp-item:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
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

	/* Mobile bottom torn-paper pill dock */
	.ui-tp-dock-wrap {
		display: none;
		width: 100%;
		padding: 0 8px;
		box-sizing: border-box;
		justify-content: center;
	}

	.ui-tp-dock {
		position: relative;
		isolation: isolate;
		width: min(100%, var(--tp-dock-width, 320px));
		max-width: 100%;
		padding: 4px 10px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius-pill, 9999px);
		box-sizing: border-box;
	}

	.ui-tp-dock.has-drawn-tear {
		background: transparent;
		border-color: transparent;
		border-radius: 0;
	}

	.ui-tp-dock-track {
		position: relative;
		z-index: 1;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: safe center;
		gap: 4px;
		overflow-x: auto;
		scrollbar-width: none;
		touch-action: pan-y;
		user-select: none;
	}

	.ui-tp-dock-track::-webkit-scrollbar {
		display: none;
	}

	.ui-tp-dock-pill {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 0;
		box-sizing: border-box;
		background: var(--ui-accent, #ffbfea);
		border: 1.5px solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius-pill, 9999px);
		pointer-events: none;
		transition:
			transform 0.24s ease-in-out,
			width 0.24s ease-in-out;
	}

	.ui-tp-dock-track.is-dragging .ui-tp-dock-pill {
		transition: none;
	}

	.ui-tp-dock-btn {
		position: relative;
		z-index: 1;
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: 0 0 auto;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 1.5px solid transparent;
		border-radius: var(--ui-radius-pill, 9999px);
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		font: inherit;
		cursor: pointer;
		touch-action: none;
		overflow: hidden;
		transition:
			width 0.24s ease-in-out,
			color 0.2s ease-in-out;
	}

	.ui-tp-dock-btn.has-selected-label {
		width: 76px;
	}

	.ui-tp-dock-btn.is-active {
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-tp-dock-track:not(.has-pill) .ui-tp-dock-btn.is-active {
		background: var(--ui-accent, #ffbfea);
		border-color: var(--ui-border, #2b0f54);
	}

	@media (hover: hover) and (pointer: fine) {
		.ui-tp-dock-track:not(.is-dragging) .ui-tp-dock-btn:hover:not(:disabled):not(.is-active) {
			background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 65%, transparent);
		}
	}

	.ui-tp-dock-btn:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-tp-dock-btn:disabled {
		opacity: 0.42;
		cursor: not-allowed;
	}

	.ui-tp-dock-ico {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		transform: translateY(0) scale(1);
		transition: transform 0.24s ease-in-out;
	}

	.ui-tp-dock-btn.has-selected-label .ui-tp-dock-ico {
		transform: translateY(-6px) scale(0.86);
	}

	.ui-tp-dock-mono {
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		line-height: 1;
	}

	.ui-tp-dock-label {
		position: absolute;
		left: 6px;
		right: 6px;
		bottom: 4px;
		font-size: 0.62rem;
		font-weight: 700;
		line-height: 1.1;
		letter-spacing: -0.01em;
		text-align: center;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		pointer-events: none;
		opacity: 0;
		transform: translateY(4px) scale(0.92);
		transition:
			opacity 0.2s ease-in-out,
			transform 0.24s ease-in-out;
	}

	.ui-tp-dock-btn.has-selected-label .ui-tp-dock-label {
		opacity: 1;
		transform: translateY(0) scale(1);
	}

	/* Responsive mobile dock switcher (<= 768px) or explicit previewLayout='mobile' */
	.ui-tp-wrap.ui-tp-layout-mobile.has-mobile-dock {
		width: 100%;
		margin-left: 0;
	}

	.ui-tp-wrap.ui-tp-layout-mobile.has-mobile-dock .ui-tp-sheet {
		display: none;
	}

	.ui-tp-wrap.ui-tp-layout-mobile.has-mobile-dock .ui-tp-dock-wrap {
		display: flex;
	}

	.ui-tp-wrap.ui-tp-layout-mobile.has-mobile-dock.is-floating {
		top: auto;
		left: 0;
		right: 0;
		bottom: max(12px, env(safe-area-inset-bottom));
		padding: 0 12px;
		pointer-events: none;
	}

	.ui-tp-wrap.ui-tp-layout-mobile.has-mobile-dock.is-floating .ui-tp-dock {
		pointer-events: auto;
	}

	@media (max-width: 768px) {
		.ui-tp-wrap.ui-tp-layout-auto.has-mobile-dock {
			width: 100%;
			margin-left: 0;
		}

		.ui-tp-wrap.ui-tp-layout-auto.has-mobile-dock .ui-tp-sheet {
			display: none;
		}

		.ui-tp-wrap.ui-tp-layout-auto.has-mobile-dock .ui-tp-dock-wrap {
			display: flex;
		}

		.ui-tp-wrap.ui-tp-layout-auto.has-mobile-dock.is-floating {
			top: auto;
			left: 0;
			right: 0;
			bottom: max(12px, env(safe-area-inset-bottom));
			padding: 0 12px;
			pointer-events: none;
		}

		.ui-tp-wrap.ui-tp-layout-auto.has-mobile-dock.is-floating .ui-tp-dock {
			pointer-events: auto;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-tp-wrap,
		.ui-tp-dock-pill,
		.ui-tp-dock-btn,
		.ui-tp-dock-ico,
		.ui-tp-dock-label,
		.ui-tp-item {
			transition: none;
		}
	}

	:global([data-ui-motion='reduced']) .ui-tp-wrap,
	:global([data-ui-motion='reduced']) .ui-tp-dock-pill,
	:global([data-ui-motion='reduced']) .ui-tp-dock-btn,
	:global([data-ui-motion='reduced']) .ui-tp-dock-ico,
	:global([data-ui-motion='reduced']) .ui-tp-dock-label,
	:global([data-ui-motion='reduced']) .ui-tp-item {
		transition: none;
	}
</style>
