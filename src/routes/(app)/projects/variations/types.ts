import type { ExtractedPalette } from '#lib/imagePalette.ts';
import type { ShipStatusName } from '#lib/ships.ts';

export interface VariationProject {
	id: string;
	name: string;
	kind: 'software' | 'hardware';
	replacesWhat: string;
	description: string;
	hackatimeProject: string | null;
	trackedSeconds: number;
	latestStatus: ShipStatusName | null;
	ships: number;
	coverImage: string | null;
	repoUrl: string | null;
	demoUrl: string | null;
	missingChecks: string[];
	updatedLabel: string;
	paletteBottom?: ExtractedPalette | null;
	paletteRight?: ExtractedPalette | null;
}

export const SAMPLE_PROJECTS: VariationProject[] = [
	{
		id: 'sample-1',
		name: 'cleanfeed',
		kind: 'software',
		replacesWhat: 'algorithmic youtube homepages',
		description:
			'a calm rss + subscription reader that strips out shorts, engagement bait, and recommendation rabbit holes.',
		hackatimeProject: 'cleanfeed-app',
		trackedSeconds: 18420,
		latestStatus: 'approved',
		ships: 2,
		coverImage: '/photos/outernet-110.webp',
		repoUrl: 'https://github.com/example/cleanfeed',
		demoUrl: 'https://cleanfeed.example.org',
		missingChecks: [],
		updatedLabel: 'shipped 2d ago'
	},
	{
		id: 'sample-2',
		name: 'pocket-synth',
		kind: 'hardware',
		replacesWhat: 'subscription-locked midi controllers',
		description:
			'open-hardware rp2040 wavetable synth with mechanical switches, usb-c midi, and zero companion-app bloat.',
		hackatimeProject: 'pocket-synth-fw',
		trackedSeconds: 32700,
		latestStatus: 'pending',
		ships: 1,
		coverImage: '/photos/outernet-45.webp',
		repoUrl: 'https://github.com/example/pocket-synth',
		demoUrl: null,
		missingChecks: [],
		updatedLabel: 'in review · 5h ago'
	},
	{
		id: 'sample-3',
		name: 'bill-splitter',
		kind: 'software',
		replacesWhat: 'ad-riddled splitwise clones',
		description:
			'local-first trip expense ledger with one-link static exports and zero account walls.',
		hackatimeProject: 'bill-splitter',
		trackedSeconds: 9150,
		latestStatus: null,
		ships: 0,
		coverImage: '/photos/outernet-50.webp',
		repoUrl: 'https://github.com/example/bill-splitter',
		demoUrl: null,
		missingChecks: ['what got worse, with a link'],
		updatedLabel: 'edited today'
	},
	{
		id: 'sample-4',
		name: 'eink-bus-stop',
		kind: 'hardware',
		replacesWhat: 'broken transit apps with popup ads',
		description:
			'solar e-paper desk display showing live neighborhood bus arrivals over local gtfs feeds.',
		hackatimeProject: null,
		trackedSeconds: 0,
		latestStatus: 'rejected',
		ships: 1,
		coverImage: '/photos/outernet-65.webp',
		repoUrl: 'https://github.com/example/eink-bus-stop',
		demoUrl: 'https://bus.example.org',
		missingChecks: ['what it replaces'],
		updatedLabel: 'sent back 1d ago'
	},
	{
		id: 'sample-5',
		name: 'plain-notes',
		kind: 'software',
		replacesWhat: 'cloud-locked notion workspaces',
		description:
			'fast markdown notebook that stores plain .md files in a folder you own, with instant local search.',
		hackatimeProject: 'plain-notes',
		trackedSeconds: 14600,
		latestStatus: null,
		ships: 0,
		coverImage: '/photos/outernet-2.webp',
		repoUrl: null,
		demoUrl: null,
		missingChecks: ['the repo', 'what got worse, with a link'],
		updatedLabel: 'draft · 3d ago'
	},
	{
		id: 'sample-6',
		name: 'dumb-thermostat',
		kind: 'hardware',
		replacesWhat: 'telemetry-harvesting smart thermostats',
		description:
			'rotary-encoder wall thermostat running locally on esp32 with physical schedule switches.',
		hackatimeProject: 'dumb-thermostat',
		trackedSeconds: 24300,
		latestStatus: 'approved',
		ships: 1,
		coverImage: '/photos/outernet-72.webp',
		repoUrl: 'https://github.com/example/dumb-thermostat',
		demoUrl: null,
		missingChecks: [],
		updatedLabel: 'shipped 6d ago'
	}
];

export const TOTAL_SHIP_CHECKS = 5;

export function readinessRatio(project: VariationProject): number {
	const done = Math.max(0, TOTAL_SHIP_CHECKS - project.missingChecks.length);
	return done / TOTAL_SHIP_CHECKS;
}
