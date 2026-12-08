import { Tween } from 'svelte/motion';
import { cubicInOut, linear } from 'svelte/easing';
import { untrack } from 'svelte';

export function prefersReducedMotion(): boolean {
	if (typeof window === 'undefined') return false;
	if (
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	) {
		return true;
	}
	return (
		typeof document !== 'undefined' && Boolean(document.querySelector('[data-ui-motion="reduced"]'))
	);
}

export function motionMs(ms: number): number {
	return typeof window === 'undefined' || prefersReducedMotion() ? 0 : ms;
}

/**
 * Smoothly interpolates numeric progress values (such as 0..100 jumps) with cubic
 * ease-in-out while keeping tiny auto-increment ticks flowing continuously.
 */
export function createSmoothedValue(
	getTarget: () => number,
	isAuto: () => boolean = () => false,
	getTickMs: () => number = () => 120
) {
	const tween = new Tween(getTarget(), {
		duration: 420,
		easing: cubicInOut
	});

	let lastTarget = getTarget();

	$effect(() => {
		const next = getTarget();
		if (next === lastTarget) return;
		const delta = Math.abs(next - lastTarget);
		lastTarget = next;

		const auto = untrack(() => isAuto());
		const tickMs = untrack(() => getTickMs());

		// Loop reset (e.g. 100 -> 0) gets a brisk ease; small auto ticks glide linearly at tick pace;
		// sudden jumps get a smooth cubicInOut transition.
		if (prefersReducedMotion()) {
			void tween.set(next, { duration: 0 });
		} else if (auto && delta <= 6) {
			void tween.set(next, { duration: Math.max(40, tickMs), easing: linear });
		} else {
			const dur = Math.min(620, Math.max(260, 220 + delta * 3.5));
			void tween.set(next, { duration: dur, easing: cubicInOut });
		}
	});

	return {
		get current() {
			return tween.current;
		}
	};
}
