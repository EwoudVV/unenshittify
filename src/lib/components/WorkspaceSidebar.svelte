<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Wobble from '#lib/components/Wobble.svelte';
	import { paperTexture } from '#lib/paper.ts';
	import type { WorkspaceShellData } from '#lib/server/workspaceShell.ts';
	import Avatar from '#ui/Avatar.svelte';
	import LazyIcon from '#ui/LazyIcon.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import { trackPointerDrag } from '#ui/drag.ts';
	import type { PixelIconName } from '#ui/pixelarticons.ts';
	import '#ui/tokens.css';

	interface Props {
		data: WorkspaceShellData;
		showDock?: boolean;
		showCompactBar?: boolean;
	}

	let { data, showDock = true, showCompactBar = false }: Props = $props();

	const activeId = $derived.by(() => {
		const path = page.url.pathname;
		if (path === '/home' || path.startsWith('/home/')) return 'home';
		if (path === '/projects' || path.startsWith('/projects/')) return 'projects';
		if (path === '/shop' || path.startsWith('/shop/')) return 'shop';
		if (path === '/docs' || path.startsWith('/docs/')) return 'docs';
		if (
			path === '/settings' ||
			path.startsWith('/settings/') ||
			path === '/account' ||
			path.startsWith('/account/')
		)
			return 'account';
		if (path === '/support/tickets' || path.startsWith('/support/tickets/'))
			return 'support-tickets';
		if (path === '/support' || path.startsWith('/support/')) return 'support';
		if (path === '/review/pitches' || path.startsWith('/review/pitches/'))
			return 'review-pitches';
		if (path === '/review' || path.startsWith('/review/')) return 'review';
		if (path === '/fulfillment/items' || path.startsWith('/fulfillment/items/'))
			return 'fulfillment-items';
		if (path === '/fulfillment' || path.startsWith('/fulfillment/')) return 'fulfillment-orders';
		if (path === '/admin/search' || path.startsWith('/admin/search/')) return 'admin-search';
		if (path === '/admin/team') return 'admin-team';
		if (path === '/admin/log') return 'admin-log';
		if (path === '/admin/logs') return 'admin-logs';
		if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
		return 'projects';
	});

	interface SidebarSectionTabItem {
		id: string;
		label: string;
		href: string;
		icon: PixelIconName;
		badge?: string;
	}

	interface SidebarSectionGroup {
		id: string;
		roleLabel?: string;
		seed: number;
		items: SidebarSectionTabItem[];
	}

	// Main sidebar section: Home, Projects, Shop, Docs
	const mainItems = $derived<SidebarSectionTabItem[]>([
		{ id: 'home', label: 'Home', href: '/home', icon: 'home' },
		{
			id: 'projects',
			label: 'Projects',
			href: '/projects',
			icon: 'folder',
			badge: data.projectCount > 0 ? String(data.projectCount) : undefined
		},
		{ id: 'shop', label: 'Shop', href: '/shop', icon: 'coins' },
		{ id: 'docs', label: 'Docs', href: '/docs', icon: 'book-open' }
	]);

	// Separate sidebar sections grouped by user role (admins see all role sections)
	const sidebarSections = $derived<SidebarSectionGroup[]>([
		{
			id: 'main',
			seed: 818,
			items: mainItems
		},
		...(data.staff.support
			? [
					{
						id: 'support',
						roleLabel: 'support',
						seed: 829,
						items: [
							{
								id: 'support',
								label: 'Support',
								href: '/support',
								icon: 'inbox' as const
							},
							{
								id: 'support-tickets',
								label: 'Tickets',
								href: '/support/tickets',
								icon: 'message' as const
							}
						]
					}
				]
			: []),
		...(data.staff.review || data.staff.pitchReview
			? [
					{
						id: 'reviewer',
						roleLabel: 'reviewer',
						seed: 853,
						items: [
							...(data.staff.review
								? [
										{
											id: 'review',
											label: 'Review Queue',
											href: '/review',
											icon: 'clipboard' as const,
											badge: data.reviewCount > 0 ? String(data.reviewCount) : undefined
										}
									]
								: []),
							...(data.staff.pitchReview
								? [
										{
											id: 'review-pitches',
											label: 'Pitches',
											href: '/review/pitches',
											icon: 'lightbulb' as const,
											badge: data.pitchCount > 0 ? String(data.pitchCount) : undefined
										}
									]
								: [])
						]
					}
				]
			: []),
		...(data.staff.fulfillment
			? [
					{
						id: 'fulfillment',
						roleLabel: 'fulfillment',
						seed: 877,
						items: [
							{
								id: 'fulfillment-orders',
								label: 'Orders',
								href: '/fulfillment',
								icon: 'package' as const
							},
							{
								id: 'fulfillment-items',
								label: 'Shop Items',
								href: '/fulfillment/items',
								icon: 'store' as const
							}
						]
					}
				]
			: []),
		...(data.staff.admin
			? [
					{
						id: 'admin',
						roleLabel: 'admin',
						seed: 907,
						items: [
							{ id: 'admin', label: 'Admin', href: '/admin', icon: 'shield' as const },
							{ id: 'admin-search', label: 'Search', href: '/admin/search', icon: 'search' as const },
							{ id: 'admin-team', label: 'Team', href: '/admin/team', icon: 'users' as const },
							{ id: 'admin-log', label: 'Audit Log', href: '/admin/log', icon: 'list-box' as const },
							{ id: 'admin-logs', label: 'Server Logs', href: '/admin/logs', icon: 'terminal' as const }
						]
					}
				]
			: [])
	]);

	// Click-and-drag selection pill within each sidebar section
	let dockEl = $state<HTMLElement | undefined>(undefined);
	let navEls = $state<Record<string, HTMLElement | undefined>>({});
	let itemEls = $state<Record<string, (HTMLAnchorElement | undefined)[]>>({});
	let restingPills = $state<Record<string, { y: number; h: number }>>({});

	let openSectionId = $state<string | null>(null);
	let dragSectionId = $state<string | null>(null);
	let dragPillY = $state(0);
	let dragPillH = $state(0);
	let dragTargetIdx = $state(-1);
	let pendingNavId = $state<string | null>(null);
	let suppressClick = false;

	$effect(() => {
		if (!openSectionId || typeof window === 'undefined') return;
		const onOutsidePointerDown = (e: PointerEvent) => {
			if (dockEl && e.target instanceof Node && dockEl.contains(e.target)) return;
			openSectionId = null;
		};
		window.addEventListener('pointerdown', onOutsidePointerDown, { capture: true });
		return () => window.removeEventListener('pointerdown', onOutsidePointerDown, { capture: true });
	});

	function syncRestingPills() {
		const currentId = pendingNavId ?? activeId;
		const next: Record<string, { y: number; h: number }> = {};
		for (const section of sidebarSections) {
			const idx = section.items.findIndex((item) => item.id === currentId);
			const el = idx >= 0 ? itemEls[section.id]?.[idx] : undefined;
			if (el && el.offsetHeight > 0) {
				next[section.id] = { y: el.offsetTop, h: el.offsetHeight };
			}
		}
		restingPills = next;
	}

	$effect(() => {
		if (pendingNavId && activeId === pendingNavId) {
			pendingNavId = null;
		}
		void activeId;
		void pendingNavId;
		void sidebarSections;
		void isCompact;
		if (!dragSectionId) syncRestingPills();
	});

	$effect(() => {
		if (typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => {
			if (!dragSectionId) syncRestingPills();
		});
		for (const el of Object.values(navEls)) {
			if (el) ro.observe(el);
		}
		return () => ro.disconnect();
	});

	function projectVerticalSelection(
		navEl: HTMLElement,
		elements: readonly (HTMLElement | undefined)[],
		clientY: number,
		grabOffsetY: number
	): { y: number; h: number; nearestIdx: number } | null {
		interface RowMetric {
			idx: number;
			top: number;
			h: number;
			cy: number;
		}
		const metrics: RowMetric[] = [];
		for (let i = 0; i < elements.length; i++) {
			const el = elements[i];
			if (!el) continue;
			const h = el.offsetHeight;
			if (!h) continue;
			const top = el.offsetTop;
			metrics.push({ idx: i, top, h, cy: top + h / 2 });
		}
		if (metrics.length === 0) return null;

		const rect = navEl.getBoundingClientRect();
		const localY = clientY - (rect.top + navEl.clientTop);
		const first = metrics[0];
		const last = metrics[metrics.length - 1];
		const targetCy = Math.max(first.cy, Math.min(last.cy, localY - grabOffsetY));

		let upper = first;
		let lower = last;
		for (let i = 0; i < metrics.length - 1; i++) {
			if (targetCy >= metrics[i].cy && targetCy <= metrics[i + 1].cy) {
				upper = metrics[i];
				lower = metrics[i + 1];
				break;
			}
		}
		if (metrics.length === 1) lower = first;

		const span = lower.cy - upper.cy;
		const t = span > 0 ? Math.max(0, Math.min(1, (targetCy - upper.cy) / span)) : 0;
		const h = upper.h + (lower.h - upper.h) * t;
		const y = targetCy - h / 2;
		const nearest = t < 0.5 ? upper : lower;
		return { y, h, nearestIdx: nearest.idx };
	}

	function onItemPointerDown(section: SidebarSectionGroup, index: number, e: PointerEvent) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		const navEl = navEls[section.id];
		const els = itemEls[section.id] ?? [];
		const itemEl = els[index];
		if (!navEl || !itemEl) return;

		suppressClick = false;
		const startX = e.clientX;
		const startY = e.clientY;
		const rect = navEl.getBoundingClientRect();
		const downLocalY = startY - (rect.top + navEl.clientTop);
		const startCenter = itemEl.offsetTop + itemEl.offsetHeight / 2;
		const maxGrabOffset = itemEl.offsetHeight * 0.35;
		const grabOffsetY = Math.max(-maxGrabOffset, Math.min(maxGrabOffset, downLocalY - startCenter));

		let activeDrag = false;
		dragTargetIdx = index;

		trackPointerDrag(
			(mv) => {
				if (
					!activeDrag &&
					(Math.abs(mv.clientY - startY) >= 4 || Math.abs(mv.clientX - startX) >= 4)
				) {
					activeDrag = true;
					suppressClick = true;
					dragSectionId = section.id;
				}
				if (activeDrag && navEls[section.id]) {
					const proj = projectVerticalSelection(
						navEls[section.id]!,
						itemEls[section.id] ?? [],
						mv.clientY,
						grabOffsetY
					);
					if (!proj) return;
					dragPillY = proj.y;
					dragPillH = proj.h;
					dragTargetIdx = proj.nearestIdx;
				}
			},
			(endEvt) => {
				const targetIdx = dragTargetIdx;
				const wasDragging = activeDrag;
				const target =
					wasDragging && endEvt.type !== 'pointercancel' && targetIdx >= 0
						? section.items[targetIdx]
						: undefined;
				if (target && target.id !== activeId) {
					pendingNavId = target.id;
				}
				dragSectionId = null;
				dragTargetIdx = -1;
				if (target && target.id !== activeId) {
					// Let the 220ms pill snap animation finish before starting the route transition
					setTimeout(() => {
						void goto(target.href).finally(() => {
							pendingNavId = null;
						});
					}, 240);
				}
				setTimeout(() => {
					suppressClick = false;
				}, 0);
			}
		);
	}

	function registerItemEl(sectionId: string, idx: number, el: HTMLAnchorElement | undefined) {
		const list = (itemEls[sectionId] ??= []);
		list[idx] = el;
	}

	// Mobile/compact fallback tabs
	const compactTabs = $derived<TabItem[]>([
		...sidebarSections.flatMap((g) =>
			g.items.map((item) => ({
				value: item.id,
				label: item.badge ? `${item.label.toLowerCase()} (${item.badge})` : item.label.toLowerCase()
			}))
		),
		{ value: 'account', label: 'account' }
	]);

	function navigateByCompactId(nextId: string) {
		if (nextId === 'account') {
			if (activeId !== 'account') void goto('/settings');
			return;
		}
		for (const g of sidebarSections) {
			const found = g.items.find((i) => i.id === nextId);
			if (found) {
				void goto(found.href);
				return;
			}
		}
	}
	let isCompact = $state(false);

	onMount(() => {
		const root = document.documentElement;
		const syncCompact = () => {
			isCompact = root.getAttribute('data-ui-sidebar') === 'compact';
		};
		syncCompact();
		const mo = new MutationObserver(syncCompact);
		mo.observe(root, { attributes: true, attributeFilter: ['data-ui-sidebar'] });
		return () => mo.disconnect();
	});
</script>

{#if showDock}
	<!-- Stack of role-grouped slipped-in torn-paper sidebar sections attached to the left edge -->
	<aside
		bind:this={dockEl}
		class="sidebar-sections-dock ui-theme"
		class:is-compact={isCompact}
		aria-label="workspace sidebar sections"
	>
		{#each sidebarSections as section (section.id)}
			{@const isDraggingThis = dragSectionId === section.id}
			{@const isOpenThis = openSectionId === section.id}
			{@const restPill = restingPills[section.id]}
			{@const pillY = isDraggingThis ? dragPillY : restPill?.y}
			{@const pillH = isDraggingThis ? dragPillH : restPill?.h}
			{@const hasPill = typeof pillY === 'number' && typeof pillH === 'number' && pillH > 0}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="sidebar-section-wrap"
				class:is-open={isOpenThis}
				class:is-dragging-selection={isDraggingThis}
				onpointerdown={(e) => {
					if (e.pointerType !== 'mouse') openSectionId = section.id;
				}}
				onpointerleave={(e) => {
					if (e.pointerType === 'mouse' && openSectionId === section.id) openSectionId = null;
				}}
			>
				<div class="sidebar-section-sheet" class:has-role={Boolean(section.roleLabel)}>
					<Wobble
						tear={isCompact ? 7 : 9}
						tearEdges={['top', 'right', 'bottom']}
						radius={0}
						jitter={1.5}
						seed={section.seed}
					/>
					<canvas
						class="sidebar-section-paper"
						use:paperTexture={{ seed: section.seed, tileWidth: 240, tileHeight: 340 }}
						aria-hidden="true"
					></canvas>

					{#if section.roleLabel}
						<div class="sidebar-section-role-head">
							<span class="sidebar-section-role-tag">{section.roleLabel}</span>
						</div>
					{/if}

					<nav
						bind:this={navEls[section.id]}
						class="sidebar-section-nav"
						class:has-pill={hasPill}
						class:is-dragging={isDraggingThis}
						aria-label={section.roleLabel ?? 'main navigation'}
					>
						{#if hasPill}
							<span
								class="sidebar-selection-pill"
								style:transform="translate3d(0, {pillY}px, 0)"
								style:height="{pillH}px"
								aria-hidden="true"
							></span>
						{/if}

						{#each section.items as item, idx (item.id)}
							{@const active = isDraggingThis
								? dragTargetIdx === idx
								: (pendingNavId ?? activeId) === item.id}
							<a
								{@attach (el) => {
									registerItemEl(section.id, idx, el);
									return () => registerItemEl(section.id, idx, undefined);
								}}
								href={item.href}
								draggable="false"
								class="sidebar-section-item"
								class:is-active={active}
								aria-current={activeId === item.id ? 'page' : undefined}
								onpointerdown={(e) => onItemPointerDown(section, idx, e)}
								onclick={(e) => {
									if (suppressClick) {
										e.preventDefault();
									}
								}}
							>
								<span class="sidebar-section-label">{item.label}</span>
								{#if item.badge}
									<span class="sidebar-section-badge">{item.badge}</span>
								{/if}
								<span class="sidebar-section-ico">
									<LazyIcon name={item.icon} size={isCompact ? 15 : 17} />
									{#if item.badge}
										<span class="sidebar-section-dot" aria-hidden="true"></span>
									{/if}
								</span>
							</a>
						{/each}
					</nav>
				</div>
			</div>
		{/each}
	</aside>

	<!-- Bottom-left circular PFP account/settings button with hover slide-out Slack username -->
	<a
		href="/settings"
		class="pfp-corner ui-theme"
		class:is-active={activeId === 'account'}
		aria-label="{data.userName ?? 'account'} — account and settings"
	>
		<span class="pfp-avatar-ring">
			<Avatar
				src={data.userAvatar ?? ''}
				name={data.userFullName ?? data.userName ?? 'maker'}
				size="lg"
				shape="circle"
				status="online"
				wobble="always"
			/>
		</span>
		<span class="pfp-slide-pill">
			<span class="pfp-username">{data.userName ?? 'account'}</span>
		</span>
	</a>
{/if}

{#if showCompactBar}
	<div class="compact-tabs-bar ui-theme">
		<Tabs
			orientation="horizontal"
			size="md"
			wobble="always"
			bind:value={() => activeId, (next) => navigateByCompactId(next)}
			items={compactTabs}
			label="workspace navigation"
		/>
	</div>
{/if}

<style>
	.compact-tabs-bar {
		display: none;
	}

	.sidebar-sections-dock {
			position: fixed;
			left: -10px;
			top: 20px;
			bottom: 88px;
			z-index: 45;
			display: flex;
			flex-direction: column;
			justify-content: center;
			align-items: flex-start;
			gap: 10px;
			pointer-events: none;
		}

		.sidebar-sections-dock.is-compact {
			left: -10px;
			top: 14px;
			bottom: 80px;
			gap: 7px;
		}

		.sidebar-section-wrap {
			pointer-events: auto;
			transform-origin: left center;
			transform: translateX(calc(-100% + 74px)) rotate(-2.4deg);
			transition:
				transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
				filter 0.28s ease;
		}

		:where(.sidebar-sections-dock.is-compact) .sidebar-section-wrap {
			transform: translateX(calc(-100% + 60px)) rotate(-2deg);
		}

		.sidebar-section-wrap:focus-within,
		.sidebar-section-wrap.is-open,
		.sidebar-section-wrap.is-dragging-selection {
			transform: translateX(2px) rotate(-0.3deg);
		}

		@media (hover: hover) {
			.sidebar-section-wrap:hover {
				transform: translateX(2px) rotate(-0.3deg);
			}
		}

		.sidebar-section-sheet {
			position: relative;
			isolation: isolate;
			--fill: var(--ui-surface, #ffffff);
			--line: 3.5px;
			width: 232px;
			padding: 18px 16px 18px 24px;
			box-sizing: border-box;
			filter: drop-shadow(4px 5px 0 color-mix(in srgb, var(--color-ink) 15%, transparent));
			transition: filter 0.24s ease;
		}

		.sidebar-sections-dock.is-compact .sidebar-section-sheet {
			--line: 3px;
			width: 214px;
			padding: 11px 15px 11px 20px;
		}

		.sidebar-section-sheet.has-role {
			padding-top: 30px;
			padding-bottom: 30px;
		}

		.sidebar-sections-dock.is-compact .sidebar-section-sheet.has-role {
			padding-top: 18px;
			padding-bottom: 12px;
		}

		.sidebar-section-wrap:focus-within .sidebar-section-sheet,
		.sidebar-section-wrap.is-open .sidebar-section-sheet,
		.sidebar-section-wrap.is-dragging-selection .sidebar-section-sheet {
			filter: drop-shadow(6px 7px 0 color-mix(in srgb, var(--color-ink) 20%, transparent));
		}

		@media (hover: hover) {
			.sidebar-section-wrap:hover .sidebar-section-sheet {
				filter: drop-shadow(6px 7px 0 color-mix(in srgb, var(--color-ink) 20%, transparent));
			}
		}

		.sidebar-section-paper {
			position: absolute;
			inset: 6px 8px 6px 0;
			width: calc(100% - 8px);
			height: calc(100% - 12px);
			z-index: 0;
			opacity: 0.85;
			pointer-events: none;
		}

		.sidebar-section-role-head {
			position: absolute;
			top: 11px;
			left: 34px;
			right: 16px;
			z-index: 1;
			display: flex;
			align-items: center;
			justify-content: flex-start;
			opacity: 0;
			pointer-events: none;
			transition: opacity 0.16s ease;
		}

		.sidebar-sections-dock.is-compact .sidebar-section-role-head {
			top: 7px;
			left: 26px;
			right: 12px;
		}

		.sidebar-section-wrap:focus-within .sidebar-section-role-head,
		.sidebar-section-wrap.is-open .sidebar-section-role-head,
		.sidebar-section-wrap.is-dragging-selection .sidebar-section-role-head {
			opacity: 1;
		}

		@media (hover: hover) {
			.sidebar-section-wrap:hover .sidebar-section-role-head {
				opacity: 1;
			}
		}

		.sidebar-section-role-tag {
			font-family: var(--ui-font-mono, monospace);
			font-size: 0.64rem;
			font-weight: 700;
			text-transform: uppercase;
			letter-spacing: 0.08em;
			color: var(--ui-muted, var(--color-eyes));
			background: var(--ui-surface-muted, var(--color-perf));
			padding: 2px 7px;
			border-radius: 5px;
		}

		.sidebar-section-nav {
			position: relative;
			z-index: 1;
			display: grid;
			gap: 4px;
			user-select: none;
		}

		.sidebar-sections-dock.is-compact .sidebar-section-nav {
			gap: 5px;
		}

		.sidebar-selection-pill {
			position: absolute;
			top: 0;
			left: 0;
			right: 0;
			z-index: 0;
			box-sizing: border-box;
			background: var(--ui-accent, var(--color-blush));
			border: 2px solid var(--ui-border, var(--color-ink));
			border-radius: 8px;
			pointer-events: none;
			transition:
				transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
				height 0.18s ease;
		}

		.sidebar-section-nav.is-dragging .sidebar-selection-pill {
			transition: none;
		}

		.sidebar-section-item {
			position: relative;
			z-index: 1;
			display: flex;
			align-items: center;
			justify-content: flex-end;
			gap: 8px;
			padding: 7px 6px 7px 10px;
			border-radius: 8px;
			border: 2px solid transparent;
			font-family: var(--font-heading);
			font-size: 0.92rem;
			color: var(--ui-ink, var(--color-ink));
			text-decoration: none;
			touch-action: none;
			user-select: none;
			-webkit-user-select: none;
			-webkit-touch-callout: none;
			transition: background-color 0.14s ease;
		}

		.sidebar-sections-dock.is-compact .sidebar-section-item {
			gap: 7px;
			padding: 6px 5px 6px 8px;
			border-radius: 7px;
			font-size: 0.84rem;
		}

		.sidebar-section-item:hover,
		.sidebar-section-nav.is-dragging .sidebar-section-item:hover {
			background: transparent;
		}

		@media (hover: hover) {
			.sidebar-section-nav:not(.is-dragging) .sidebar-section-item:hover:not(.is-active) {
				background: var(--ui-surface-muted, var(--color-perf));
			}
		}

		.sidebar-section-nav:not(.has-pill) .sidebar-section-item.is-active {
			background: var(--ui-accent, var(--color-blush));
			border-color: var(--ui-border, var(--color-ink));
		}

		.sidebar-section-label {
			flex: 1;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			opacity: 0;
			transition: opacity 0.16s ease;
		}

		.sidebar-section-badge {
			font-family: var(--ui-font-mono, monospace);
			font-size: 0.7rem;
			padding: 0 5px;
			border-radius: 9999px;
			border: 1.5px solid var(--ui-border, var(--color-ink));
			background: var(--ui-surface, #ffffff);
			color: var(--ui-ink, var(--color-ink));
			opacity: 0;
			transition: opacity 0.16s ease;
		}

		.sidebar-section-wrap:focus-within .sidebar-section-label,
		.sidebar-section-wrap:focus-within .sidebar-section-badge,
		.sidebar-section-wrap.is-open .sidebar-section-label,
		.sidebar-section-wrap.is-open .sidebar-section-badge,
		.sidebar-section-wrap.is-dragging-selection .sidebar-section-label,
		.sidebar-section-wrap.is-dragging-selection .sidebar-section-badge {
			opacity: 1;
		}

		@media (hover: hover) {
			.sidebar-section-wrap:hover .sidebar-section-label,
			.sidebar-section-wrap:hover .sidebar-section-badge {
				opacity: 1;
			}
		}

		.sidebar-section-ico {
			position: relative;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 28px;
			height: 24px;
			flex: none;
		}

		.sidebar-sections-dock.is-compact .sidebar-section-ico {
			width: 24px;
			height: 20px;
		}

		.sidebar-section-dot {
			position: absolute;
			top: 0;
			right: 1px;
			width: 7px;
			height: 7px;
			border-radius: 9999px;
			background: var(--ui-accent, var(--color-blush));
			border: 1.5px solid var(--ui-border, var(--color-ink));
			transition: opacity 0.12s ease;
		}

		.sidebar-section-wrap:focus-within .sidebar-section-dot,
		.sidebar-section-wrap.is-open .sidebar-section-dot,
		.sidebar-section-wrap.is-dragging-selection .sidebar-section-dot {
			opacity: 0;
		}

		@media (hover: hover) {
			.sidebar-section-wrap:hover .sidebar-section-dot {
				opacity: 0;
			}
		}

		/* Bottom-left circular account/settings PFP button with subtle lift shadow & hover slide-out username */
		.pfp-corner {
			position: fixed;
			left: 18px;
			bottom: 18px;
			z-index: 45;
			display: inline-flex;
			align-items: center;
			text-decoration: none;
			color: var(--ui-ink, var(--color-ink));
			border-radius: 9999px;
		}

		.pfp-corner:hover {
			background: none;
		}

		.pfp-avatar-ring {
			position: relative;
			z-index: 2;
			display: inline-flex;
			border-radius: 9999px;
			filter: drop-shadow(0 5px 10px color-mix(in srgb, var(--color-ink) 18%, transparent));
			transition:
				transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
				filter 0.18s ease;
		}

		.pfp-corner:hover .pfp-avatar-ring,
		.pfp-corner:focus-visible .pfp-avatar-ring {
			transform: translateY(-2px);
			filter: drop-shadow(0 8px 14px color-mix(in srgb, var(--color-ink) 24%, transparent));
		}

		.pfp-slide-pill {
			position: relative;
			z-index: 1;
			display: inline-flex;
			align-items: center;
			height: 36px;
			margin-left: -26px;
			padding: 0 14px 0 34px;
			background: var(--ui-surface, #ffffff);
			border: 2px solid var(--ui-border, var(--color-ink));
			border-radius: 0 9999px 9999px 0;
			box-shadow: 0 4px 10px color-mix(in srgb, var(--color-ink) 14%, transparent);
			max-width: 0;
			opacity: 0;
			overflow: hidden;
			white-space: nowrap;
			pointer-events: none;
			transform: translateX(-12px);
			transition:
				max-width 0.24s cubic-bezier(0.22, 1, 0.36, 1),
				opacity 0.18s ease,
				transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
		}

		.pfp-corner:hover .pfp-slide-pill,
		.pfp-corner:focus-visible .pfp-slide-pill {
			max-width: 220px;
			opacity: 1;
			transform: translateX(0);
		}

		.pfp-username {
			font-family: var(--font-heading);
			font-size: 0.9rem;
			color: var(--ui-ink, var(--color-ink));
		}
</style>
