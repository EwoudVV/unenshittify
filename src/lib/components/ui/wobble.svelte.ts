import { prefersReducedMotion } from './motion.svelte.ts';

export type WobbleMode = boolean | 'off' | 'interact' | 'always';

/**
 * Shared wobble state for UI controls.
 * - `false` / `'off'`: static crisp outline
 * - `'interact'`: wobbles only while pressed or during brief keystroke bursts
 * - `true` / `'always'`: continuous restrained wobble
 */
export function createWobbleState(getMode: () => WobbleMode) {
	let pressing = $state(false);
	let typing = $state(false);
	let keyTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (!pressing) return;
		const stop = () => {
			pressing = false;
		};
		window.addEventListener('pointerup', stop);
		window.addEventListener('pointercancel', stop);
		window.addEventListener('blur', stop);
		return () => {
			window.removeEventListener('pointerup', stop);
			window.removeEventListener('pointercancel', stop);
			window.removeEventListener('blur', stop);
		};
	});

	$effect(() => {
		return () => {
			if (keyTimer) clearTimeout(keyTimer);
		};
	});

	function onpointerdown() {
		if (getMode() === 'interact') pressing = true;
	}

	function onkeydown(holdKey = false) {
		if (getMode() !== 'interact') return;
		if (holdKey) {
			pressing = true;
		} else {
			typing = true;
			if (keyTimer) clearTimeout(keyTimer);
			keyTimer = setTimeout(() => {
				typing = false;
			}, 260);
		}
	}

	function onkeyup() {
		pressing = false;
	}

	return {
		get active() {
			if (prefersReducedMotion()) return false;
			const mode = getMode();
			if (mode === true || mode === 'always') return true;
			if (mode === 'interact') return pressing || typing;
			return false;
		},
		onpointerdown,
		onkeydown,
		onkeyup
	};
}
