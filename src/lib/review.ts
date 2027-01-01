/** the quick check from docs/submissions.md. all of it has to be true to pass a ship on */
export const QUICK_CHECKS = [
	{ key: 'readme', label: 'theres a readme that says what it is and how to use it' },
	{ key: 'repo', label: 'the repo is public with an open source license' },
	{ key: 'demo', label: 'the demo opens and follows hqs rule for its type' },
	{ key: 'screenshots', label: 'the screenshots are real pictures of it' },
	{ key: 'hours', label: 'hackatime or the journal is linked' }
] as const;

/** the tiers from docs section 8: rolls per approved hour and what fits */
export const TIERS = {
	1: {
		rate: 4.5,
		hint: 'a small experiment, like a script that gets your data out of a locked app'
	},
	2: { rate: 5, hint: 'smaller, like a browser extension that strips out the worse parts' },
	3: {
		rate: 6.5,
		hint: 'substantial, a few parts working together, like a client with its own backend'
	},
	4: { rate: 7.5, hint: 'very big, polished and complete. they should have pitched it first' }
} as const;

export type TierNumber = keyof typeof TIERS;

export function isTier(value: number): value is TierNumber {
	return value === 1 || value === 2 || value === 3 || value === 4;
}

/** approved hours times the tier rate, to the cent */
export function rollsFor(hours: number, tier: TierNumber): number {
	return Math.round(hours * TIERS[tier].rate * 100) / 100;
}

/** after this many days a waiting ship shows in red for reviewers. we dont promise makers a time */
export const LATE_DAYS = 3;

/** how long a ship has waited, in words */
export function waitedText(since: string | Date, now: Date = new Date()): string {
	const hours = Math.max(0, (now.getTime() - new Date(since).getTime()) / 3_600_000);
	if (hours < 1) return 'under an hour';
	if (hours < 24) return `${Math.floor(hours)} h`;
	const days = Math.floor(hours / 24);
	return days === 1 ? '1 day' : `${days} days`;
}

export function isLate(since: string | Date, now: Date = new Date()): boolean {
	return now.getTime() - new Date(since).getTime() > LATE_DAYS * 24 * 3_600_000;
}
