const FOCUSABLE_SELECTOR = [
	'a[href]',
	'area[href]',
	'button:not([disabled])',
	'input:not([disabled]):not([type="hidden"])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'iframe',
	'[tabindex]:not([tabindex="-1"])',
	'[contenteditable="true"]'
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
	return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
		if (el.hasAttribute('hidden')) return false;
		const style = getComputedStyle(el);
		return style.display !== 'none' && style.visibility !== 'hidden';
	});
}

/**
 * Svelte action for modal overlays (`Dialog`, `Drawer`):
 * - Moves keyboard focus inside `node` on mount
 * - Traps `Tab` / `Shift+Tab` within `node`
 * - Restores focus to the previously focused element on unmount
 */
export function focusTrap(node: HTMLElement) {
	const previousActive =
		typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
			? document.activeElement
			: null;

	const frame = requestAnimationFrame(() => {
		if (!node.isConnected) return;
		if (!node.contains(document.activeElement)) {
			const focusables = getFocusableElements(node);
			(focusables[0] ?? node).focus();
		}
	});

	function onKeyDown(e: KeyboardEvent) {
		if (e.key !== 'Tab') return;
		const focusables = getFocusableElements(node);
		if (focusables.length === 0) {
			e.preventDefault();
			node.focus();
			return;
		}
		const first = focusables[0];
		const last = focusables[focusables.length - 1];
		const active = document.activeElement;

		if (e.shiftKey) {
			if (active === first || active === node || !node.contains(active)) {
				e.preventDefault();
				last.focus();
			}
		} else if (active === last || !node.contains(active)) {
			e.preventDefault();
			first.focus();
		}
	}

	node.addEventListener('keydown', onKeyDown);

	return {
		destroy() {
			cancelAnimationFrame(frame);
			node.removeEventListener('keydown', onKeyDown);
			if (previousActive && previousActive.isConnected) {
				previousActive.focus();
			}
		}
	};
}
