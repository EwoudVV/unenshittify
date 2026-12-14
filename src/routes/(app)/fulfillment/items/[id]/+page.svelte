<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { ShopRegion } from '@prisma/client';
	import { tick } from 'svelte';
	import { Spring } from 'svelte/motion';
	import EmojiInlineInput from '#lib/components/EmojiInlineInput.svelte';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { MAX_SCREENSHOT_BYTES } from '#lib/ships.ts';
	import {
		ITEM_KINDS,
		KIND_LABELS,
		MAX_OPTIONS,
		OPTION_NAME_MAX,
		REGION_LABELS,
		SHOP_REGIONS,
		formatRolls,
		isPrice,
		optionField,
		type OptionKind
	} from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import DropdownMenu, { type DropdownMenuItem } from '#ui/DropdownMenu.svelte';
	import Icon from '#ui/Icon.svelte';
	import Switch from '#ui/Switch.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type OptionRow = {
		key: string;
		id: string;
		name: string;
		extra: string;
	};

	function extractOptions(
		source: Record<string, string | undefined>,
		kind: OptionKind
	): OptionRow[] {
		const rows: OptionRow[] = [];
		for (let i = 0; source[optionField(kind, i, 'name')] !== undefined; i++) {
			rows.push({
				key: `${kind}-${i}-${source[optionField(kind, i, 'id')] ?? ''}`,
				id: source[optionField(kind, i, 'id')] ?? '',
				name: source[optionField(kind, i, 'name')] ?? '',
				extra: source[optionField(kind, i, 'extra')] ?? ''
			});
		}
		return rows;
	}

	function extractPrices(source: Record<string, string | undefined>): Record<ShopRegion, string> {
		return Object.fromEntries(
			SHOP_REGIONS.map((region) => [region, source[`price_${region}`] ?? ''])
		) as Record<ShopRegion, string>;
	}

	const baseValues = $derived((form?.values ?? data.values) as Record<string, string | undefined>);

	let draftName = $derived(baseValues.name ?? data.item.name);
	let draftDescription = $derived(baseValues.description ?? '');
	let draftKind = $derived(baseValues.kind ?? 'physical');
	let draftActive = $derived(baseValues.isActive === 'on');
	let draftMinQty = $derived(baseValues.minItemQty ?? String(data.item.minItemQty ?? 1));
	let draftMaxQty = $derived(
		baseValues.maxItemQty ?? (data.item.maxItemQty != null ? String(data.item.maxItemQty) : '')
	);
	let draftPrices = $derived<Record<ShopRegion, string>>(extractPrices(baseValues));
	let draftVariants = $derived<OptionRow[]>(extractOptions(baseValues, 'variant'));
	let draftAddons = $derived<OptionRow[]>(extractOptions(baseValues, 'addon'));

	let editingField = $state<'name' | 'description' | 'minQty' | 'maxQty' | null>(null);
	let minQtyInputVal = $state('');
	let maxQtyInputVal = $state('');
	let editingRegion = $state<ShopRegion | null>(null);
	let regionInputVal = $state('');

	let editingOptionPart = $state<{
		kind: OptionKind;
		key: string;
		part: 'name' | 'extra';
		value: string;
	} | null>(null);
	let addingOption = $state<{ kind: OptionKind; value: string } | null>(null);

	let hoveredDayIndex = $state<number | null>(null);
	let pointerActive = $state(false);
	let chartWidth = $state(540);
	const pointerSpring = new Spring<{ x: number; y: number }>(
		{ x: 24, y: 120 },
		{ stiffness: 0.42, damping: 0.78 }
	);

	let deleteConfirmOpen = $state(false);
	let deleting = $state(false);
	let deleteError = $state('');

	let pictureInputEl: HTMLInputElement | undefined = $state();
	let autosaveFormEl: HTMLFormElement | undefined = $state();
	let coverPreview = $state('');
	let saving = $state(false);
	let saveStatus = $state<'idle' | 'saved' | 'error'>('idle');
	let saveFeedbackTimer: ReturnType<typeof setTimeout> | undefined;
	let actionProblem = $state('');
	let actionErrors = $state<Record<string, string | undefined>>({});

	type DraftSnapshot = {
		name: string;
		description: string;
		kind: string;
		active: boolean;
		minQty: string;
		maxQty: string;
		prices: Record<ShopRegion, string>;
		variants: OptionRow[];
		addons: OptionRow[];
	};

	let rollbackSnapshot: DraftSnapshot | null = null;

	function snapshotDraft(): DraftSnapshot {
		return {
			name: draftName,
			description: draftDescription,
			kind: draftKind,
			active: draftActive,
			minQty: draftMinQty,
			maxQty: draftMaxQty,
			prices: { ...draftPrices },
			variants: draftVariants.map((r) => ({ ...r })),
			addons: draftAddons.map((r) => ({ ...r }))
		};
	}

	function restoreDraft(snap: DraftSnapshot | null) {
		if (!snap) return;
		draftName = snap.name;
		draftDescription = snap.description;
		draftKind = snap.kind;
		draftActive = snap.active;
		draftMinQty = snap.minQty;
		draftMaxQty = snap.maxQty;
		draftPrices = { ...snap.prices };
		draftVariants = snap.variants.map((r) => ({ ...r }));
		draftAddons = snap.addons.map((r) => ({ ...r }));
	}

	const errors = $derived({
		...((form && 'errors' in form ? form.errors : {}) as Record<string, string | undefined>),
		...actionErrors
	});
	const problem = $derived(
		deleteError ||
			actionProblem ||
			(form && 'problem' in form ? String(form.problem ?? '') : '')
	);

	const displayImage = $derived(coverPreview || data.item.imageUrl);
	const kindShort = $derived(
		(KIND_LABELS[draftKind as keyof typeof KIND_LABELS] ?? draftKind).split(': ')[0]
	);
	const ordersText = $derived(
		data.item.orders === 0
			? 'nobody ordered it yet'
			: `${data.item.orders} ${data.item.orders === 1 ? 'order' : 'orders'} so far`
	);

	const kindMenuItems = $derived<DropdownMenuItem[]>(
		ITEM_KINDS.map((k) => {
			const [label] = KIND_LABELS[k].split(': ');
			return {
				id: k,
				label,
				icon: k === draftKind ? 'check' : undefined
			};
		})
	);

	const itemActionItems = $derived<DropdownMenuItem[]>([
		...(draftActive
			? [{ id: 'view', label: 'view in shop', icon: 'store' as const, href: `/shop/${data.item.id}` }]
			: []),
		{ id: 'delete', label: 'delete item', icon: 'trash' as const, danger: true }
	]);

	const firstPrice = $derived(
		SHOP_REGIONS.map((region) => draftPrices[region].trim()).find((p) => p !== '') ?? ''
	);
	const emptyRegions = $derived(SHOP_REGIONS.filter((region) => draftPrices[region].trim() === ''));

	// Ultra-smooth monotone cubic spline in 1:1 CSS pixels + exact curve evaluation for cursor tracking
	const maxDayOrders = $derived(Math.max(1, ...data.activity.days.map((d) => d.orders)));
	const activeDay = $derived(
		hoveredDayIndex !== null ? data.activity.days[hoveredDayIndex] ?? null : null
	);

	const svgW = $derived(Math.max(240, chartWidth));
	const CHART_H = 138;
	const PAD_LEFT = 24;
	const PAD_RIGHT = 12;
	const PAD_TOP = 24;
	const PAD_BOTTOM = 16;

	type ChartPoint = { x: number; y: number };
	type BezierSeg = { p0: ChartPoint; c1: ChartPoint; c2: ChartPoint; p1: ChartPoint };

	const chartPoints = $derived<ChartPoint[]>(
		data.activity.days.map((d, idx) => {
			const count = data.activity.days.length;
			const usableW = Math.max(40, svgW - PAD_LEFT - PAD_RIGHT);
			const x = count <= 1 ? PAD_LEFT + usableW / 2 : PAD_LEFT + (idx / (count - 1)) * usableW;
			const usableH = CHART_H - PAD_TOP - PAD_BOTTOM;
			const y = CHART_H - PAD_BOTTOM - (d.orders / maxDayOrders) * usableH;
			return { x, y };
		})
	);

	const bezierSegments = $derived.by<BezierSeg[]>(() => {
		const pts = chartPoints;
		const n = pts.length;
		if (n < 2) return [];

		const dx: number[] = [];
		const dy: number[] = [];
		const secant: number[] = [];
		for (let i = 0; i < n - 1; i++) {
			const xDiff = pts[i + 1].x - pts[i].x;
			const yDiff = pts[i + 1].y - pts[i].y;
			dx.push(xDiff);
			dy.push(yDiff);
			secant.push(xDiff === 0 ? 0 : yDiff / xDiff);
		}

		const tangents: number[] = new Array(n).fill(0);
		tangents[0] = 0;
		tangents[n - 1] = 0;

		for (let i = 1; i < n - 1; i++) {
			const mPrev = secant[i - 1];
			const mNext = secant[i];
			if (mPrev * mNext <= 0) {
				tangents[i] = 0;
			} else {
				tangents[i] = (2 * mPrev * mNext) / (mPrev + mNext);
			}
		}

		// Generous handle tension (0.48) produces broad, soft rolling waves instead of tight corners
		const TENSION = 0.48;
		const segs: BezierSeg[] = [];
		for (let i = 0; i < n - 1; i++) {
			const h = dx[i] * TENSION;
			const minY = Math.min(pts[i].y, pts[i + 1].y);
			const maxY = Math.max(pts[i].y, pts[i + 1].y);
			const c1y = Math.min(maxY, Math.max(minY, pts[i].y + h * tangents[i]));
			const c2y = Math.min(maxY, Math.max(minY, pts[i + 1].y - h * tangents[i + 1]));
			segs.push({
				p0: pts[i],
				c1: { x: pts[i].x + h, y: c1y },
				c2: { x: pts[i + 1].x - h, y: c2y },
				p1: pts[i + 1]
			});
		}
		return segs;
	});

	const linePath = $derived.by(() => {
		if (chartPoints.length === 0) return '';
		if (chartPoints.length === 1) return `M ${chartPoints[0].x.toFixed(1)} ${chartPoints[0].y.toFixed(1)}`;
		let d = `M ${chartPoints[0].x.toFixed(1)} ${chartPoints[0].y.toFixed(1)}`;
		for (const s of bezierSegments) {
			d += ` C ${s.c1.x.toFixed(1)} ${s.c1.y.toFixed(1)}, ${s.c2.x.toFixed(1)} ${s.c2.y.toFixed(1)}, ${s.p1.x.toFixed(1)} ${s.p1.y.toFixed(1)}`;
		}
		return d;
	});

	const areaPath = $derived.by(() => {
		if (chartPoints.length === 0 || !linePath) return '';
		const first = chartPoints[0];
		const last = chartPoints[chartPoints.length - 1];
		const baseY = CHART_H - PAD_BOTTOM;
		return `${linePath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
	});

	function evalCurveYAtX(targetX: number): { x: number; y: number; dayIdx: number } {
		const pts = chartPoints;
		if (pts.length === 0) return { x: PAD_LEFT, y: CHART_H - PAD_BOTTOM, dayIdx: 0 };
		if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, dayIdx: 0 };

		const minX = pts[0].x;
		const maxX = pts[pts.length - 1].x;
		const x = Math.min(maxX, Math.max(minX, targetX));

		// Nearest day index for header readout
		const ratio = maxX > minX ? (x - minX) / (maxX - minX) : 0;
		const dayIdx = Math.min(pts.length - 1, Math.max(0, Math.round(ratio * (pts.length - 1))));

		const seg =
			bezierSegments.find((s) => x >= s.p0.x && x <= s.p1.x) ??
			bezierSegments[bezierSegments.length - 1];
		if (!seg) return { x: pts[dayIdx].x, y: pts[dayIdx].y, dayIdx };

		// Invert cubic Bezier x(t) = targetX using bisection (always monotonic since handles stay within [p0.x, p1.x])
		let lo = 0;
		let hi = 1;
		for (let iter = 0; iter < 14; iter++) {
			const t = (lo + hi) * 0.5;
			const u = 1 - t;
			const bx =
				u * u * u * seg.p0.x +
				3 * u * u * t * seg.c1.x +
				3 * u * t * t * seg.c2.x +
				t * t * t * seg.p1.x;
			if (bx < x) lo = t;
			else hi = t;
		}
		const t = (lo + hi) * 0.5;
		const u = 1 - t;
		const y =
			u * u * u * seg.p0.y +
			3 * u * u * t * seg.c1.y +
			3 * u * t * t * seg.c2.y +
			t * t * t * seg.p1.y;
		return { x, y, dayIdx };
	}

	function handleChartPointerMove(e: PointerEvent) {
		const el = e.currentTarget as HTMLElement;
		const rect = el.getBoundingClientRect();
		// Both clientX and rect use zoomed viewport px while svgW uses unzoomed CSS px, so normalize by rect.width
		const localX = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * svgW : PAD_LEFT;
		const res = evalCurveYAtX(localX);
		hoveredDayIndex = res.dayIdx;
		const immediate = !pointerActive;
		pointerActive = true;
		void pointerSpring.set({ x: res.x, y: res.y }, immediate ? { instant: true } : undefined);
	}

	function handleChartPointerLeave() {
		pointerActive = false;
		hoveredDayIndex = null;
	}

	function handleChartKeyDown(e: KeyboardEvent) {
		const maxIdx = data.activity.days.length - 1;
		if (maxIdx < 0) return;
		if (e.key === 'ArrowRight') {
			e.preventDefault();
			focusDayPoint(hoveredDayIndex === null ? 0 : Math.min(maxIdx, hoveredDayIndex + 1));
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			focusDayPoint(hoveredDayIndex === null ? maxIdx : Math.max(0, hoveredDayIndex - 1));
		} else if (e.key === 'Escape') {
			handleChartPointerLeave();
		}
	}

	function focusDayPoint(idx: number) {
		hoveredDayIndex = idx;
		const pt = chartPoints[idx];
		if (pt) {
			const immediate = !pointerActive;
			pointerActive = true;
			void pointerSpring.set({ x: pt.x, y: pt.y }, immediate ? { instant: true } : undefined);
		}
	}

	function markSaved() {
		saveStatus = 'saved';
		clearTimeout(saveFeedbackTimer);
		saveFeedbackTimer = setTimeout(() => {
			if (saveStatus === 'saved') saveStatus = 'idle';
		}, 2200);
	}

	async function submitAutosave() {
		actionProblem = '';
		actionErrors = {};
		await tick();
		autosaveFormEl?.requestSubmit();
	}

	async function commitName(nextValue: string) {
		const trimmed = nextValue.trim();
		editingField = null;
		if (!trimmed || trimmed === draftName) return;
		rollbackSnapshot = snapshotDraft();
		draftName = trimmed;
		await submitAutosave();
	}

	async function commitDescription(nextValue: string) {
		const trimmed = nextValue.trim();
		editingField = null;
		if (!trimmed || trimmed === draftDescription) return;
		rollbackSnapshot = snapshotDraft();
		draftDescription = trimmed;
		await submitAutosave();
	}

	async function selectKind(nextKind: string) {
		if (!ITEM_KINDS.includes(nextKind as (typeof ITEM_KINDS)[number]) || nextKind === draftKind) {
			return;
		}
		rollbackSnapshot = snapshotDraft();
		draftKind = nextKind;
		await submitAutosave();
	}

	async function setActive(nextActive: boolean) {
		if (nextActive === draftActive) return;
		rollbackSnapshot = snapshotDraft();
		draftActive = nextActive;
		await submitAutosave();
	}

	async function startRegionEdit(region: ShopRegion) {
		editingRegion = region;
		regionInputVal = draftPrices[region] ?? '';
		await tick();
		const el = document.getElementById(`inline-price-${region}`) as HTMLInputElement | null;
		el?.focus();
		el?.select();
	}

	async function commitRegionEdit(region: ShopRegion) {
		if (editingRegion !== region) return;
		const next = regionInputVal.trim();
		editingRegion = null;
		if (next === (draftPrices[region] ?? '').trim()) return;
		rollbackSnapshot = snapshotDraft();
		draftPrices = { ...draftPrices, [region]: next };
		await submitAutosave();
	}

	async function fillEmptyRegions() {
		if (!isPrice(firstPrice) || emptyRegions.length === 0) return;
		rollbackSnapshot = snapshotDraft();
		draftPrices = Object.fromEntries(
			SHOP_REGIONS.map((region) => [region, draftPrices[region].trim() || firstPrice])
		) as Record<ShopRegion, string>;
		await submitAutosave();
	}

	async function startMinQtyEdit() {
		editingField = 'minQty';
		minQtyInputVal = draftMinQty;
		await tick();
		const el = document.getElementById('inline-min-qty') as HTMLInputElement | null;
		el?.focus();
		el?.select();
	}

	async function commitMinQtyEdit() {
		if (editingField !== 'minQty') return;
		const next = minQtyInputVal.trim() || '1';
		editingField = null;
		if (next === draftMinQty.trim()) return;
		rollbackSnapshot = snapshotDraft();
		draftMinQty = next;
		await submitAutosave();
	}

	async function startMaxQtyEdit() {
		editingField = 'maxQty';
		maxQtyInputVal = draftMaxQty;
		await tick();
		const el = document.getElementById('inline-max-qty') as HTMLInputElement | null;
		el?.focus();
		el?.select();
	}

	async function commitMaxQtyEdit() {
		if (editingField !== 'maxQty') return;
		const next = maxQtyInputVal.trim();
		editingField = null;
		if (next === draftMaxQty.trim()) return;
		rollbackSnapshot = snapshotDraft();
		draftMaxQty = next;
		await submitAutosave();
	}

	async function startOptionPartEdit(kind: OptionKind, row: OptionRow, part: 'name' | 'extra') {
		addingOption = null;
		editingOptionPart = {
			kind,
			key: row.key,
			part,
			value: part === 'name' ? row.name : row.extra
		};
		await tick();
		const el = document.getElementById(`inline-opt-${row.key}-${part}`) as HTMLInputElement | null;
		el?.focus();
		el?.select();
	}

	async function commitOptionPartEdit() {
		if (!editingOptionPart) return;
		const { kind, key, part, value } = editingOptionPart;
		const cleaned = value.trim();
		editingOptionPart = null;

		const list = kind === 'variant' ? [...draftVariants] : [...draftAddons];
		const idx = list.findIndex((r) => r.key === key);
		if (idx === -1) return;

		if (part === 'name') {
			if (!cleaned || cleaned === list[idx].name) return;
			rollbackSnapshot = snapshotDraft();
			list[idx] = { ...list[idx], name: cleaned };
		} else {
			if (cleaned === list[idx].extra.trim()) return;
			rollbackSnapshot = snapshotDraft();
			list[idx] = { ...list[idx], extra: cleaned };
		}

		if (kind === 'variant') draftVariants = list;
		else draftAddons = list;
		await submitAutosave();
	}

	async function startAddOption(kind: OptionKind) {
		editingOptionPart = null;
		addingOption = { kind, value: '' };
		await tick();
		document.getElementById(`inline-add-${kind}`)?.focus();
	}

	async function commitAddOption() {
		if (!addingOption) return;
		const { kind, value } = addingOption;
		const cleaned = value.trim();
		addingOption = null;
		if (!cleaned) return;

		rollbackSnapshot = snapshotDraft();
		const row: OptionRow = {
			key: `${kind}-new-${Date.now()}`,
			id: '',
			name: cleaned,
			extra: '0'
		};
		if (kind === 'variant') draftVariants = [...draftVariants, row];
		else draftAddons = [...draftAddons, row];
		await submitAutosave();
	}

	async function removeOption(kind: OptionKind, key: string) {
		rollbackSnapshot = snapshotDraft();
		if (kind === 'variant') {
			draftVariants = draftVariants.filter((r) => r.key !== key);
		} else {
			draftAddons = draftAddons.filter((r) => r.key !== key);
		}
		await submitAutosave();
	}

	async function onPicturePicked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		if (file.size > MAX_SCREENSHOT_BYTES) {
			actionProblem = `${file.name} is over 8 mb. make it smaller and pick again.`;
			input.value = '';
			return;
		}
		rollbackSnapshot = snapshotDraft();
		if (coverPreview) URL.revokeObjectURL(coverPreview);
		coverPreview = URL.createObjectURL(file);
		await submitAutosave();
	}

	function optionExtraLabel(kind: OptionKind, extra: string): string {
		const num = Number(extra);
		if (!extra.trim() || !Number.isFinite(num) || num === 0) {
			return kind === 'variant' ? 'base price' : 'free';
		}
		return `+${formatRolls(num)}`;
	}
</script>

<svelte:head>
	<title>{draftName} · edit item · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<form
		bind:this={autosaveFormEl}
		method="POST"
		enctype="multipart/form-data"
		class="sr-only-form"
		use:enhance={() => {
			saving = true;
			saveStatus = 'idle';
			return async ({ result }) => {
				saving = false;
				if (result.type === 'redirect') {
					rollbackSnapshot = null;
					markSaved();
					await invalidateAll();
				} else if (result.type === 'failure') {
					saveStatus = 'error';
					restoreDraft(rollbackSnapshot);
					rollbackSnapshot = null;
					if (coverPreview) {
						URL.revokeObjectURL(coverPreview);
						coverPreview = '';
					}
					const resData = result.data as
						| { problem?: string; errors?: Record<string, string | undefined> }
						| undefined;
					actionProblem = resData?.problem ?? '';
					actionErrors = resData?.errors ?? {};
				} else if (result.type === 'error') {
					saveStatus = 'error';
					restoreDraft(rollbackSnapshot);
					rollbackSnapshot = null;
					actionProblem = 'could not save changes. please try again.';
				}
			};
		}}
	>
		<input type="hidden" name="name" value={draftName} />
		<input type="hidden" name="description" value={draftDescription} />
		<input type="hidden" name="kind" value={draftKind} />
		<input type="hidden" name="minItemQty" value={draftMinQty} />
		<input type="hidden" name="maxItemQty" value={draftMaxQty} />
		{#if draftActive}<input type="hidden" name="isActive" value="on" />{/if}
		{#each SHOP_REGIONS as region (region)}
			<input type="hidden" name="price_{region}" value={draftPrices[region]} />
		{/each}
		{#each draftVariants as row, index (row.key)}
			<input type="hidden" name={optionField('variant', index, 'id')} value={row.id} />
			<input type="hidden" name={optionField('variant', index, 'name')} value={row.name} />
			<input type="hidden" name={optionField('variant', index, 'extra')} value={row.extra} />
		{/each}
		{#each draftAddons as row, index (row.key)}
			<input type="hidden" name={optionField('addon', index, 'id')} value={row.id} />
			<input type="hidden" name={optionField('addon', index, 'name')} value={row.name} />
			<input type="hidden" name={optionField('addon', index, 'extra')} value={row.extra} />
		{/each}
		<input
			bind:this={pictureInputEl}
			type="file"
			name="picture"
			accept="image/png,image/jpeg,image/webp"
			tabindex="-1"
			onchange={(e) => void onPicturePicked(e)}
		/>
	</form>

	<div class="top-cover-wrap">
		<a href="/fulfillment/items" class="cover-back-btn">
			<Icon name="arrow-left" size={14} />
			<span>back to items</span>
		</a>

		{#if draftActive}
			<a href="/shop/{data.item.id}" class="cover-shop-btn">
				<Icon name="store" size={14} />
				<span>view in shop</span>
			</a>
		{/if}

		<button
			type="button"
			class="top-cover"
			onclick={() => pictureInputEl?.click()}
			aria-label={displayImage ? 'change item picture' : 'upload item picture'}
		>
			<div class="cover-visual">
				{#if displayImage}
					<img src={displayImage} alt={draftName} loading="eager" decoding="async" />
				{:else}
					<div class="media-fallback" aria-hidden="true">
						<Icon name="store" size={36} />
					</div>
				{/if}
			</div>

			<div class="cover-upload-overlay" aria-hidden="true">
				<span class="cover-upload-pill">
					<Icon name="image-new" size={16} />
					<span>{saving ? 'uploading...' : displayImage ? 'change picture' : 'upload picture'}</span>
				</span>
			</div>

			<div class="cover-seam">
				<DitherEdge
					side="bottom"
					bgColor="transparent"
					color="var(--ui-bg, #fff5ed)"
					cellSize={6}
					rows={18}
					layers={5}
					seed={77 + data.item.id}
				/>
			</div>
		</button>
	</div>

	<div class="part header-part">
		<div class="meta-bar">
			<div class="meta-pills">
				<Badge variant="neutral" size="sm">item #{data.item.id}</Badge>

				<DropdownMenu
					label={kindShort}
					items={kindMenuItems}
					placement="bottom-start"
					size="sm"
					torn
					onSelect={(item) => void selectKind(item.id)}
				/>

				<span class="orders-chip">
					<Icon name="receipt" size={13} />
					<span>{ordersText}</span>
				</span>
			</div>

			<div class="save-indicator">
				{#if saving}
					<span class="status-text is-saving">saving...</span>
				{:else if saveStatus === 'saved'}
					<span class="status-text is-saved">
						<Icon name="check" size={13} />
						<span>saved</span>
					</span>
				{/if}
			</div>
		</div>

		<div class="title-row">
			<div class="title-editable-wrap">
				{#if editingField === 'name'}
					<EmojiInlineInput
						tag="h1"
						class="inline-editing"
						value={draftName}
						oncommit={(val) => void commitName(val)}
						oncancel={() => (editingField = null)}
					/>
				{:else}
					<h1 class="editable-target">
						<button
							type="button"
							class="inline-edit-trigger"
							onclick={() => (editingField = 'name')}
							title="Click to edit item name"
						>
							<span><EmojiText text={draftName} /></span>
							<span class="hover-pencil" aria-hidden="true">
								<Icon name="pencil" size={16} />
							</span>
						</button>
					</h1>
				{/if}
			</div>

			<div class="header-right-controls">
				<div class="active-switch-wrap">
					<Switch
						bind:checked={() => draftActive, (next) => void setActive(next)}
						label={draftActive ? 'live in shop' : 'turned off'}
						size="sm"
						disabled={saving}
					/>
				</div>

				<div class="ghost-menu-wrap">
					<DropdownMenu
						items={itemActionItems}
						placement="bottom-end"
						size="sm"
						torn
						onSelect={(item) => {
							if (item.id === 'delete') {
								deleteError = '';
								deleteConfirmOpen = true;
							}
						}}
					>
						{#snippet trigger()}
							<Icon name="more-horizontal" size={16} label="item actions" />
						{/snippet}
					</DropdownMenu>
				</div>
			</div>
		</div>

		<div class="desc-wrap">
			{#if editingField === 'description'}
				<EmojiInlineInput
					class="item-desc inline-editing"
					value={draftDescription}
					multiline
					oncommit={(val) => void commitDescription(val)}
					oncancel={() => (editingField = null)}
				/>
			{:else}
				<p class="item-desc editable-target">
					<button
						type="button"
						class="inline-edit-trigger"
						class:is-empty={!draftDescription}
						onclick={() => (editingField = 'description')}
						title="Click to edit description"
					>
						<span>
							{#if draftDescription}
								<EmojiText text={draftDescription} />
							{:else}
								add a description for makers...
							{/if}
						</span>
						<span class="hover-pencil" aria-hidden="true">
							<Icon name="pencil" size={14} />
						</span>
					</button>
				</p>
			{/if}
		</div>

		{#if problem || Object.keys(errors).length > 0}
			<div class="notice">
				<Alert variant="danger">
					{problem || Object.values(errors).find(Boolean) || 'something could not be saved.'}
				</Alert>
			</div>
		{/if}

		<div class="item-grid">
			<div class="main-col">
				<Card paper seed={37} padding="md" wobble="interact">
					<div class="activity-stack">
						<div class="activity-head">
							<div>
								<div class="section-head">
									<Icon name="chart-line" size={16} />
									<h2>shop activity</h2>
								</div>
								<p class="hint">
									{#if activeDay}
										{activeDay.label} · {activeDay.orders} {activeDay.orders === 1 ? 'order' : 'orders'} ·
										{activeDay.units} {activeDay.units === 1 ? 'unit' : 'units'} · {formatRolls(activeDay.rolls)}
									{:else}
										14-day purchase trend
									{/if}
								</p>
							</div>

							<div class="activity-kpis">
								<div class="kpi">
									<span class="kpi-val">{data.activity.uniqueBuyers}</span>
									<span class="kpi-lbl">
										<Icon name="users" size={11} />
										<span>buyers</span>
									</span>
								</div>
								<div class="kpi">
									<span class="kpi-val">{data.activity.totalOrders}</span>
									<span class="kpi-lbl">
										<Icon name="receipt" size={11} />
										<span>orders</span>
									</span>
								</div>
								<div class="kpi">
									<span class="kpi-val">{data.activity.totalUnits}</span>
									<span class="kpi-lbl">
										<Icon name="gift" size={11} />
										<span>units</span>
									</span>
								</div>
								<div class="kpi">
									<span class="kpi-val">{formatRolls(data.activity.totalRolls)}</span>
									<span class="kpi-lbl">
										<Icon name="coins" size={11} />
										<span>spent</span>
									</span>
								</div>
							</div>
						</div>

						<div
							class="line-chart-wrap"
							bind:clientWidth={chartWidth}
						>
							<svg
								class="line-chart-svg"
								width={svgW}
								height={CHART_H}
								viewBox="0 0 {svgW} {CHART_H}"
								role="img"
								aria-label="14 day purchase activity line chart"
							>
								<defs>
									<linearGradient id="activity-area-grad-{data.item.id}" x1="0" y1="0" x2="0" y2="1">
										<stop offset="0%" stop-color="var(--ui-accent, #7c5cff)" stop-opacity="0.28" />
										<stop offset="100%" stop-color="var(--ui-accent, #7c5cff)" stop-opacity="0.01" />
									</linearGradient>
								</defs>

								<text x="0" y={PAD_TOP + 4} class="y-tick">{maxDayOrders}</text>
								<text x="0" y={CHART_H - PAD_BOTTOM + 3} class="y-tick">0</text>

								<line
									x1={PAD_LEFT}
									y1={PAD_TOP}
									x2={svgW - PAD_RIGHT}
									y2={PAD_TOP}
									class="grid-line"
								/>
								<line
									x1={PAD_LEFT}
									y1={(PAD_TOP + CHART_H - PAD_BOTTOM) / 2}
									x2={svgW - PAD_RIGHT}
									y2={(PAD_TOP + CHART_H - PAD_BOTTOM) / 2}
									class="grid-line"
								/>
								<line
									x1={PAD_LEFT}
									y1={CHART_H - PAD_BOTTOM}
									x2={svgW - PAD_RIGHT}
									y2={CHART_H - PAD_BOTTOM}
									class="grid-line"
								/>

								{#if areaPath}
									<path d={areaPath} fill="url(#activity-area-grad-{data.item.id})" />
								{/if}
								{#if linePath}
									<path d={linePath} class="chart-line-path" />
								{/if}

								{#each chartPoints as pt, idx (idx)}
									{#if (data.activity.days[idx]?.orders ?? 0) > 0}
										<circle
											cx={pt.x}
											cy={pt.y}
											r={hoveredDayIndex === idx ? 4 : 2.8}
											class="point-dot"
											class:is-hot={hoveredDayIndex === idx}
										/>
									{/if}
								{/each}

								<g
									class="hover-tracker"
									class:is-visible={pointerActive}
								>
									<line
										x1={pointerSpring.current.x}
										y1={PAD_TOP}
										x2={pointerSpring.current.x}
										y2={CHART_H - PAD_BOTTOM}
										class="hover-guide"
									/>
									<circle
										cx={pointerSpring.current.x}
										cy={pointerSpring.current.y}
										r="9"
										class="hover-halo"
									/>
									<circle
										cx={pointerSpring.current.x}
										cy={pointerSpring.current.y}
										r="4.5"
										class="hover-dot"
									/>
								</g>
							</svg>

							<!-- Single empty overlay surface so e.offsetX is 100% local & zoom-proof -->
							<div
								class="chart-pointer-layer"
								role="slider"
								tabindex="0"
								aria-label="Inspect daily purchase activity"
								aria-valuemin={0}
								aria-valuemax={Math.max(0, data.activity.days.length - 1)}
								aria-valuenow={hoveredDayIndex ?? 0}
								aria-valuetext={activeDay
									? `${activeDay.label}: ${activeDay.orders} orders, ${activeDay.units} units`
									: '14-day trend'}
								onpointermove={handleChartPointerMove}
								onpointerleave={handleChartPointerLeave}
								onblur={handleChartPointerLeave}
								onkeydown={handleChartKeyDown}
							></div>

							<div class="chart-axis-labels" style:padding-left="{PAD_LEFT}px" style:padding-right="{PAD_RIGHT}px">
								<span>{data.activity.days[0]?.label ?? ''}</span>
								<span>{data.activity.days[Math.floor(data.activity.days.length / 2)]?.label ?? ''}</span>
								<span>{data.activity.days[data.activity.days.length - 1]?.label ?? ''}</span>
							</div>
						</div>
					</div>
				</Card>

				{#if draftKind === 'parts'}
					<Card paper seed={19} padding="md" wobble="interact">
						<div class="parts-note">
							<div class="section-head">
								<Icon name="sliders" size={16} />
								<h2>parts money</h2>
							</div>
							<p class="hint">
								makers pick one of their approved hardware projects and enter how many dollars of
								parts money they need. parts items dont use variants or add-ons.
							</p>
						</div>
					</Card>
				{:else}
					<div class="options-split">
						{#each [
							{
								kind: 'variant' as OptionKind,
								title: 'variants',
								icon: 'label' as const,
								subtitle: 'pick one · 0 = base',
								rows: draftVariants,
								seed: 19
							},
							{
								kind: 'addon' as OptionKind,
								title: 'add-ons',
								icon: 'gift' as const,
								subtitle: 'optional extras',
								rows: draftAddons,
								seed: 23
							}
						] as group (group.kind)}
							<Card paper seed={group.seed} padding="md" wobble="interact">
								<div class="card-stack">
									<div class="card-head-row">
										<div>
											<div class="section-head">
												<Icon name={group.icon} size={15} />
												<h2>{group.title}</h2>
											</div>
											<p class="hint">{group.subtitle}</p>
										</div>
										{#if group.rows.length < MAX_OPTIONS}
											<Button
												variant="outline"
												size="sm"
												wobble="interact"
												onclick={() => void startAddOption(group.kind)}
											>
												<Icon name="plus" size={13} />
												<span>add</span>
											</Button>
										{/if}
									</div>

									{#if group.rows.length === 0 && addingOption?.kind !== group.kind}
										<p class="empty-note">none yet — click add.</p>
									{:else}
										<ul class="option-rows">
											{#each group.rows as row (row.key)}
												{@const editingName =
													editingOptionPart?.kind === group.kind &&
													editingOptionPart.key === row.key &&
													editingOptionPart.part === 'name'}
												{@const editingExtra =
													editingOptionPart?.kind === group.kind &&
													editingOptionPart.key === row.key &&
													editingOptionPart.part === 'extra'}
												<li class="option-item-row">
													<div class="option-left">
														{#if editingName && editingOptionPart}
															<input
																id="inline-opt-{row.key}-name"
																class="bare-inline-input"
																type="text"
																maxlength={OPTION_NAME_MAX}
																bind:value={editingOptionPart.value}
																onblur={() => void commitOptionPartEdit()}
																onkeydown={(e) => {
																	if (e.key === 'Enter') {
																		e.preventDefault();
																		void commitOptionPartEdit();
																	} else if (e.key === 'Escape') {
																		editingOptionPart = null;
																	}
																}}
															/>
														{:else}
															<button
																type="button"
																class="inline-text-btn"
																onclick={() => void startOptionPartEdit(group.kind, row, 'name')}
																title="Click to rename"
															>
																<span class="option-name"><EmojiText text={row.name} /></span>
																<span class="hover-pencil" aria-hidden="true">
																	<Icon name="pencil" size={12} />
																</span>
															</button>
														{/if}
													</div>

													<div class="option-right">
														{#if editingExtra && editingOptionPart}
															<input
																id="inline-opt-{row.key}-extra"
																class="bare-inline-price"
																type="text"
																inputmode="decimal"
																placeholder="0"
																maxlength={10}
																bind:value={editingOptionPart.value}
																onblur={() => void commitOptionPartEdit()}
																onkeydown={(e) => {
																	if (e.key === 'Enter') {
																		e.preventDefault();
																		void commitOptionPartEdit();
																	} else if (e.key === 'Escape') {
																		editingOptionPart = null;
																	}
																}}
															/>
														{:else}
															<button
																type="button"
																class="inline-extra-btn"
																onclick={() => void startOptionPartEdit(group.kind, row, 'extra')}
																title="Click to change extra rolls (0 = base price)"
															>
																<span>{optionExtraLabel(group.kind, row.extra)}</span>
															</button>
														{/if}

														<button
															type="button"
															class="option-remove-btn"
															aria-label="remove {row.name}"
															onclick={() => void removeOption(group.kind, row.key)}
														>
															<Icon name="trash" size={14} />
														</button>
													</div>
												</li>
											{/each}

											{#if addingOption?.kind === group.kind}
												<li class="option-item-row is-adding">
													<input
														id="inline-add-{group.kind}"
														class="bare-inline-input"
														type="text"
														placeholder="{group.kind} name..."
														maxlength={OPTION_NAME_MAX}
														bind:value={addingOption.value}
														onblur={() => void commitAddOption()}
														onkeydown={(e) => {
															if (e.key === 'Enter') {
																e.preventDefault();
																void commitAddOption();
															} else if (e.key === 'Escape') {
																addingOption = null;
															}
														}}
													/>
												</li>
											{/if}
										</ul>
									{/if}
								</div>
							</Card>
						{/each}
					</div>
				{/if}
			</div>

			<aside class="pricing-col">
				<Card paper seed={29} padding="md" wobble="interact">
					<div class="card-stack">
						<div>
							<div class="section-head">
								<Icon name="coins" size={16} />
								<h2>price in rolls</h2>
							</div>
							<p class="hint">
								{#if draftKind === 'parts'}set 1 for 1 roll per $1.{/if}
								click a region to edit. blank means not sold there.
							</p>
						</div>

						<ul class="region-rows">
							{#each SHOP_REGIONS as region (region)}
								{@const raw = (draftPrices[region] ?? '').trim()}
								{@const parsed = Number(raw)}
								{@const formatted = raw !== '' && Number.isFinite(parsed) ? formatRolls(parsed) : null}
								<li>
									<span class="region-label">
										<Icon name="globe" size={13} />
										<span>{REGION_LABELS[region]}</span>
									</span>
									{#if editingRegion === region}
										<span class="inline-price-wrap">
											<input
												id="inline-price-{region}"
												class="bare-inline-price"
												type="text"
												inputmode="decimal"
												placeholder="not sold"
												maxlength={10}
												bind:value={regionInputVal}
												onblur={() => void commitRegionEdit(region)}
												onkeydown={(e) => {
													if (e.key === 'Enter') {
														e.preventDefault();
														void commitRegionEdit(region);
													} else if (e.key === 'Escape') {
														editingRegion = null;
													}
												}}
											/>
											<span class="inline-price-unit">rolls</span>
										</span>
									{:else}
										<button
											type="button"
											class="price-trigger"
											class:is-blank={!formatted}
											onclick={() => void startRegionEdit(region)}
											title="Click to edit {REGION_LABELS[region]} price"
										>
											<span>{formatted ?? 'not sold'}</span>
											<span class="hover-pencil" aria-hidden="true">
												<Icon name="pencil" size={12} />
											</span>
										</button>
									{/if}
								</li>
							{/each}
						</ul>

						{#if isPrice(firstPrice) && emptyRegions.length > 0}
							<Button
								variant="outline"
								size="sm"
								wobble="interact"
								onclick={() => void fillEmptyRegions()}
							>
								fill {emptyRegions.length === 1
									? 'the empty region'
									: `all ${emptyRegions.length} empty regions`} with {firstPrice}
								{firstPrice === '1' ? 'roll' : 'rolls'}
							</Button>
						{/if}

						<div class="limits-group">
							<div class="limit-row">
								<span class="region-label">
									<Icon name="sliders" size={13} />
									<span>min per order</span>
								</span>
								{#if editingField === 'minQty'}
									<span class="inline-price-wrap">
										<input
											id="inline-min-qty"
											class="bare-inline-price"
											type="text"
											inputmode="numeric"
											placeholder="1"
											maxlength={6}
											bind:value={minQtyInputVal}
											onblur={() => void commitMinQtyEdit()}
											onkeydown={(e) => {
												if (e.key === 'Enter') {
													e.preventDefault();
													void commitMinQtyEdit();
												} else if (e.key === 'Escape') {
													editingField = null;
												}
											}}
										/>
										<span class="inline-price-unit">min</span>
									</span>
								{:else}
									<button
										type="button"
										class="price-trigger"
										onclick={() => void startMinQtyEdit()}
										title="Click to edit min quantity per order (default 1)"
									>
										<span>{draftMinQty.trim() || '1'} min</span>
										<span class="hover-pencil" aria-hidden="true">
											<Icon name="pencil" size={12} />
										</span>
									</button>
								{/if}
							</div>

							<div class="limit-row">
								<span class="region-label">
									<Icon name="sliders" size={13} />
									<span>max per order</span>
								</span>
								{#if editingField === 'maxQty'}
									<span class="inline-price-wrap">
										<input
											id="inline-max-qty"
											class="bare-inline-price"
											type="text"
											inputmode="numeric"
											placeholder="unlimited"
											maxlength={6}
											bind:value={maxQtyInputVal}
											onblur={() => void commitMaxQtyEdit()}
											onkeydown={(e) => {
												if (e.key === 'Enter') {
													e.preventDefault();
													void commitMaxQtyEdit();
												} else if (e.key === 'Escape') {
													editingField = null;
												}
											}}
										/>
										<span class="inline-price-unit">max</span>
									</span>
								{:else}
									<button
										type="button"
										class="price-trigger"
										class:is-blank={!draftMaxQty.trim()}
										onclick={() => void startMaxQtyEdit()}
										title="Click to edit max quantity per order (leave blank for unlimited)"
									>
										<span>{draftMaxQty.trim() ? `${draftMaxQty.trim()} max` : 'unlimited'}</span>
										<span class="hover-pencil" aria-hidden="true">
											<Icon name="pencil" size={12} />
										</span>
									</button>
								{/if}
							</div>
						</div>
					</div>
				</Card>
			</aside>
		</div>
	</div>

	<Dialog bind:open={deleteConfirmOpen} title="delete {draftName}?" torn>
		<form
			id="delete-item-form"
			method="POST"
			action="/fulfillment/items?/delete"
			use:enhance={() => {
				deleting = true;
				deleteError = '';
				return async ({ result, update }) => {
					deleting = false;
					if (result.type === 'failure') {
						deleteConfirmOpen = false;
						deleteError = String(result.data?.problem ?? 'could not delete this item.');
						return;
					}
					await update();
				};
			}}
		>
			<input type="hidden" name="id" value={data.item.id} />
			<p class="delete-copy">
				{#if data.item.orders > 0}
					this item already has {data.item.orders} {data.item.orders === 1 ? 'order' : 'orders'}, so
					deleting is blocked to keep order history intact. turn it off instead.
				{:else}
					this removes it from the shop permanently. nobody has ordered it yet.
				{/if}
			</p>
		</form>
		{#snippet footer()}
			<Button variant="outline" onclick={() => (deleteConfirmOpen = false)}>cancel</Button>
			{#if data.item.orders === 0}
				<Button
					type="submit"
					form="delete-item-form"
					variant="danger"
					wobble="interact"
					loading={deleting}
				>
					<Icon name="trash" size={14} />
					<span>{deleting ? 'deleting...' : 'delete item'}</span>
				</Button>
			{/if}
		{/snippet}
	</Dialog>
</div>

<style>
	.sr-only-form {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		pointer-events: none;
	}

	.top-cover-wrap {
		position: relative;
		width: 100%;
	}

	.cover-back-btn {
		position: absolute;
		top: 24px;
		left: 20px;
		z-index: 6;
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

	.cover-shop-btn {
		position: absolute;
		top: 24px;
		right: 20px;
		z-index: 6;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 12px;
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

	.cover-shop-btn:hover {
		background: var(--ui-surface, #ffffff);
		transform: translateY(-1px);
	}

	.top-cover {
		position: relative;
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		aspect-ratio: 21 / 9;
		min-height: 200px;
		max-height: 300px;
		overflow: hidden;
		background: var(--ui-surface-muted, #f1e6dc);
		cursor: pointer;
	}

	.cover-visual {
		width: 100%;
		height: 100%;
	}

	.cover-visual img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.media-fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding-bottom: 48px;
		color: var(--ui-muted);
	}

	.cover-upload-overlay {
		position: absolute;
		inset: 0;
		z-index: 5;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(20, 10, 36, 0.34);
		opacity: 0;
		transition: opacity 0.15s ease;
	}

	.top-cover:hover .cover-upload-overlay,
	.top-cover:focus-visible .cover-upload-overlay {
		opacity: 1;
	}

	.cover-upload-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 14px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
	}

	.cover-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -2px;
		z-index: 4;
		pointer-events: none;
		line-height: 0;
	}

	.header-part {
		padding-top: 8px;
		padding-bottom: 40px;
	}

	.meta-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
		margin-bottom: 10px;
	}

	.meta-pills {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.orders-chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.status-text {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.status-text.is-saved {
		color: var(--ui-ink);
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px 18px;
	}

	.title-editable-wrap {
		flex: 1 1 280px;
		min-width: 0;
	}

	.header-right-controls {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 6px;
		flex: none;
	}

	/* Place the label on the left and the toggle switch on the right */
	.active-switch-wrap :global(.ui-switch-row) {
		flex-direction: row-reverse;
		align-items: center;
		gap: 10px;
	}

	/* Style DropdownMenu trigger as a compact ghost icon button */
	.ghost-menu-wrap :global(.ui-menu-trigger) {
		border-color: transparent;
		background: transparent;
		min-width: 0;
		padding: 5px 8px;
		color: var(--ui-muted);
	}

	.ghost-menu-wrap :global(.ui-menu-trigger:hover),
	.ghost-menu-wrap :global(.ui-menu-trigger.is-open) {
		background: color-mix(in srgb, var(--ui-surface-muted) 75%, transparent);
		color: var(--ui-ink);
	}

	h1 {
		font-size: 2rem;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	.desc-wrap {
		margin-top: 10px;
		max-width: 68ch;
	}

	.item-desc {
		white-space: pre-line;
		overflow-wrap: anywhere;
		color: var(--ui-muted);
	}

	.inline-edit-trigger {
		display: inline-flex;
		align-items: baseline;
		gap: 8px;
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		max-width: 100%;
	}

	.inline-edit-trigger.is-empty {
		color: var(--ui-muted);
		font-style: italic;
	}

	.hover-pencil {
		display: inline-flex;
		align-items: center;
		color: var(--ui-muted);
		opacity: 0;
		flex: none;
		transition: opacity 0.14s ease;
	}

	.inline-edit-trigger:hover .hover-pencil,
	.inline-edit-trigger:focus-visible .hover-pencil,
	.inline-text-btn:hover .hover-pencil,
	.inline-text-btn:focus-visible .hover-pencil,
	.price-trigger:hover .hover-pencil,
	.price-trigger:focus-visible .hover-pencil {
		opacity: 0.8;
	}

	.notice {
		margin-top: 16px;
	}

	.item-grid {
		display: grid;
		gap: 20px;
		align-items: start;
		margin-top: 24px;
	}

	@media (min-width: 860px) {
		.item-grid {
			grid-template-columns: minmax(0, 1.45fr) minmax(265px, 0.85fr);
		}
	}

	.main-col {
		display: grid;
		gap: 18px;
		min-width: 0;
	}

	.options-split {
		display: grid;
		gap: 18px;
		align-items: start;
	}

	@media (min-width: 640px) {
		.options-split {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.pricing-col {
		min-width: 0;
	}

	@media (min-width: 860px) {
		.pricing-col {
			position: sticky;
			top: 20px;
		}
	}

	.card-stack,
	.parts-note,
	.activity-stack {
		display: grid;
		gap: 14px;
	}

	.card-head-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 10px;
	}

	.section-head {
		display: flex;
		align-items: center;
		gap: 7px;
	}

	h2 {
		font-size: 1.1rem;
		line-height: 1.2;
	}

	.hint,
	.empty-note {
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.empty-note {
		font-style: italic;
	}

	.option-rows,
	.region-rows {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 8px;
	}

	.option-item-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 7px 9px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: 7px;
	}

	.option-item-row:hover {
		background: color-mix(in srgb, var(--ui-surface-muted) 45%, transparent);
	}

	.option-left {
		flex: 1 1 auto;
		min-width: 0;
	}

	.option-right {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		flex: none;
	}

	.inline-text-btn {
		display: inline-flex;
		align-items: baseline;
		gap: 6px;
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		max-width: 100%;
	}

	.option-name {
		font-family: var(--ui-font-heading);
		overflow-wrap: anywhere;
	}

	.inline-extra-btn {
		padding: 2px 7px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 28%, transparent);
		border-radius: 6px;
		background: transparent;
		font-size: 0.8rem;
		color: var(--ui-muted);
		cursor: pointer;
	}

	.inline-extra-btn:hover {
		border-color: var(--ui-border);
		color: var(--ui-ink);
	}

	.bare-inline-input,
	.bare-inline-price {
		border: 0;
		border-bottom: 2px solid var(--ui-accent, #7c5cff);
		border-radius: 0;
		background: transparent;
		color: var(--ui-ink);
		font: inherit;
		padding: 1px 2px;
		outline: none;
	}

	.bare-inline-input {
		width: min(220px, 100%);
		font-family: var(--ui-font-heading);
	}

	.bare-inline-price {
		width: 68px;
		text-align: right;
		font-size: 0.85rem;
	}

	.inline-price-wrap {
		display: inline-flex;
		align-items: baseline;
		gap: 5px;
	}

	.inline-price-unit {
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.option-remove-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 4px;
		border: 0;
		border-radius: 5px;
		background: transparent;
		color: var(--ui-muted);
		cursor: pointer;
	}

	.option-remove-btn:hover {
		color: var(--ui-danger);
		background: color-mix(in srgb, var(--ui-danger) 10%, transparent);
	}

	.region-rows li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 34px;
		padding: 4px 0;
		border-bottom: 1px dashed color-mix(in srgb, var(--ui-border) 22%, transparent);
	}

	.region-rows li:last-child {
		border-bottom: 0;
	}

	.region-label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--ui-muted);
		font-size: 0.9rem;
	}

	.price-trigger {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 8px;
		border: 0;
		border-radius: 6px;
		background: transparent;
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
		color: var(--ui-ink);
		cursor: pointer;
	}

	.price-trigger:hover {
		background: color-mix(in srgb, var(--ui-surface-muted) 65%, transparent);
	}

	.price-trigger.is-blank {
		font-family: inherit;
		font-style: italic;
		color: var(--ui-muted);
	}

	.limits-group {
		display: grid;
		gap: 8px;
		padding-top: 12px;
		margin-top: 2px;
		border-top: 1px dashed color-mix(in srgb, var(--ui-border) 30%, transparent);
	}

	.limit-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.activity-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 10px 16px;
	}

	.activity-kpis {
		display: flex;
		flex-wrap: wrap;
		gap: 14px;
	}

	.kpi {
		display: grid;
		gap: 1px;
		text-align: right;
	}

	.kpi-val {
		font-family: var(--ui-font-heading);
		font-size: 0.96rem;
	}

	.kpi-lbl {
		display: inline-flex;
		align-items: center;
		justify-content: flex-end;
		gap: 3px;
		font-size: 0.76rem;
		color: var(--ui-muted);
	}

	.line-chart-wrap {
		position: relative;
		display: grid;
		gap: 4px;
		width: 100%;
	}

	.line-chart-svg {
		display: block;
		width: 100%;
		height: 138px;
		overflow: visible;
	}

	.y-tick {
		fill: var(--ui-muted);
		font-size: 10px;
	}

	.grid-line {
		stroke: color-mix(in srgb, var(--ui-border) 20%, transparent);
		stroke-width: 1;
		stroke-dasharray: 4 4;
	}

	.chart-line-path {
		fill: none;
		stroke: var(--ui-accent, #7c5cff);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.point-dot {
		fill: var(--ui-accent, #7c5cff);
		transition: r 0.14s ease, opacity 0.14s ease;
	}

	.hover-tracker {
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.16s ease;
	}

	.hover-tracker.is-visible {
		opacity: 1;
	}

	.hover-guide {
		stroke: color-mix(in srgb, var(--ui-ink) 35%, transparent);
		stroke-width: 1;
		stroke-dasharray: 3 3;
	}

	.hover-halo {
		fill: color-mix(in srgb, var(--ui-accent, #7c5cff) 25%, transparent);
	}

	.hover-dot {
		fill: var(--ui-bg, #fff5ed);
		stroke: var(--ui-accent, #7c5cff);
		stroke-width: 2.5;
	}

	.chart-pointer-layer {
		position: absolute;
		inset: 0 0 20px 0;
		cursor: crosshair;
		outline: none;
	}

	.chart-pointer-layer:focus-visible {
		outline: 2px dashed var(--ui-accent, #7c5cff);
		outline-offset: 2px;
		border-radius: 6px;
	}

	.chart-axis-labels {
		display: flex;
		justify-content: space-between;
		font-size: 0.74rem;
		color: var(--ui-muted);
	}

	.delete-copy {
		color: var(--ui-muted);
		line-height: 1.45;
	}
</style>
