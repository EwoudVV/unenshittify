/**
 * light unless someone picks dark or auto. auto follows the device. it's a new name on purpose:
 * the old 'system' got saved for everyone who opened settings, so 'system' now reads as light
 */
export type SiteTheme = 'light' | 'dark' | 'auto';
export type BgPreset = 'pink-tile' | 'mint-tile' | 'plum-grid' | 'custom';

export interface A11yPrefs {
	reduceAnimations: boolean;
	disableWiggle: boolean;
	dyslexicFont: boolean;
	compactSidebar: boolean;
	theme: SiteTheme;
	bgPreset: BgPreset;
	customBgUrl: string;
}

const STORAGE_KEY = 'ue_a11y_prefs_v1';

export const DEFAULT_A11Y_PREFS: A11yPrefs = {
	reduceAnimations: false,
	disableWiggle: false,
	dyslexicFont: false,
	compactSidebar: false,
	theme: 'light',
	bgPreset: 'pink-tile',
	customBgUrl: ''
};

export function resolveEffectiveTheme(theme: SiteTheme): 'light' | 'dark' {
	if (theme === 'dark') return 'dark';
	if (
		theme === 'auto' &&
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function'
	) {
		return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	}
	return 'light';
}

export function loadA11yPrefs(): A11yPrefs {
	if (typeof localStorage === 'undefined') return { ...DEFAULT_A11Y_PREFS };
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return { ...DEFAULT_A11Y_PREFS };
		const parsed = JSON.parse(raw) as Partial<A11yPrefs>;
		return {
			reduceAnimations: Boolean(parsed.reduceAnimations),
			disableWiggle: Boolean(parsed.disableWiggle),
			dyslexicFont: Boolean(parsed.dyslexicFont),
			compactSidebar: Boolean(parsed.compactSidebar),
			// older saves can say 'system', which now means light
			theme: parsed.theme === 'dark' || parsed.theme === 'auto' ? parsed.theme : 'light',
			bgPreset:
				parsed.bgPreset === 'mint-tile' ||
				parsed.bgPreset === 'plum-grid' ||
				parsed.bgPreset === 'custom'
					? parsed.bgPreset
					: 'pink-tile',
			customBgUrl: typeof parsed.customBgUrl === 'string' ? parsed.customBgUrl : ''
		};
	} catch {
		return { ...DEFAULT_A11Y_PREFS };
	}
}

export function saveA11yPrefs(prefs: A11yPrefs): void {
	if (typeof localStorage !== 'undefined') {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
		} catch {
			// Ignore storage quota errors.
		}
	}
	applyA11yPrefs(prefs);
}

function applyBackground(prefs: A11yPrefs, effectiveTheme: 'light' | 'dark') {
	const root = document.documentElement;
	root.style.backgroundColor = '';
	root.style.backgroundImage = '';
	root.style.backgroundSize = '';
	root.style.backgroundPosition = '';
	root.style.backgroundAttachment = '';
	root.style.color = effectiveTheme === 'dark' ? '#f5ecff' : '';

	if (prefs.bgPreset === 'mint-tile') {
		root.style.backgroundColor = '#cdebd6';
		root.style.backgroundImage =
			'linear-gradient(90deg, rgba(255,245,237,0.55) 0 1px, transparent 1px 63px, rgba(255,245,237,0.55) 63px), linear-gradient(rgba(255,245,237,0.55) 0 1px, transparent 1px 63px, rgba(255,245,237,0.55) 63px)';
	} else if (
		prefs.bgPreset === 'plum-grid' ||
		(effectiveTheme === 'dark' && prefs.bgPreset === 'pink-tile')
	) {
		root.style.backgroundColor = '#1e0a3c';
		root.style.backgroundImage =
			'linear-gradient(90deg, rgba(255,191,234,0.12) 0 1px, transparent 1px 63px, rgba(255,191,234,0.12) 63px), linear-gradient(rgba(255,191,234,0.12) 0 1px, transparent 1px 63px, rgba(255,191,234,0.12) 63px)';
	} else if (prefs.bgPreset === 'custom' && prefs.customBgUrl.trim()) {
		const url = prefs.customBgUrl.trim();
		if (/^(https?:\/\/|\/|data:image\/)/i.test(url)) {
			const safe = url.replace(/"/g, '%22');
			root.style.backgroundColor = '#1e0a3c';
			root.style.backgroundImage = `url("${safe}")`;
			root.style.backgroundSize = 'cover';
			root.style.backgroundPosition = 'center';
			root.style.backgroundAttachment = 'fixed';
		}
	}
}

export function applyA11yPrefs(prefs: A11yPrefs): void {
	if (typeof document === 'undefined') return;
	const effectiveTheme = resolveEffectiveTheme(prefs.theme);
	const targets: Element[] = [
		document.documentElement,
		...Array.from(document.querySelectorAll('.ui-theme'))
	];

	for (const el of targets) {
		if (prefs.reduceAnimations) el.setAttribute('data-ui-motion', 'reduced');
		else el.removeAttribute('data-ui-motion');

		if (prefs.disableWiggle) el.setAttribute('data-ui-wobble', 'off');
		else el.removeAttribute('data-ui-wobble');

		if (prefs.dyslexicFont) {
			el.setAttribute('data-ui-dyslexic', 'true');
			el.setAttribute('data-ui-font', 'dyslexic');
		} else {
			el.removeAttribute('data-ui-dyslexic');
			el.removeAttribute('data-ui-font');
		}

		if (prefs.compactSidebar) el.setAttribute('data-ui-sidebar', 'compact');
		else el.removeAttribute('data-ui-sidebar');

		if (effectiveTheme === 'dark') el.setAttribute('data-ui-mode', 'dark');
		else el.removeAttribute('data-ui-mode');
	}

	applyBackground(prefs, effectiveTheme);
}
