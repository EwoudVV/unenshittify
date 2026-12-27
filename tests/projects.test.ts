import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({
	DATABASE_URL: 'postgres://test',
	INITIAL_STAFF_IDS: '',
	GITHUB_TOKEN: undefined
}));
const prisma = {
	project: { findMany: vi.fn(), updateMany: vi.fn() },
	$transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops))
};

vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => prisma }));

import {
	addLicenseUrl,
	missingForShip,
	parseForm,
	projectSchema,
	refreshTrackedSeconds,
	refreshTrackedSecondsLater,
	repoProblem,
	TRACKED_SECONDS_TTL_MS
} from '../src/lib/server/projects.ts';

function formOf(fields: Record<string, string>): FormData {
	const form = new FormData();
	for (const [key, value] of Object.entries(fields)) form.append(key, value);
	return form;
}

describe('starting a project', () => {
	it('only needs a name and software or hardware (alex: the rest can come later)', () => {
		const parsed = parseForm(projectSchema, formOf({ name: 'sims 4 /j', kind: 'software' }));
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.data).toEqual({
			name: 'sims 4 /j',
			kind: 'software',
			tier: null,
			hackatimeProject: null,
			replacesWhat: null,
			whatGotWorse: null,
			gotWorseLink: null,
			repoUrl: null,
			demoUrl: null,
			description: ''
		});
	});

	it('accepts an optional valid target tier and rejects invalid values', () => {
		const empty = parseForm(projectSchema, formOf({ name: 'x', kind: 'software', tier: '' }));
		expect(empty.ok && empty.data.tier).toBeNull();
		const valid = parseForm(projectSchema, formOf({ name: 'x', kind: 'hardware', tier: 'tier3' }));
		expect(valid.ok && valid.data.tier).toBe('tier3');
		// tier 4 only comes from an approved pitch
		const skipped = parseForm(
			projectSchema,
			formOf({ name: 'x', kind: 'software', tier: 'tier4' })
		);
		expect(!skipped.ok && skipped.errors.tier).toContain('pitch');
		const bad = parseForm(projectSchema, formOf({ name: 'x', kind: 'software', tier: 'tier9' }));
		expect(!bad.ok && bad.errors.tier).toBeTruthy();
	});

	it('still refuses a link thats not a link, when one is given', () => {
		const parsed = parseForm(
			projectSchema,
			formOf({
				name: 'x',
				kind: 'hardware',
				repoUrl: 'github.com/me/x',
				gotWorseLink: 'javascript:alert(1)'
			})
		);
		expect(!parsed.ok && Object.keys(parsed.errors).sort()).toEqual(['gotWorseLink', 'repoUrl']);
	});
});

describe('what shipping needs', () => {
	const done = {
		kind: 'software' as const,
		hackatimeProject: 'notes-app',
		coverImageUrl: 'https://cdn.example/cover.png',
		demoUrl: 'https://demo.example',
		journal: { _count: { entries: 1 } },
		replacesWhat: 'youtube',
		whatGotWorse: 'ads',
		gotWorseLink: 'https://example.com/a',
		repoUrl: 'https://github.com/me/x',
		description: 'an ad free client'
	};

	it('says nothing is missing for a complete project', () => {
		expect(missingForShip(done)).toEqual([]);
	});

	it('lists whats missing in plain words', () => {
		expect(missingForShip({ ...done, repoUrl: null, gotWorseLink: null, description: '' })).toEqual(
			['the repo', 'what got worse, with a link', 'what it does']
		);
	});

	it('needs a hackatime project and demo link for software, but not for hardware', () => {
		expect(missingForShip({ ...done, hackatimeProject: null, demoUrl: null })).toEqual([
			'the hackatime project',
			'a demo link'
		]);
		expect(
			missingForShip({ ...done, kind: 'hardware', hackatimeProject: null, demoUrl: null })
		).toEqual([]);
	});

	it('needs a cover image and at least one journal entry', () => {
		expect(
			missingForShip({ ...done, coverImageUrl: null, journal: { _count: { entries: 0 } } })
		).toEqual(['a cover image', 'a journal entry']);
	});
});

describe('the project demo link', () => {
	it('is optional, and has to be a real link when given', () => {
		const empty = parseForm(projectSchema, formOf({ name: 'x', kind: 'software', demoUrl: '' }));
		expect(empty.ok && empty.data.demoUrl).toBeNull();
		const bad = parseForm(projectSchema, formOf({ name: 'x', kind: 'software', demoUrl: 'nope' }));
		expect(!bad.ok && bad.errors.demoUrl).toBeTruthy();
	});
});

describe('the repo check when shipping', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	/** github answering about a public repo, with or without a license */
	function github(license: { spdx_id: string } | null, defaultBranch = 'main') {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		return vi.spyOn(globalThis, 'fetch').mockImplementation(
			async () =>
				new Response(
					JSON.stringify({
						full_name: 'Example/notes-app',
						private: false,
						default_branch: defaultBranch,
						license
					})
				)
		);
	}

	it('links a repo without a license to githubs add a file page, set up for a license', async () => {
		github(null, 'trunk');
		expect(await repoProblem('https://github.com/example/notes-app')).toEqual({
			message: 'the repo needs an open source license first',
			addLicenseUrl: 'https://github.com/Example/notes-app/new/trunk?filename=LICENSE'
		});
	});

	it('lets a licensed repo through, and only links when its the license', async () => {
		github({ spdx_id: 'GPL-3.0' });
		expect(await repoProblem('https://github.com/example/notes-app')).toBeNull();
		vi.restoreAllMocks();
		vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('', { status: 404 }));
		expect(await repoProblem('https://github.com/example/gone')).toEqual({
			message: 'we cant find that repo on github. is it public?'
		});
	});

	it('keeps slashes in a branch name as part of the path', () => {
		expect(addLicenseUrl('Example/notes-app', 'dev/main')).toBe(
			'https://github.com/Example/notes-app/new/dev/main?filename=LICENSE'
		);
		expect(addLicenseUrl('Example/notes-app', 'ünï code')).toBe(
			'https://github.com/Example/notes-app/new/%C3%BCn%C3%AF%20code?filename=LICENSE'
		);
	});
});

describe('tracked time on projects', () => {
	const now = new Date('2026-12-08T12:00:00Z');

	afterEach(() => {
		vi.clearAllMocks();
	});

	it('updates every project from one hackatime lookup, and marks when', async () => {
		prisma.project.findMany.mockResolvedValue([
			{ id: 1, hackatimeProject: 'notes-app' },
			{ id: 2, hackatimeProject: 'scratch' }
		]);
		prisma.project.updateMany.mockImplementation(async (args: unknown) => args);
		const fetchFn = vi.fn(async (input: string | URL | Request) => {
			const url = new URL(String(input));
			expect(url.searchParams.get('projects')).toBe('notes-app,scratch');
			return new Response(
				JSON.stringify({
					projects: [
						{ name: 'notes-app', total_seconds: 7260 },
						{ name: 'scratch', total_seconds: 300 }
					]
				})
			);
		}) as unknown as typeof fetch;

		await refreshTrackedSeconds(7, 'U0123', { fetchFn, now });

		expect(prisma.project.updateMany).toHaveBeenCalledWith({
			where: { id: 1, userId: 7 },
			data: { trackedSeconds: 7260, trackedAt: now }
		});
		expect(prisma.project.updateMany).toHaveBeenCalledWith({
			where: { id: 2, userId: 7 },
			data: { trackedSeconds: 300, trackedAt: now }
		});
		// one request for all of their projects
		expect(fetchFn).toHaveBeenCalledTimes(1);
	});

	it('only asks about projects older than the cooldown', async () => {
		prisma.project.findMany.mockResolvedValue([]);
		const fetchFn = vi.fn() as unknown as typeof fetch;
		await refreshTrackedSeconds(7, 'U0123', { fetchFn, now });

		expect(prisma.project.findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: expect.objectContaining({
					userId: 7,
					OR: [
						{ trackedAt: null },
						{ trackedAt: { lt: new Date(now.getTime() - TRACKED_SECONDS_TTL_MS) } }
					]
				})
			})
		);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('does nothing without a hackatime or slack id', async () => {
		await refreshTrackedSeconds(7, null);
		expect(prisma.project.findMany).not.toHaveBeenCalled();
	});

	it('leaves the saved numbers alone when hackatime is down', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		prisma.project.findMany.mockResolvedValue([{ id: 1, hackatimeProject: 'notes-app' }]);
		const fetchFn = vi.fn(async () => new Response('', { status: 500 })) as unknown as typeof fetch;
		await refreshTrackedSeconds(7, 'U0123', { fetchFn, now });
		expect(prisma.project.updateMany).not.toHaveBeenCalled();
	});

	it('sets a project hackatime no longer knows back to 0', async () => {
		prisma.project.findMany.mockResolvedValue([{ id: 1, hackatimeProject: 'old-name' }]);
		prisma.project.updateMany.mockImplementation(async (args: unknown) => args);
		const fetchFn = vi.fn(
			async () => new Response(JSON.stringify({ projects: [] }))
		) as unknown as typeof fetch;
		await refreshTrackedSeconds(7, 'U0123', { fetchFn, now });
		expect(prisma.project.updateMany).toHaveBeenCalledWith({
			where: { id: 1, userId: 7 },
			data: { trackedSeconds: 0, trackedAt: now }
		});
	});

	it('asks hackatime once when a burst of page loads comes in', async () => {
		let release!: (value: Response) => void;
		const gate = new Promise<Response>((resolve) => (release = resolve));
		const fetchFn = vi.fn(() => gate) as unknown as typeof fetch;
		prisma.project.findMany.mockResolvedValue([{ id: 1, hackatimeProject: 'notes-app' }]);
		prisma.project.updateMany.mockImplementation(async (args: unknown) => args);

		refreshTrackedSecondsLater(7, 'U0123', { fetchFn, now });
		refreshTrackedSecondsLater(7, 'U0123', { fetchFn, now });
		release(
			new Response(JSON.stringify({ projects: [{ name: 'notes-app', total_seconds: 7200 }] }))
		);
		await vi.waitFor(() => expect(prisma.project.updateMany).toHaveBeenCalledTimes(1));

		expect(fetchFn).toHaveBeenCalledTimes(1);
	});
});
