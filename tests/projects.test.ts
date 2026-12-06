import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));

import { missingForShip, parseForm, projectSchema } from '../src/lib/server/projects.ts';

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
			replacesWhat: null,
			whatGotWorse: null,
			gotWorseLink: null,
			repoUrl: null,
			demoUrl: null,
			description: ''
		});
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
});

describe('the project demo link', () => {
	it('is optional, and has to be a real link when given', () => {
		const empty = parseForm(projectSchema, formOf({ name: 'x', kind: 'software', demoUrl: '' }));
		expect(empty.ok && empty.data.demoUrl).toBeNull();
		const bad = parseForm(projectSchema, formOf({ name: 'x', kind: 'software', demoUrl: 'nope' }));
		expect(!bad.ok && bad.errors.demoUrl).toBeTruthy();
	});
});
