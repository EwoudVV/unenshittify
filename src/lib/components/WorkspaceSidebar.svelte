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

	// ------------------------------------------------------------------
	// Mobile Stacked Swipeable Tabswitcher Taskbar (<= 767px)
	// ------------------------------------------------------------------
	function getMobileLabel(item: SidebarSectionTabItem): string {
		switch (item.label) {
			case 'Review Queue':
				return 'Review';
			case 'Shop Items':
				return 'Items';
			case 'Audit Log':
				return 'Audit';
			case 'Server Logs':
				return 'Logs';
			default:
				return item.label;
		}
	}

	function rubberBand(delta: number, maxStretch = 32, factor = 0.012): number {
		const abs = Math.abs(delta);
		return Math.sign(delta) * (1 - 1 / (abs * factor + 1)) * maxStretch;
	}

	const mobileSectionCount = $derived(sidebarSections.length);
	const hasMultiStack = $derived(mobileSectionCount > 1);

	let activeStackIdx = $state(0);
	let lastSyncedActiveId = $state<string | null>(null);
	let mobileNavEls = $state<Record<string, HTMLElement | undefined>>({});
	let mobileItemEls = $state<Record<string, (HTMLAnchorElement | undefined)[]>>({});
	let mobileRestingPills = $state<Record<string, { x: number; w: number; h: number }>>({});

	// Gesture state for sticky axis-locked horizontal tab drag vs vertical stack swipe
	type MobileGesture = 'none' | 'pending' | 'tab' | 'stack';
	let mobileGesture = $state<MobileGesture>('none');
	let mobileDragPillX = $state(0);
	let mobileDragPillW = $state(0);
	let mobileDragPillH = $state(0);
	let mobileDragPillStretchX = $state(1);
	let mobileDragPillStretchY = $state(1);
	let mobileDragTabIdx = $state(-1);
	let mobileDragSectionId = $state<string | null>(null);
	let mobileStackDragY = $state(0);
	let mobileStackStretchX = $state(1);
	let mobileStackStretchY = $state(1);
	let mobileStackProgress = $state(0); // 0..1 progress toward revealed card
	let mobileStackDirection = $state<-1 | 0 | 1>(0); // 1 = swiping up (next), -1 = swiping down (prev)
	let mobileStackSettling = $state(false);
	let mobileStackLanding = $state(false);
	let mobilePendingNavId = $state<string | null>(null);
	let mobileSuppressClick = false;
	let settleTimer: ReturnType<typeof setTimeout> | undefined;
	let landTimer: ReturnType<typeof setTimeout> | undefined;
	let tossTimer: ReturnType<typeof setTimeout> | undefined;
	let stackBusy = false;

	// Sync active stack to the section that owns the current route when navigation happens
	$effect(() => {
		const currentRouteId = activeId;
		if (currentRouteId === lastSyncedActiveId && activeStackIdx < sidebarSections.length) return;
		lastSyncedActiveId = currentRouteId;
		const ownerIdx = sidebarSections.findIndex((s) => s.items.some((i) => i.id === currentRouteId));
		if (ownerIdx >= 0) {
			activeStackIdx = ownerIdx;
		} else if (activeStackIdx >= sidebarSections.length) {
			activeStackIdx = 0;
		}
	});

	function syncMobileRestingPills() {
		const currentId = mobilePendingNavId ?? activeId;
		const next: Record<string, { x: number; w: number; h: number }> = {};
		for (const section of sidebarSections) {
			const idx = section.items.findIndex((item) => item.id === currentId);
			const el = idx >= 0 ? mobileItemEls[section.id]?.[idx] : undefined;
			if (el && el.offsetWidth > 0 && el.offsetHeight > 0) {
				next[section.id] = { x: el.offsetLeft, w: el.offsetWidth, h: el.offsetHeight };
			}
		}
		mobileRestingPills = next;
	}

	$effect(() => {
		if (mobilePendingNavId && activeId === mobilePendingNavId) {
			mobilePendingNavId = null;
		}
		void activeId;
		void mobilePendingNavId;
		void activeStackIdx;
		void sidebarSections;
		if (mobileGesture !== 'tab') {
			requestAnimationFrame(syncMobileRestingPills);
		}
	});

	$effect(() => {
		if (typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => {
			if (mobileGesture !== 'tab') syncMobileRestingPills();
		});
		for (const el of Object.values(mobileNavEls)) {
			if (el) ro.observe(el);
		}
		return () => ro.disconnect();
	});

	function registerMobileItemEl(
		sectionId: string,
		idx: number,
		el: HTMLAnchorElement | undefined
	) {
		const list = (mobileItemEls[sectionId] ??= []);
		list[idx] = el;
	}

	function triggerHaptic(ms = 7) {
		try {
			if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
				navigator.vibrate(ms);
			}
		} catch {
			// ignore when blocked
		}
	}

	function animateSwapTo(nextIdx: number) {
		if (!hasMultiStack || stackBusy) return;
		const normalized = ((nextIdx % mobileSectionCount) + mobileSectionCount) % mobileSectionCount;
		if (normalized === activeStackIdx) return;

		stackBusy = true;
		clearTimeout(settleTimer);
		clearTimeout(tossTimer);
		triggerHaptic(8);

		// Play a crisp upward swipe toss before revealing the next card in the deck
		mobileStackSettling = true;
		mobileStackDirection = 1;
		mobileStackDragY = -34;
		mobileStackProgress = 0.72;
		mobileStackStretchX = 0.975;
		mobileStackStretchY = 1.032;

		tossTimer = setTimeout(() => {
			activeStackIdx = normalized;
			mobileStackDragY = 0;
			mobileStackDirection = 0;
			mobileStackProgress = 0;
			mobileStackStretchX = 1;
			mobileStackStretchY = 1;
			triggerStackLanding();
			requestAnimationFrame(syncMobileRestingPills);
			settleTimer = setTimeout(() => {
				mobileStackSettling = false;
				stackBusy = false;
			}, 340);
		}, 105);
	}

	function switchStack(nextIdx: number) {
		animateSwapTo(nextIdx);
	}

	function cycleStack(step: 1 | -1 = 1) {
		animateSwapTo(activeStackIdx + step);
	}

	function triggerStackLanding() {
		clearTimeout(landTimer);
		mobileStackLanding = false;
		requestAnimationFrame(() => {
			mobileStackLanding = true;
			landTimer = setTimeout(() => {
				mobileStackLanding = false;
			}, 400);
		});
	}

	function projectMobileHorizontalPill(
		navEl: HTMLElement,
		elements: readonly (HTMLElement | undefined)[],
		clientX: number,
		grabOffsetX: number
	): { x: number; w: number; h: number; nearestIdx: number; overEdge: number } | null {
		interface ColMetric {
			idx: number;
			left: number;
			w: number;
			h: number;
			cx: number;
		}
		const metrics: ColMetric[] = [];
		for (let i = 0; i < elements.length; i++) {
			const el = elements[i];
			if (!el || !el.offsetWidth || !el.offsetHeight) continue;
			metrics.push({
				idx: i,
				left: el.offsetLeft,
				w: el.offsetWidth,
				h: el.offsetHeight,
				cx: el.offsetLeft + el.offsetWidth / 2
			});
		}
		if (metrics.length === 0) return null;

		const rect = navEl.getBoundingClientRect();
		const localX = clientX - (rect.left + navEl.clientLeft);
		const first = metrics[0];
		const last = metrics[metrics.length - 1];
		const rawCy = localX - grabOffsetX;
		let overEdge = 0;
		let targetCx = rawCy;
		if (rawCy < first.cx) {
			overEdge = rawCy - first.cx;
			targetCx = first.cx + rubberBand(overEdge, 14, 0.035);
		} else if (rawCy > last.cx) {
			overEdge = rawCy - last.cx;
			targetCx = last.cx + rubberBand(overEdge, 14, 0.035);
		}

		let leftCol = first;
		let rightCol = last;
		const clampedCx = Math.max(first.cx, Math.min(last.cx, targetCx));
		for (let i = 0; i < metrics.length - 1; i++) {
			if (clampedCx >= metrics[i].cx && clampedCx <= metrics[i + 1].cx) {
				leftCol = metrics[i];
				rightCol = metrics[i + 1];
				break;
			}
		}
		if (metrics.length === 1) rightCol = first;

		const span = rightCol.cx - leftCol.cx;
		const t = span > 0 ? Math.max(0, Math.min(1, (clampedCx - leftCol.cx) / span)) : 0;
		const w = leftCol.w + (rightCol.w - leftCol.w) * t;
		const h = leftCol.h;
		const nearest = t < 0.5 ? leftCol : rightCol;
		return { x: targetCx - w / 2, w, h, nearestIdx: nearest.idx, overEdge };
	}

	function onMobileDeckPointerDown(
		section: SidebarSectionGroup,
		sectionIdx: number,
		tabIdx: number | null,
		e: PointerEvent
	) {
		// Only handle gestures on the currently active front card
		if (sectionIdx !== activeStackIdx) return;
		if (e.pointerType === 'mouse' && e.button !== 0) return;

		const navEl = mobileNavEls[section.id];
		const els = mobileItemEls[section.id] ?? [];
		const itemEl = tabIdx !== null ? els[tabIdx] : undefined;

		mobileSuppressClick = false;
		clearTimeout(settleTimer);
		mobileStackSettling = false;

		const startX = e.clientX;
		const startY = e.clientY;
		let prevX = startX;
		let prevY = startY;
		let prevT = performance.now();
		let velX = 0;
		let velY = 0;

		const navRect = navEl?.getBoundingClientRect();
		const downLocalX = navEl && navRect ? startX - (navRect.left + navEl.clientLeft) : 0;
		const startCenter = itemEl ? itemEl.offsetLeft + itemEl.offsetWidth / 2 : downLocalX;
		const maxGrab = itemEl ? itemEl.offsetWidth * 0.35 : 0;
		const grabOffsetX = Math.max(-maxGrab, Math.min(maxGrab, downLocalX - startCenter));

		let localGesture: MobileGesture = 'pending';
		let targetIdx = tabIdx ?? -1;
		let latestRawDy = 0;
		let detentPopped = false;

		const updatePill = (clientX: number, speedX: number) => {
			if (!navEl) return;
			const proj = projectMobileHorizontalPill(navEl, els, clientX, grabOffsetX);
			if (!proj) return;
			mobileDragPillX = proj.x;
			mobileDragPillW = proj.w;
			mobileDragPillH = proj.h;
			targetIdx = proj.nearestIdx;
			const edgeAmt = Math.min(1, Math.abs(proj.overEdge) / 55);
			const speedAmt = Math.min(1, Math.abs(speedX) / 1.4);
			const stretch = Math.max(edgeAmt * 0.06, speedAmt * 0.05);
			mobileDragPillStretchX = 1 + stretch;
			mobileDragPillStretchY = 1 - stretch * 0.4;
		};

		trackPointerDrag(
			(mv) => {
				const now = performance.now();
				const dt = Math.max(1, now - prevT);
				velX = (mv.clientX - prevX) / dt;
				velY = (mv.clientY - prevY) / dt;
				prevX = mv.clientX;
				prevY = mv.clientY;
				prevT = now;

				const dx = mv.clientX - startX;
				const dy = mv.clientY - startY;
				const absX = Math.abs(dx);
				const absY = Math.abs(dy);
				latestRawDy = dy;

				if (localGesture === 'pending') {
					// STICKY AXIS LOCK:
					// 1) Horizontal tab drag locks eagerly so dragging across tabs feels effortless.
					if (tabIdx !== null && absX >= 7 && absX >= absY * 1.05) {
						localGesture = 'tab';
						mobileGesture = 'tab';
						mobileDragSectionId = section.id;
						mobileDragTabIdx = tabIdx;
						mobileSuppressClick = true;
					} else if (hasMultiStack && absY >= 16 && absY >= absX * 1.65) {
						// 2) Vertical stack swipe requires stronger deliberate vertical intent so diagonal
						//    tab drags never accidentally flip to another role's taskbar!
						localGesture = 'stack';
						mobileGesture = 'stack';
						mobileSuppressClick = true;
					}
				}

				if (localGesture === 'tab') {
					updatePill(mv.clientX, velX);
				} else if (localGesture === 'stack') {
					const wantsNext = dy < 0; // swipe UP -> loop to next role stack
					const absDy = Math.abs(dy);

					if (!wantsNext) {
						// Swipe-up only: dragging down gives sticky magnetic rubber-band resistance
						detentPopped = false;
						const damped = rubberBand(dy, 16, 0.02);
						const sq = Math.min(1, absDy / 95);
						mobileStackDragY = damped;
						mobileStackDirection = 0;
						mobileStackProgress = 0;
						mobileStackStretchX = 1 + sq * 0.028;
						mobileStackStretchY = 1 - sq * 0.04;
					} else {
						// Light magnetic latch (0..24px at ~0.62x) so it feels responsive,
						// then pops cleanly into near 1:1 follow past 24px
						const detent = 24;
						if (absDy >= detent && !detentPopped) {
							detentPopped = true;
							triggerHaptic(8);
						} else if (absDy < detent - 6 && detentPopped) {
							detentPopped = false;
						}
						const stickyDy =
							absDy < detent
								? -absDy * 0.62
								: -(detent * 0.62 + (absDy - detent) * 0.95);
						mobileStackDragY = Math.max(-96, Math.min(0, stickyDy));
						mobileStackDirection = 1;
						const rawP =
							absDy < detent
								? (absDy / detent) * 0.38
								: 0.38 + Math.min(0.62, ((absDy - detent) / 34) * 0.62);
						mobileStackProgress = rawP;
						const pull = Math.min(1, absDy / 72);
						mobileStackStretchX = 1 - pull * 0.022;
						mobileStackStretchY = 1 + pull * 0.028;
					}
				}
			},
			(endEvt) => {
				const cancelled = endEvt.type === 'pointercancel';
				if (localGesture === 'tab') {
					const target =
						!cancelled && targetIdx >= 0 ? section.items[targetIdx] : undefined;
					if (target && target.id !== activeId) {
						mobilePendingNavId = target.id;
					}
					mobileGesture = 'none';
					mobileDragSectionId = null;
					mobileDragTabIdx = -1;
					mobileDragPillStretchX = 1;
					mobileDragPillStretchY = 1;
					requestAnimationFrame(syncMobileRestingPills);
					if (target && target.id !== activeId) {
						setTimeout(() => {
							void goto(target.href).finally(() => {
								mobilePendingNavId = null;
							});
						}, 140);
					}
				} else if (localGesture === 'stack') {
					const commitThreshold = 28;
					const isFlickUp = velY <= -0.32 && latestRawDy <= -14;
					const wantsNext =
						!cancelled && !stackBusy && (latestRawDy <= -commitThreshold || isFlickUp);

					mobileStackSettling = true;
					if (wantsNext && hasMultiStack) {
						stackBusy = true;
						activeStackIdx = (activeStackIdx + 1) % mobileSectionCount;
						triggerHaptic(10);
						triggerStackLanding();
					}

					mobileStackDragY = 0;
					mobileStackDirection = 0;
					mobileStackProgress = 0;
					mobileStackStretchX = 1;
					mobileStackStretchY = 1;
					mobileGesture = 'none';
					settleTimer = setTimeout(() => {
						mobileStackSettling = false;
						stackBusy = false;
					}, 380);
					requestAnimationFrame(syncMobileRestingPills);
				} else {
					mobileGesture = 'none';
				}

				if (mobileSuppressClick) {
					setTimeout(() => {
						mobileSuppressClick = false;
					}, 40);
				}
			}
		);
	}

	function onMobileHandleKeyDown(e: KeyboardEvent) {
		if (!hasMultiStack) return;
		if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
			e.preventDefault();
			cycleStack(1);
		}
	}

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

{#if showDock}
	<!-- Mobile floating stacked swipeable tabswitcher taskbar (<= 767px) -->
	<div class="mobile-taskbar-dock ui-theme" role="region" aria-label="mobile workspace taskbar">
		<div class="mobile-deck-wrap" class:has-stack={hasMultiStack}>
			{#each sidebarSections as section, sIdx (section.id)}
				{@const dist = (sIdx - activeStackIdx + mobileSectionCount) % mobileSectionCount}
				{@const isActiveCard = dist === 0}
				{@const isNextBehind = hasMultiStack && dist === 1}
				{@const isSecondBehind = hasMultiStack && dist === 2 && mobileSectionCount >= 3}
				{@const isDraggingTab =
					isActiveCard && mobileGesture === 'tab' && mobileDragSectionId === section.id}
				{@const isDraggingStack = isActiveCard && mobileGesture === 'stack'}
				{@const restPill = mobileRestingPills[section.id]}
				{@const pillX = isDraggingTab ? mobileDragPillX : restPill?.x}
				{@const pillW = isDraggingTab ? mobileDragPillW : restPill?.w}
				{@const pillH = isDraggingTab ? mobileDragPillH : restPill?.h}
				{@const hasPill = typeof pillX === 'number' && typeof pillW === 'number' && pillW > 0}
				{@const revealNext = mobileStackDirection === 1 && isNextBehind ? mobileStackProgress : 0}
				{@const cardTY = isActiveCard
					? mobileStackDragY
					: isNextBehind
						? -8 * (1 - revealNext)
						: -15 + 7 * (mobileStackDirection === 1 ? mobileStackProgress : 0)}
				{@const cardScaleX = isActiveCard
					? mobileStackStretchX
					: isNextBehind
						? 0.955 + 0.045 * revealNext
						: 0.91 + 0.045 * (mobileStackDirection === 1 ? mobileStackProgress : 0)}
				{@const cardScaleY = isActiveCard
					? mobileStackStretchY
					: isNextBehind
						? 0.955 + 0.045 * revealNext
						: 0.91 + 0.045 * (mobileStackDirection === 1 ? mobileStackProgress : 0)}
				{@const cardOpacity = isActiveCard
					? 1
					: isNextBehind
						? 0.9 + 0.1 * revealNext
						: isSecondBehind
							? 0.72 + 0.18 * (mobileStackDirection === 1 ? mobileStackProgress : 0)
							: 0}
				{@const zIndex = isActiveCard
					? 12
					: isNextBehind
						? 11
						: isSecondBehind
							? 10
							: 1}

				{#if isActiveCard || isNextBehind || isSecondBehind}
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class="mobile-stack-card"
						class:is-front={isActiveCard}
						class:is-behind={!isActiveCard}
						class:is-settling={mobileStackSettling || (!isDraggingStack && !isDraggingTab)}
						class:is-landing={isActiveCard && mobileStackLanding}
						class:is-dragging-stack={isDraggingStack}
						style:z-index={zIndex}
						style:opacity={cardOpacity}
						style:transform="translate3d(0, {cardTY}px, 0) scale({cardScaleX}, {cardScaleY})"
						onpointerdown={(e) => {
							if (!isActiveCard) return;
							// Allow swiping up from empty card areas / handle strip
							if (!(e.target instanceof Element && e.target.closest('.mobile-tab-item'))) {
								onMobileDeckPointerDown(section, sIdx, null, e);
							}
						}}
						onclick={() => {
							if (!isActiveCard) {
								switchStack(sIdx);
							}
						}}
					>
						{#if hasMultiStack}
							<div class="mobile-stack-notch" class:is-behind-notch={!isActiveCard}>
								<svg
									class="mobile-notch-bg"
									viewBox="0 0 164 28"
									width="164"
									height="28"
									aria-hidden="true"
								>
									<path
										class="mobile-notch-fill"
										d="M 0 24 C 16 24, 18 2, 34 2 L 130 2 C 146 2, 148 24, 164 24 L 164 29 L 0 29 Z"
									/>
									<path
										class="mobile-notch-stroke"
										d="M 0 24 C 16 24, 18 2, 34 2 L 130 2 C 146 2, 148 24, 164 24"
									/>
								</svg>
								<button
									type="button"
									class="mobile-notch-btn"
									aria-label={isActiveCard
										? `Current taskbar: ${section.roleLabel ?? 'main'}. Swipe up or tap to switch role taskbar (${activeStackIdx + 1} of ${mobileSectionCount})`
										: `Switch to ${section.roleLabel ?? 'main'} taskbar`}
									onclick={(e) => {
										e.stopPropagation();
										if (mobileSuppressClick) return;
										if (isActiveCard) cycleStack(1);
										else switchStack(sIdx);
									}}
									onkeydown={onMobileHandleKeyDown}
								>
									<span class="mobile-notch-label">{section.roleLabel ?? 'main'}</span>
									<span class="mobile-stack-dots" aria-hidden="true">
										{#each sidebarSections as dotSec, dIdx (dotSec.id)}
											<span
												class="mobile-stack-dot"
												class:is-current={dIdx === activeStackIdx}
											></span>
										{/each}
									</span>
								</button>
							</div>
						{/if}

						<nav
							bind:this={mobileNavEls[section.id]}
							class="mobile-tab-nav"
							class:is-dragging={isDraggingTab}
							aria-label={section.roleLabel ?? 'main navigation'}
							aria-hidden={!isActiveCard ? 'true' : undefined}
						>
							{#if hasPill && isActiveCard}
								<span
									class="mobile-tab-pill"
									class:is-dragging={isDraggingTab}
									style:width="{pillW}px"
									style:height="{pillH}px"
									style:transform="translate3d({pillX}px, 0, 0) scale({mobileDragPillStretchX}, {mobileDragPillStretchY})"
									aria-hidden="true"
								>
									<Wobble radius={10} jitter={isDraggingTab ? 1.55 : 1.15} seed={section.seed + 3} />
								</span>
							{/if}

							{#each section.items as item, idx (item.id)}
								{@const active = isDraggingTab
									? mobileDragTabIdx === idx
									: (mobilePendingNavId ?? activeId) === item.id}
								<a
									{@attach (el) => {
										registerMobileItemEl(section.id, idx, el);
										return () => registerMobileItemEl(section.id, idx, undefined);
									}}
									href={item.href}
									tabindex={isActiveCard ? 0 : -1}
									draggable="false"
									class="mobile-tab-item"
									class:is-active={active}
									class:has-pill={hasPill && isActiveCard}
									aria-current={activeId === item.id ? 'page' : undefined}
									onpointerdown={(e) => {
										if (!isActiveCard) return;
										onMobileDeckPointerDown(section, sIdx, idx, e);
									}}
									onclick={(e) => {
										if (!isActiveCard || mobileSuppressClick) {
											e.preventDefault();
										}
									}}
								>
									<span class="mobile-tab-ico">
										<LazyIcon name={item.icon} size={18} />
										{#if item.badge}
											<span class="mobile-tab-badge" aria-label="{item.badge} items">
												{item.badge}
											</span>
										{/if}
									</span>
									<span class="mobile-tab-label">{getMobileLabel(item)}</span>
								</a>
							{/each}
						</nav>
					</div>
				{/if}
			{/each}
		</div>

		<!-- Companion account/settings avatar button -->
		<a
			href="/settings"
			class="mobile-account-btn"
			class:is-active={activeId === 'account'}
			aria-label="{data.userName ?? 'account'} — account and settings"
		>
			<Avatar
				src={data.userAvatar ?? ''}
				name={data.userFullName ?? data.userName ?? 'maker'}
				size="md"
				shape="circle"
				status="online"
				wobble="always"
			/>
		</a>
	</div>
{/if}

<style>
	.compact-tabs-bar {
		display: none;
	}

	.mobile-taskbar-dock {
		display: none;
	}

	@media (max-width: 767px) {
		.sidebar-sections-dock,
		.pfp-corner {
			display: none !important;
		}

		.mobile-taskbar-dock {
			position: fixed;
			left: 10px;
			right: 10px;
			bottom: calc(10px + env(safe-area-inset-bottom, 0px));
			z-index: 50;
			display: flex;
			align-items: flex-end;
			justify-content: center;
			gap: 8px;
			max-width: 480px;
			margin: 0 auto;
			pointer-events: none;
		}

		.mobile-deck-wrap {
			position: relative;
			flex: 1 1 auto;
			min-width: 0;
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			pointer-events: none;
		}

		.mobile-deck-wrap.has-stack {
			padding-top: 28px;
		}

		.mobile-stack-card {
			grid-area: 1 / 1;
			position: relative;
			display: flex;
			flex-direction: column;
			background: var(--ui-surface, #ffffff);
			border: 3px solid var(--ui-border, #230b47);
			border-radius: 18px;
			box-shadow: 0 5px 0 color-mix(in srgb, var(--color-ink) 18%, transparent);
			padding: 4px;
			transform-origin: center bottom;
			will-change: transform, opacity;
			pointer-events: auto;
			touch-action: none;
			user-select: none;
			-webkit-user-select: none;
			-webkit-touch-callout: none;
			-webkit-tap-highlight-color: transparent;
		}

		.mobile-stack-card.is-behind {
			background: var(--ui-surface-muted, #f1e6dc);
			cursor: pointer;
			box-shadow: 0 3px 0 color-mix(in srgb, var(--color-ink) 12%, transparent);
		}

		.mobile-stack-card.is-settling {
			transition:
				transform 0.34s ease-out,
				opacity 0.2s ease,
				background-color 0.2s ease;
			transition-timing-function:
				cubic-bezier(0.2, 1.18, 0.35, 1),
				ease,
				ease;
		}

		.mobile-stack-card.is-dragging-stack {
			transition: none;
			box-shadow: 0 12px 24px color-mix(in srgb, var(--color-ink) 22%, transparent);
		}

		.mobile-stack-card.is-landing {
			animation: mobile-stack-land 0.24s cubic-bezier(0.16, 1, 0.3, 1);
		}

		@keyframes mobile-stack-land {
			0% {
				scale: 0.982 1.028;
			}
			55% {
				scale: 1.012 0.988;
			}
			100% {
				scale: 1 1;
			}
		}

		.mobile-stack-notch {
			position: absolute;
			top: -25.5px;
			left: 16px;
			width: 164px;
			height: 28px;
			z-index: 2;
			display: flex;
			align-items: center;
			justify-content: center;
			pointer-events: auto;
			transition: opacity 0.16s ease;
		}

		.mobile-stack-notch.is-behind-notch {
			opacity: 0;
			pointer-events: none;
		}

		.mobile-notch-bg {
			position: absolute;
			inset: 0;
			width: 164px;
			height: 28px;
			overflow: visible;
			pointer-events: none;
		}

		.mobile-notch-fill {
			fill: var(--ui-surface, #ffffff);
		}

		.mobile-notch-stroke {
			fill: none;
			stroke: var(--ui-border, #230b47);
			stroke-width: 3px;
			stroke-linecap: round;
			stroke-linejoin: round;
		}

		.mobile-notch-btn {
			position: relative;
			z-index: 1;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			gap: 5px;
			width: 108px;
			height: 24px;
			padding: 2px 6px 0;
			border: 0;
			border-radius: 999px;
			background: transparent;
			color: var(--ui-ink, #2b0f54);
			cursor: pointer;
			touch-action: none;
			-webkit-tap-highlight-color: transparent;
			transition: transform 0.16s ease-out;
		}

		.mobile-notch-btn:active {
			transform: scale(0.94, 0.88);
		}

		.mobile-notch-label {
			font-family: var(--ui-font-body, var(--font-body));
			font-size: 0.62rem;
			font-weight: normal;
			text-transform: uppercase;
			letter-spacing: 0.05em;
			line-height: 1;
			white-space: nowrap;
		}

		.mobile-stack-dots {
			display: inline-flex;
			align-items: center;
			gap: 2.5px;
			flex: none;
		}

		.mobile-stack-dot {
			width: 4px;
			height: 4px;
			border-radius: 999px;
			background: color-mix(in srgb, var(--ui-ink, #2b0f54) 24%, transparent);
			transition:
				width 0.18s ease-out,
				background-color 0.18s ease;
		}

		.mobile-stack-dot.is-current {
			width: 9px;
			background: var(--ui-accent, #ffbfea);
			box-shadow: inset 0 0 0 1px var(--ui-border, #230b47);
		}

		.mobile-tab-nav {
			position: relative;
			isolation: isolate;
			display: flex;
			align-items: stretch;
			gap: 2px;
			width: 100%;
			touch-action: none;
		}

		.mobile-tab-pill {
			position: absolute;
			top: 0;
			left: 0;
			z-index: 0;
			isolation: isolate;
			--fill: var(--ui-accent, #ffbfea);
			--wobble-stroke: var(--ui-border, #230b47);
			--line: 2px;
			border-radius: 11px;
			pointer-events: none;
			transform-origin: center center;
			will-change: transform, width;
			transition:
				transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
				width 0.18s cubic-bezier(0.22, 1, 0.36, 1);
		}

		.mobile-tab-pill.is-dragging {
			transition: none;
		}

		.mobile-tab-item {
			position: relative;
			z-index: 1;
			flex: 1 1 0;
			min-width: 0;
			min-height: 48px;
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 2px;
			padding: 5px 2px;
			border-radius: 11px;
			text-decoration: none;
			color: var(--ui-muted, #6b4718);
			font-family: var(--ui-font-body, var(--font-body));
			font-size: 0.7rem;
			line-height: 1.05;
			touch-action: none;
			user-select: none;
			-webkit-user-select: none;
			-webkit-touch-callout: none;
			-webkit-tap-highlight-color: transparent;
			transition:
				color 0.14s ease,
				transform 0.18s ease-out;
		}

		.mobile-tab-item:hover {
			background: transparent;
		}

		.mobile-tab-item:active {
			transform: scale(0.92, 0.89);
		}

		.mobile-tab-item.is-active {
			color: var(--ui-accent-ink, #2b0f54);
		}

		.mobile-tab-item.is-active:not(.has-pill) {
			background: var(--ui-accent, #ffbfea);
			box-shadow: inset 0 0 0 2px var(--ui-border, #230b47);
		}

		.mobile-tab-ico {
			position: relative;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			line-height: 0;
		}

		.mobile-tab-badge {
			position: absolute;
			top: -5px;
			right: -9px;
			min-width: 15px;
			height: 15px;
			padding: 0 3px;
			border-radius: 999px;
			background: var(--ui-surface, #ffffff);
			border: 1.5px solid var(--ui-border, #230b47);
			color: var(--ui-ink, #2b0f54);
			font-family: var(--ui-font-body, var(--font-body));
			font-size: 0.6rem;
			font-weight: normal;
			line-height: 12px;
			text-align: center;
		}

		.mobile-tab-label {
			max-width: 100%;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			letter-spacing: -0.01em;
		}

		.mobile-account-btn {
			position: relative;
			flex: 0 0 auto;
			pointer-events: auto;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 48px;
			height: 48px;
			margin-bottom: 6px;
			border-radius: 999px;
			background: transparent;
			border: 0;
			filter: drop-shadow(0 4px 0 color-mix(in srgb, var(--color-ink) 18%, transparent));
			text-decoration: none;
			transition:
				transform 0.2s ease-out,
				filter 0.16s ease;
			transition-timing-function: linear(0, 0.45 18%, 1.09 42%, 0.97 66%, 1.01 84%, 1), ease;
			-webkit-tap-highlight-color: transparent;
		}

		.mobile-account-btn:hover {
			background: transparent;
		}

		.mobile-account-btn:active {
			transform: scale(0.91, 0.88);
			filter: drop-shadow(0 1px 0 color-mix(in srgb, var(--color-ink) 16%, transparent));
		}

		.mobile-account-btn.is-active {
			filter: drop-shadow(0 0 0 var(--ui-accent, #ffbfea))
				drop-shadow(0 4px 0 color-mix(in srgb, var(--color-ink) 18%, transparent));
		}

		:global(:root[data-ui-motion='reduced']) .mobile-stack-card,
		:global(:root[data-ui-motion='reduced']) .mobile-tab-pill,
		:global(:root[data-ui-motion='reduced']) .mobile-tab-item,
		:global(:root[data-ui-motion='reduced']) .mobile-account-btn {
			transition: none !important;
			animation: none !important;
		}

		@media (prefers-reduced-motion: reduce) {
			.mobile-stack-card,
			.mobile-tab-pill,
			.mobile-tab-item,
			.mobile-account-btn {
				transition: none !important;
				animation: none !important;
			}
		}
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
			font-family: var(--ui-font-heading, var(--font-heading));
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
			font-family: var(--ui-font-heading, var(--font-heading));
			font-size: 0.9rem;
			color: var(--ui-ink, var(--color-ink));
		}
</style>
