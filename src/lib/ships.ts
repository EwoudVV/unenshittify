/** how each ship status reads to the person who shipped it, and which receipt stamp it gets */
export const SHIP_STATUS = {
	pending: { label: 'waiting for review', stamp: 'neutral' },
	approved: { label: 'approved', stamp: 'approved' },
	approved_with_hours_cut: { label: 'approved, some hours cut', stamp: 'approved' },
	sent_back: { label: 'sent back', stamp: 'changes' },
	rejected: { label: 'rejected', stamp: 'rejected' }
} as const;

export type ShipStatusName = keyof typeof SHIP_STATUS;

export function shipStatusLabel(status: string | null): string {
	if (!status) return 'not shipped yet';
	return status in SHIP_STATUS ? SHIP_STATUS[status as ShipStatusName].label : status;
}

/** the kit badge color for a ship status: waiting is pink, approved green, rejected red */
export function shipStatusBadge(
	status: string | null
): 'accent' | 'success' | 'danger' | 'neutral' {
	if (status === 'pending') return 'accent';
	if (status === 'approved' || status === 'approved_with_hours_cut') return 'success';
	if (status === 'rejected') return 'danger';
	return 'neutral';
}

/** rolls and hours with at most one decimal, like 62.5 */
export function formatAmount(value: number): string {
	return new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(value);
}

export function formatDate(iso: string): string {
	return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' })
		.format(new Date(iso))
		.toLowerCase();
}

/**
 * the ways to demo software, from docs section 5 (hq's rules). the key is saved on the ship
 * so reviewers know which rule to check
 */
export const DEMO_TYPES = {
	web: {
		label: 'web app',
		rule: 'a public link that stays up, not behind a login (or give a demo login in anything else)'
	},
	desktop: {
		label: 'desktop app',
		rule: 'a github release with an installer or executable, or a release on an app store or package manager'
	},
	cli: {
		label: 'command line tool',
		rule: 'a package (like on pypi, crates.io or npm), or an executable in a release'
	},
	extension: { label: 'browser extension', rule: 'published on the chrome or firefox store' },
	mobile: {
		label: 'mobile app',
		rule: 'a store or test release, or a signed apk with install steps. a video only if none of those work'
	},
	selfhosted: { label: 'self hosted app', rule: 'a one command install, or a public demo' },
	firmware: {
		label: 'custom firmware',
		rule: 'a release with the firmware and how to flash it, plus a video of it working on the device'
	}
} as const;

export type DemoType = keyof typeof DEMO_TYPES;

/** Infers the most likely software demo type from a demo or repository URL, defaulting to 'web'. */
export function inferDemoType(demoUrl: string | null | undefined, repoUrl?: string | null): DemoType {
	const raw = (demoUrl || repoUrl || '').trim().toLowerCase();
	if (!raw) return 'web';
	if (/chromewebstore\.google\.com|chrome\.google\.com\/webstore|addons\.mozilla\.org/.test(raw)) {
		return 'extension';
	}
	if (/npmjs\.com|pypi\.org|crates\.io|rubygems\.org|pkg\.go\.dev/.test(raw)) {
		return 'cli';
	}
	if (/play\.google\.com|apps\.apple\.com|testflight\.apple\.com|\.apk(\?|$)/.test(raw)) {
		return 'mobile';
	}
	if (/github\.com\/[^/]+\/[^/]+\/releases/.test(raw)) {
		return 'desktop';
	}
	return 'web';
}

/** most screenshots one ship can have */
export const MAX_SCREENSHOTS = 6;

/** each screenshot has to be under this. the ship form checks it before sending, the server again */
export const MAX_SCREENSHOT_BYTES = 8 * 1024 * 1024;
