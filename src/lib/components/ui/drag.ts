/** Return the index of the first element strictly containing (clientX, clientY), or -1. */
export function hitTestElements(
	elements: readonly (HTMLElement | undefined)[],
	clientX: number,
	clientY: number
): number {
	for (let i = 0; i < elements.length; i++) {
		const el = elements[i];
		if (!el) continue;
		const rect = el.getBoundingClientRect();
		if (
			clientX >= rect.left &&
			clientX <= rect.right &&
			clientY >= rect.top &&
			clientY <= rect.bottom
		) {
			return i;
		}
	}
	return -1;
}

/**
 * Find the item under (clientX, clientY), or the nearest item across gaps
 * while the pointer stays within `slop` px of the group's bounding box.
 */
export function hitTestNearestInGroup(
	elements: readonly (HTMLElement | undefined)[],
	clientX: number,
	clientY: number,
	slop = 24
): number {
	let bestIdx = -1;
	let bestDistSq = Infinity;
	let minLeft = Infinity;
	let minTop = Infinity;
	let maxRight = -Infinity;
	let maxBottom = -Infinity;

	for (let i = 0; i < elements.length; i++) {
		const el = elements[i];
		if (!el) continue;
		const rect = el.getBoundingClientRect();
		if (rect.width === 0 && rect.height === 0) continue;

		if (rect.left < minLeft) minLeft = rect.left;
		if (rect.top < minTop) minTop = rect.top;
		if (rect.right > maxRight) maxRight = rect.right;
		if (rect.bottom > maxBottom) maxBottom = rect.bottom;

		const dx =
			clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
		const dy =
			clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
		const distSq = dx * dx + dy * dy;
		if (distSq === 0) return i;
		if (distSq < bestDistSq) {
			bestDistSq = distSq;
			bestIdx = i;
		}
	}

	if (
		bestIdx === -1 ||
		clientX < minLeft - slop ||
		clientX > maxRight + slop ||
		clientY < minTop - slop ||
		clientY > maxBottom + slop
	) {
		return -1;
	}

	return bestIdx;
}

export interface SlidingPillProjection {
	x: number;
	y: number;
	w: number;
	h: number;
	nearestIdx: number;
}

/**
 * Project pointer coordinates onto a segmented row/grid of option buttons,
 * interpolating pill geometry smoothly even when dragging outside the container.
 */
export function projectSlidingPill(
	groupEl: HTMLElement,
	elements: readonly (HTMLElement | undefined)[],
	clientX: number,
	clientY: number,
	grabCenterOffset: number,
	orientation: 'horizontal' | 'vertical' = 'horizontal'
): SlidingPillProjection | null {
	interface Metric {
		idx: number;
		left: number;
		top: number;
		w: number;
		h: number;
		cx: number;
		cy: number;
	}

	const metrics: Metric[] = [];
	for (let i = 0; i < elements.length; i++) {
		const el = elements[i];
		if (!el) continue;
		const w = el.offsetWidth;
		const h = el.offsetHeight;
		if (!w || !h) continue;
		const left = el.offsetLeft;
		const top = el.offsetTop;
		metrics.push({ idx: i, left, top, w, h, cx: left + w / 2, cy: top + h / 2 });
	}
	if (metrics.length === 0) return null;

	const rect = groupEl.getBoundingClientRect();
	const localX = clientX - (rect.left + groupEl.clientLeft) + groupEl.scrollLeft;
	const localY = clientY - (rect.top + groupEl.clientTop) + groupEl.scrollTop;

	if (orientation === 'vertical') {
		// a stacked column: interpolate along y between neighbouring entries
		const column = [...metrics].sort((a, b) => a.cy - b.cy);
		const first = column[0];
		const last = column[column.length - 1];
		const targetCy = Math.max(first.cy, Math.min(last.cy, localY - grabCenterOffset));

		let upper = first;
		let lower = last;
		for (let i = 0; i < column.length - 1; i++) {
			if (targetCy >= column[i].cy && targetCy <= column[i + 1].cy) {
				upper = column[i];
				lower = column[i + 1];
				break;
			}
		}
		if (column.length === 1) lower = first;

		const span = lower.cy - upper.cy;
		const t = span > 0 ? Math.max(0, Math.min(1, (targetCy - upper.cy) / span)) : 0;
		const h = upper.h + (lower.h - upper.h) * t;
		const w = upper.w + (lower.w - upper.w) * t;
		const nearest = t < 0.5 ? upper : lower;
		return { x: upper.left, y: targetCy - h / 2, w, h, nearestIdx: nearest.idx };
	}

	const rows: Metric[][] = [];
	for (const m of metrics) {
		const row = rows.find((r) => Math.abs(r[0].top - m.top) < 8);
		if (row) row.push(m);
		else rows.push([m]);
	}
	let activeRow = rows[0];
	let bestRowDist = Infinity;
	for (const r of rows) {
		const dy = Math.abs(localY - r[0].cy);
		if (dy < bestRowDist) {
			bestRowDist = dy;
			activeRow = r;
		}
	}
	activeRow.sort((a, b) => a.cx - b.cx);

	const first = activeRow[0];
	const last = activeRow[activeRow.length - 1];
	const targetCx = Math.max(first.cx, Math.min(last.cx, localX - grabCenterOffset));

	let leftBtn = first;
	let rightBtn = last;
	for (let i = 0; i < activeRow.length - 1; i++) {
		if (targetCx >= activeRow[i].cx && targetCx <= activeRow[i + 1].cx) {
			leftBtn = activeRow[i];
			rightBtn = activeRow[i + 1];
			break;
		}
	}
	if (activeRow.length === 1) {
		rightBtn = first;
	}

	const span = rightBtn.cx - leftBtn.cx;
	const t = span > 0 ? Math.max(0, Math.min(1, (targetCx - leftBtn.cx) / span)) : 0;
	const w = leftBtn.w + (rightBtn.w - leftBtn.w) * t;
	const x = targetCx - w / 2;
	const nearest = t < 0.5 ? leftBtn : rightBtn;

	return { x, y: leftBtn.top, w, h: leftBtn.h, nearestIdx: nearest.idx };
}

/** Attach temporary window listeners to track a pointer drag until release/cancel. */
export function trackPointerDrag(
	onMove: (e: PointerEvent) => void,
	onEnd: (e: PointerEvent) => void
): () => void {
	const handleEnd = (e: PointerEvent) => {
		cleanup();
		onEnd(e);
	};
	const cleanup = () => {
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', handleEnd);
		window.removeEventListener('pointercancel', handleEnd);
	};
	window.addEventListener('pointermove', onMove, { passive: true });
	window.addEventListener('pointerup', handleEnd);
	window.addEventListener('pointercancel', handleEnd);
	return cleanup;
}

/**
 * Sticky elastic resistance curve for dragging past an edge or limit.
 * Preserves sign of `delta` while asymptotically approaching `maxStretch`.
 */
export function rubberBand(delta: number, maxStretch = 28, factor = 0.012): number {
	if (!Number.isFinite(delta) || delta === 0 || maxStretch <= 0 || factor <= 0) return 0;
	return Math.sign(delta) * maxStretch * (1 - Math.exp(-Math.abs(delta) * factor));
}

/**
 * Lock a pointer drag gesture to horizontal (`'x'`) or vertical (`'y'`)
 * once displacement passes `threshold` px; returns `null` while undecided.
 */
export function lockDragAxis(dx: number, dy: number, threshold = 6): 'x' | 'y' | null {
	const adx = Math.abs(dx);
	const ady = Math.abs(dy);
	if (adx < threshold && ady < threshold) return null;
	return adx >= ady ? 'x' : 'y';
}
