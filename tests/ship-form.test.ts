import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));

import { parseForm, projectSchema } from '../src/lib/server/projects.ts';
import { parseShipForm } from '../src/lib/server/ships.ts';

function formOf(fields: Record<string, string | string[]>): FormData {
	const form = new FormData();
	for (const [key, value] of Object.entries(fields)) {
		for (const v of Array.isArray(value) ? value : [value]) form.append(key, v);
	}
	return form;
}

const now = new Date('2026-12-06T12:00:00Z');

describe('add a project', () => {
	const good = {
		name: 'tubeless',
		kind: 'software',
		replacesWhat: 'youtube',
		whatGotWorse: 'ad blockers get blocked',
		gotWorseLink: 'https://techcrunch.com/x',
		repoUrl: 'https://github.com/kid/tubeless',
		description: 'an ad free youtube client'
	};

	it('takes a full project', () => {
		const parsed = parseForm(projectSchema, formOf(good));
		expect(parsed.ok).toBe(true);
	});

	it('says what is wrong, field by field, and keeps what they typed', () => {
		const parsed = parseForm(
			projectSchema,
			formOf({ ...good, name: '  ', kind: 'jewelry', repoUrl: 'javascript:alert(1)' })
		);
		expect(parsed.ok).toBe(false);
		if (parsed.ok) return;
		expect(parsed.errors.name).toBe('give it a name');
		expect(parsed.errors.kind).toBe('pick software or hardware');
		expect(parsed.errors.repoUrl).toBeTruthy();
		expect(parsed.values.description).toBe(good.description);
	});
});

describe('ship form, software', () => {
	const good = {
		demoType: 'web',
		demoUrl: 'https://tubeless.example',
		hackatime: ['tubeless', 'tubeless-api'],
		makerNotes: 'demo login: test / test'
	};

	it('takes a full ship, with hackatime projects from the boxes and the typed field', () => {
		const parsed = parseShipForm(formOf({ ...good, hackatimeTyped: 'tubeless, extra-one' }), {
			kind: 'software',
			needsPersonal: false,
			now
		});
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.data.demoType).toBe('web');
		expect(parsed.data.hackatimeProjects).toEqual(['tubeless', 'tubeless-api', 'extra-one']);
		expect(parsed.data.usedAi).toBe(false);
		expect(parsed.data.aiUsageDetails).toBeNull();
		expect(parsed.data.personal).toBeNull();
	});

	it('needs a demo type, a real link and a hackatime project', () => {
		const parsed = parseShipForm(formOf({ demoType: 'video', demoUrl: 'not a link' }), {
			kind: 'software',
			needsPersonal: false,
			now
		});
		expect(parsed.ok).toBe(false);
		if (parsed.ok) return;
		expect(Object.keys(parsed.errors).sort()).toEqual(['demoType', 'demoUrl', 'hackatime']);
		expect(parsed.errors.hackatime).toBe('pick the hackatime project you worked in');
	});

	it('doesnt say hackatime when kairos lists the projects', () => {
		const parsed = parseShipForm(formOf({ demoType: 'web', demoUrl: good.demoUrl }), {
			kind: 'software',
			needsPersonal: false,
			now,
			hoursSource: 'kairos'
		});
		expect(!parsed.ok && parsed.errors.hackatime).toBe('pick the project you worked in');
	});

	it('asks what ai was used for once the box is ticked', () => {
		const parsed = parseShipForm(formOf({ ...good, usedAi: 'on' }), {
			kind: 'software',
			needsPersonal: false,
			now
		});
		expect(!parsed.ok && parsed.errors.aiUsageDetails).toBe('say what you used ai for');
		const fixed = parseShipForm(
			formOf({ ...good, usedAi: 'on', aiUsageDetails: 'autocomplete for css' }),
			{ kind: 'software', needsPersonal: false, now }
		);
		expect(fixed.ok && fixed.data.aiUsageDetails).toBe('autocomplete for css');
	});
});

describe('ship form, hardware', () => {
	it('needs the bom total for a design review, and no demo yet', () => {
		const missing = parseShipForm(
			formOf({ stage: 'design', journalLink: 'https://blueprint.example/j/1' }),
			{ kind: 'hardware', needsPersonal: false, now }
		);
		expect(!missing.ok && missing.errors.bomTotal).toBeTruthy();

		const parsed = parseShipForm(
			formOf({ stage: 'design', journalLink: 'https://blueprint.example/j/1', bomTotal: '$64.50' }),
			{ kind: 'hardware', needsPersonal: false, now }
		);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.data.bomTotal).toBe(64.5);
		expect(parsed.data.demoUrl).toBeNull();
		expect(parsed.data.hackatimeProjects).toEqual([]);
	});

	it('needs photos or a video for the final ship', () => {
		const parsed = parseShipForm(
			formOf({ stage: 'build', journalLink: 'https://blueprint.example/j/1' }),
			{ kind: 'hardware', needsPersonal: false, now }
		);
		expect(!parsed.ok && parsed.errors.demoUrl).toBeTruthy();
	});

	it('refuses silly bom totals', () => {
		for (const bomTotal of ['0', '-5', 'cheap', '999999']) {
			const parsed = parseShipForm(
				formOf({ stage: 'design', journalLink: 'https://blueprint.example/j/1', bomTotal }),
				{ kind: 'hardware', needsPersonal: false, now }
			);
			expect(parsed.ok).toBe(false);
		}
	});
});

describe('first ship: birthday and address for hq', () => {
	const ship = { demoType: 'cli', demoUrl: 'https://pypi.org/p/x', hackatime: ['x'] };
	const address = {
		birthday: '2010-04-02',
		addressLine1: '1 main st',
		city: 'shelburne',
		country: 'united states'
	};

	it('asks for them only when needed', () => {
		const skipped = parseShipForm(formOf(ship), { kind: 'software', needsPersonal: false, now });
		expect(skipped.ok).toBe(true);
		const missing = parseShipForm(formOf(ship), { kind: 'software', needsPersonal: true, now });
		expect(!missing.ok && Object.keys(missing.errors).sort()).toEqual([
			'addressLine1',
			'birthday',
			'city',
			'country'
		]);
	});

	it('keeps the address, with the optional parts empty', () => {
		const parsed = parseShipForm(formOf({ ...ship, ...address }), {
			kind: 'software',
			needsPersonal: true,
			now
		});
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.data.personal).toMatchObject({
			addressLine1: '1 main st',
			addressLine2: null,
			zipCode: null,
			country: 'united states'
		});
		expect(parsed.data.personal?.birthday.toISOString()).toBe('2010-04-02T00:00:00.000Z');
	});

	it('refuses birthdays in the future or from long ago', () => {
		for (const birthday of ['2030-01-01', '1950-06-01', '02/04/2010']) {
			const parsed = parseShipForm(formOf({ ...ship, ...address, birthday }), {
				kind: 'software',
				needsPersonal: true,
				now
			});
			expect(!parsed.ok && parsed.errors.birthday).toBeTruthy();
		}
	});
});
