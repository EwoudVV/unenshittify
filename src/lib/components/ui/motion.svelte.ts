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

export const rollNavState: { pendingSheetHeight: number | null } = {
	pendingSheetHeight: null
};

/**
 * Smoothly animates a container's height from `fromHeight` to `contentEl.offsetHeight`,
 * forcing a synchronous reflow so CSS height transitions never collapse into a single frame.
 */
export function animateElementHeight(
	container: HTMLElement,
	contentEl: HTMLElement,
	fromHeight: number,
	onSettle: () => void,
	durationMs = 420
): () => void {
	let settled = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let ro: ResizeObserver | null = null;
	let lastTarget = 0;

	const finish = () => {
		if (settled) return;
		settled = true;
		if (timer) clearTimeout(timer);
		ro?.disconnect();
		container.removeEventListener('transitionend', onTransitionEnd);
		container.style.height = '';
		container.style.transition = '';
		onSettle();
	};

	const onTransitionEnd = (e: TransitionEvent) => {
		if (e.target === container && e.propertyName === 'height') {
			finish();
		}
	};
	container.addEventListener('transitionend', onTransitionEnd);

	const initialTarget = Math.ceil(contentEl.offsetHeight);
	if (initialTarget <= 0 || Math.abs(initialTarget - fromHeight) < 2) {
		finish();
		return () => {};
	}

	lastTarget = initialTarget;
	container.style.transition = 'none';
	container.style.height = `${fromHeight}px`;
	void container.offsetHeight;
	container.style.transition = `height ${durationMs}ms cubic-bezier(0.45, 0, 0.55, 1)`;
	container.style.height = `${initialTarget}px`;
	timer = setTimeout(finish, durationMs + 100);

	if (typeof ResizeObserver !== 'undefined') {
		ro = new ResizeObserver(() => {
			if (settled) return;
			const next = Math.ceil(contentEl.offsetHeight);
			if (next > 0 && Math.abs(next - lastTarget) >= 2) {
				lastTarget = next;
				container.style.height = `${next}px`;
				if (timer) clearTimeout(timer);
				timer = setTimeout(finish, durationMs + 100);
			}
		});
		ro.observe(contentEl);
	}

	return () => {
		settled = true;
		if (timer) clearTimeout(timer);
		ro?.disconnect();
		container.removeEventListener('transitionend', onTransitionEnd);
		container.style.height = '';
		container.style.transition = '';
		onSettle();
	};
}

/**
 * Watches an inner content element with a ResizeObserver and smoothly slides the outer wrapper's
 * height whenever content is added, removed, or toggled (e.g. BOM rows or tab panels), matching
 * the toilet paper roll transition. Respects reduced motion and skips initial mount.
 */
export function observeSmoothHeight(
	container: HTMLElement,
	contentEl: HTMLElement,
	durationMs = 280
): () => void {
	if (typeof ResizeObserver === 'undefined') return () => {};
	let lastHeight = Math.ceil(contentEl.offsetHeight);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let animating = false;

	const finish = () => {
		if (!animating) return;
		animating = false;
		if (timer) {
			clearTimeout(timer);
			timer = undefined;
		}
		container.style.height = '';
		container.style.transition = '';
		container.style.overflow = '';
		lastHeight = Math.ceil(contentEl.offsetHeight);
	};

	const onTransitionEnd = (e: TransitionEvent) => {
		if (e.target === container && e.propertyName === 'height') {
			finish();
		}
	};
	container.addEventListener('transitionend', onTransitionEnd);

	const ro = new ResizeObserver(() => {
		const dur = motionMs(durationMs);
		const next = Math.ceil(contentEl.offsetHeight);
		if (next <= 0 || dur <= 0) {
			lastHeight = next;
			return;
		}
		if (container.closest('.roll-main.is-rolling')) {
			finish();
			lastHeight = next;
			return;
		}
		if (lastHeight <= 0) {
			lastHeight = next;
			return;
		}
		if (Math.abs(next - lastHeight) < 4) {
			if (!animating) lastHeight = next;
			return;
		}

		const from = animating ? Math.ceil(container.offsetHeight) : lastHeight;
		lastHeight = next;
		animating = true;
		container.style.overflow = 'hidden';
		container.style.transition = 'none';
		container.style.height = `${from}px`;
		void container.offsetHeight;
		container.style.transition = `height ${dur}ms cubic-bezier(0.45, 0, 0.55, 1)`;
		container.style.height = `${next}px`;
		if (timer) clearTimeout(timer);
		timer = setTimeout(finish, dur + 100);
	});

	ro.observe(contentEl);

	return () => {
		ro.disconnect();
		container.removeEventListener('transitionend', onTransitionEnd);
		if (timer) clearTimeout(timer);
		container.style.height = '';
		container.style.transition = '';
		container.style.overflow = '';
	};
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
