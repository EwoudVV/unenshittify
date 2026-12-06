// hand-drawn outlines, like the ones on httperry's mascot.
// an outline has 3 frames that take turns every 0.12s (the "boil" from wigglypaint).
// every frame is the same shape, with its points nudged a little differently.

/** how much of each outline's jitter gets used. 1 = the full wiggle, lower is calmer. one number for the whole site */
const CALM = 0.8;

export type TornEdge = 'top' | 'right' | 'bottom' | 'left';

export interface Shape {
	/** how far each point can get nudged, in px */
	jitter: number;
	/** how round the corners are, in px */
	radius: number;
	/** how tall a torn edge is, in px. 0 = a normal edge */
	tear: number;
	/** which edges are torn when tear > 0 (defaults to ['bottom']) */
	tearEdges?: readonly TornEdge[];
	/** optional y-coordinate for left & right semicircular receipt perforation notches */
	notchY?: number;
	/** optional array of y-coordinates for multiple side perforation notches */
	notchYs?: readonly number[];
	/** radius of side notches in px (defaults to 7) */
	notchRadius?: number;
}

type Point = [x: number, y: number];

/** seeded random numbers (mulberry32): the same seed always gives the same numbers */
function random(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** points about 40px apart from a to b, both ends included */
function along(a: Point, b: Point): Point[] {
	const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
	if (length < 1) return [];
	const n = Math.max(1, Math.round(length / 40));
	return Array.from({ length: n + 1 }, (_, i): Point => [
		a[0] + ((b[0] - a[0]) * i) / n,
		a[1] + ((b[1] - a[1]) * i) / n
	]);
}

/** the bottom of a torn sheet: a zigzag from right to left, with teeth 10 to 34px wide */
function torn(width: number, height: number, tear: number, rand: () => number): Point[] {
	const points: Point[] = [];
	for (let x = width, tip = false; x > 0; x -= 10 + rand() * 24, tip = !tip) {
		points.push([x, height - tear * (tip ? rand() * 0.2 : 0.5 + rand() * 0.5)]);
	}
	points.push([0, height - tear * (0.5 + rand() * 0.5)]);
	return points;
}

/** interior points ~40px apart strictly between a and b */
function between(a: Point, b: Point): Point[] {
	const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
	if (length < 24) return [];
	const n = Math.max(2, Math.round(length / 40));
	return Array.from({ length: n - 1 }, (_, i): Point => {
		const t = (i + 1) / n;
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
	});
}

/** Generate organic deckled paper tear points from `start` to `end`, displaced inward along `(nx, ny)`. */
function tornEdgePoints(
	start: Point,
	end: Point,
	nx: number,
	ny: number,
	tear: number,
	rand: () => number
): Point[] {
	const dx = end[0] - start[0];
	const dy = end[1] - start[1];
	const len = Math.hypot(dx, dy);
	if (len <= 0) return [start];
	const tx = dx / len;
	const ty = dy / len;
	const points: Point[] = [];
	const minStep = 5 + Math.min(6, tear * 0.2);
	const spanStep = 6 + Math.min(18, tear * 0.65);
	let drift = 0.42 + rand() * 0.25;
	for (let s = 0, i = 0; s < len; s += minStep + rand() * spanStep, i++) {
		drift = Math.max(0.24, Math.min(0.84, drift + (rand() - 0.5) * 0.28));
		const jag = i % 2 === 0 ? rand() * 0.3 : -rand() * 0.24;
		const d = tear * Math.max(0.08, Math.min(1, drift + jag));
		points.push([start[0] + tx * s + nx * d, start[1] + ty * s + ny * d]);
	}
	const endDepth = tear * Math.max(0.2, Math.min(0.85, drift + (rand() - 0.5) * 0.2));
	points.push([end[0] + nx * endDepth, end[1] + ny * endDepth]);
	return points;
}

const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const xy = ([x, y]: Point) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;

function legacyOutline(width: number, height: number, seed: number, frame: number, shape: Shape) {
	const { jitter, radius, tear } = shape;
	const w = width;
	const h = height;
	const d = Math.min(radius * 2, w / 2, h / 2);

	const points: { at: Point; sharp: boolean }[] = [];
	const add = (list: Point[], sharp = false) => list.forEach((at) => points.push({ at, sharp }));
	add([[0, 0]]);
	add(along([d, 0], [w - d, 0]));
	add([[w, 0]]);
	if (tear) {
		add(along([w, d], [w, h - tear]));
		add(torn(w, h, tear, random(seed)), true);
		add(along([0, h - tear], [0, d]));
	} else {
		add(along([w, d], [w, h - d]));
		add([[w, h]]);
		add(along([w - d, h], [d, h]));
		add([[0, h]]);
		add(along([0, h - d], [0, d]));
	}

	const rand = random(seed + 7919 * (frame + 1));
	const nudge = () => (rand() * 2 - 1) * jitter * CALM;
	const moved = points.map(({ at: [x, y], sharp }) => ({
		at: [x + nudge(), y + nudge()] as Point,
		sharp
	}));

	let path = `M${xy(mid(moved[moved.length - 1].at, moved[0].at))}`;
	moved.forEach(({ at, sharp }, i) => {
		const next = mid(at, moved[(i + 1) % moved.length].at);
		path += sharp ? `L${xy(at)}L${xy(next)}` : `Q${xy(at)} ${xy(next)}`;
	});
	return path + 'Z';
}

/** the svg path for one frame of an outline around a width × height box */
export function outline(width: number, height: number, seed: number, frame: number, shape: Shape) {
	if (
		!shape.tearEdges &&
		typeof shape.notchY !== 'number' &&
		(!shape.notchYs || shape.notchYs.length === 0)
	) {
		return legacyOutline(width, height, seed, frame, shape);
	}

	const { jitter, radius, tear } = shape;
	const w = width;
	const h = height;
	const r = Math.max(0, Math.min(radius, w / 2, h / 2));
	const edges = new Set<TornEdge>(
		tear > 0 ? (shape.tearEdges && shape.tearEdges.length > 0 ? shape.tearEdges : ['bottom']) : []
	);

	const rand = random(seed + 7919 * (frame + 1));
	const tearRand = random(seed);
	const nudge = (): number => (jitter ? (rand() * 2 - 1) * jitter * CALM : 0);
	const j = ([x, y]: Point): Point => [x + nudge(), y + nudge()];

	const traceEdge = (start: Point, end: Point): string => {
		const mids = between(start, end).map(j);
		if (mids.length === 0) return `L${xy(end)}`;
		let d = '';
		for (let i = 0; i < mids.length; i++) {
			const target = i + 1 < mids.length ? mid(mids[i], mids[i + 1]) : end;
			d += `Q${xy(mids[i])} ${xy(target)}`;
		}
		return d;
	};

	const roundTL = r > 0 && !edges.has('left') && !edges.has('top');
	const roundTR = r > 0 && !edges.has('top') && !edges.has('right');
	const roundBR = r > 0 && !edges.has('right') && !edges.has('bottom');
	const roundBL = r > 0 && !edges.has('bottom') && !edges.has('left');

	const margin = tear * 0.4;
	const topRawStart: Point = [edges.has('left') ? margin : 0, 0];
	const topRawEnd: Point = [w - (edges.has('right') ? margin : 0), 0];
	const rightRawStart: Point = [w, edges.has('top') ? margin : 0];
	const rightRawEnd: Point = [w, h - (edges.has('bottom') ? margin : 0)];
	const bottomRawStart: Point = [w - (edges.has('right') ? margin : 0), h];
	const bottomRawEnd: Point = [edges.has('left') ? margin : 0, h];
	const leftRawStart: Point = [0, h - (edges.has('bottom') ? margin : 0)];
	const leftRawEnd: Point = [0, edges.has('top') ? margin : 0];

	const topPts = edges.has('top')
		? tornEdgePoints(topRawStart, topRawEnd, 0, 1, tear, tearRand).map(j)
		: null;
	const rightPts = edges.has('right')
		? tornEdgePoints(rightRawStart, rightRawEnd, -1, 0, tear, tearRand).map(j)
		: null;
	const bottomPts = edges.has('bottom')
		? tornEdgePoints(bottomRawStart, bottomRawEnd, 0, -1, tear, tearRand).map(j)
		: null;
	const leftPts = edges.has('left')
		? tornEdgePoints(leftRawStart, leftRawEnd, 1, 0, tear, tearRand).map(j)
		: null;

	const tlAfter: Point = topPts
		? topPts[0]
		: roundTL
			? j([r, 0])
			: leftPts
				? leftPts[leftPts.length - 1]
				: [0, 0];
	const trBefore: Point = topPts
		? topPts[topPts.length - 1]
		: roundTR
			? j([w - r, 0])
			: rightPts
				? rightPts[0]
				: [w, 0];
	const trAfter: Point = rightPts
		? rightPts[0]
		: roundTR
			? j([w, r])
			: topPts
				? topPts[topPts.length - 1]
				: [w, 0];
	const brBefore: Point = rightPts
		? rightPts[rightPts.length - 1]
		: roundBR
			? j([w, h - r])
			: bottomPts
				? bottomPts[0]
				: [w, h];
	const brAfter: Point = bottomPts
		? bottomPts[0]
		: roundBR
			? j([w - r, h])
			: rightPts
				? rightPts[rightPts.length - 1]
				: [w, h];
	const blBefore: Point = bottomPts
		? bottomPts[bottomPts.length - 1]
		: roundBL
			? j([r, h])
			: leftPts
				? leftPts[0]
				: [0, h];
	const blAfter: Point = leftPts
		? leftPts[0]
		: roundBL
			? j([0, h - r])
			: bottomPts
				? bottomPts[bottomPts.length - 1]
				: [0, h];
	const tlBefore: Point = leftPts
		? leftPts[leftPts.length - 1]
		: roundTL
			? j([0, r])
			: topPts
				? topPts[0]
				: [0, 0];

	const nr = Math.max(4, shape.notchRadius ?? 7);
	const minNotchY = Math.max(trAfter[1], tlBefore[1], r) + nr + 4;
	const maxNotchY = Math.min(brBefore[1], blAfter[1], h - r) - nr - 4;
	const rawNotchYs = shape.notchYs
		? shape.notchYs
		: typeof shape.notchY === 'number'
			? [shape.notchY]
			: [];
	const validNotches: number[] = [];
	for (const y of [...rawNotchYs].sort((a, b) => a - b)) {
		if (!Number.isFinite(y) || y <= minNotchY || y >= maxNotchY) continue;
		const prev = validNotches[validNotches.length - 1];
		if (prev === undefined || y - prev >= nr * 2 + 4) {
			validNotches.push(y);
		}
	}
	const canNotchRight = !rightPts && validNotches.length > 0;
	const canNotchLeft = !leftPts && validNotches.length > 0;

	const drawEdge = (pts: Point[] | null, start: Point, end: Point) =>
		pts
			? pts
					.slice(1)
					.map((p) => `L${xy(p)}`)
					.join('')
			: traceEdge(start, end);

	let path = `M${xy(tlAfter)}`;
	path += drawEdge(topPts, tlAfter, trBefore);

	if (roundTR) path += `Q${xy(j([w, 0]))} ${xy(trAfter)}`;
	else if (edges.has('top') && edges.has('right')) path += `L${xy(trAfter)}`;
	if (canNotchRight) {
		let cur = trAfter;
		for (const ny of validNotches) {
			const topN: Point = [w, ny - nr];
			const botN: Point = [w, ny + nr];
			path += traceEdge(cur, topN) + `A${nr} ${nr} 0 0 0 ${xy(botN)}`;
			cur = botN;
		}
		path += traceEdge(cur, brBefore);
	} else {
		path += drawEdge(rightPts, trAfter, brBefore);
	}

	if (roundBR) path += `Q${xy(j([w, h]))} ${xy(brAfter)}`;
	else if (edges.has('right') && edges.has('bottom')) path += `L${xy(brAfter)}`;
	path += drawEdge(bottomPts, brAfter, blBefore);

	if (roundBL) path += `Q${xy(j([0, h]))} ${xy(blAfter)}`;
	else if (edges.has('bottom') && edges.has('left')) path += `L${xy(blAfter)}`;
	if (canNotchLeft) {
		let cur = blAfter;
		for (let i = validNotches.length - 1; i >= 0; i--) {
			const ny = validNotches[i];
			const botN: Point = [0, ny + nr];
			const topN: Point = [0, ny - nr];
			path += traceEdge(cur, botN) + `A${nr} ${nr} 0 0 0 ${xy(topN)}`;
			cur = topN;
		}
		path += traceEdge(cur, tlBefore);
	} else {
		path += drawEdge(leftPts, blAfter, tlBefore);
	}

	if (roundTL) path += `Q${xy(j([0, 0]))} ${xy(tlAfter)}`;

	return path + 'Z';
}
