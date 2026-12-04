// hand-drawn outlines, like the ones on httperry's mascot.
// an outline has 3 frames that take turns every 0.12s (the "boil" from wigglypaint).
// every frame is the same shape, with its points nudged a little differently.

/** how much of each outline's jitter gets used. 1 = the full wiggle, lower is calmer. one number for the whole site */
const CALM = 0.8;

export interface Shape {
	/** how far each point can get nudged, in px */
	jitter: number;
	/** how round the corners are, in px */
	radius: number;
	/** how tall a torn bottom edge is, in px. 0 = a normal edge */
	tear: number;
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

const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const xy = ([x, y]: Point) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;

/** the svg path for one frame of an outline around a width × height box */
export function outline(width: number, height: number, seed: number, frame: number, shape: Shape) {
	const { jitter, radius, tear } = shape;
	const w = width;
	const h = height;
	// the points next to a corner decide how round it gets, so they sit 2 × radius away from it
	const d = Math.min(radius * 2, w / 2, h / 2);

	// go around the box clockwise, starting top left
	const points: { at: Point; sharp: boolean }[] = [];
	const add = (list: Point[], sharp = false) => list.forEach((at) => points.push({ at, sharp }));
	add([[0, 0]]);
	add(along([d, 0], [w - d, 0]));
	add([[w, 0]]);
	if (tear) {
		add(along([w, d], [w, h - tear]));
		add(torn(w, h, tear, random(seed)), true); // same seed, so the teeth stay put in every frame
		add(along([0, h - tear], [0, d]));
	} else {
		add(along([w, d], [w, h - d]));
		add([[w, h]]);
		add(along([w - d, h], [d, h]));
		add([[0, h]]);
		add(along([0, h - d], [0, d]));
	}

	// nudge every point, differently in each frame
	const rand = random(seed + 7919 * (frame + 1));
	const nudge = () => (rand() * 2 - 1) * jitter * CALM;
	const moved = points.map(({ at: [x, y], sharp }) => ({
		at: [x + nudge(), y + nudge()] as Point,
		sharp
	}));

	// a smooth line through the middle of each pair of points, bending towards the points.
	// the torn teeth are sharp, so they get straight lines instead
	let path = `M${xy(mid(moved[moved.length - 1].at, moved[0].at))}`;
	moved.forEach(({ at, sharp }, i) => {
		const next = mid(at, moved[(i + 1) % moved.length].at);
		path += sharp ? `L${xy(at)}L${xy(next)}` : `Q${xy(at)} ${xy(next)}`;
	});
	return path + 'Z';
}
