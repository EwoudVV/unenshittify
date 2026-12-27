import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));

import { accessFor } from '../src/lib/server/access.ts';

const NOTHING = {
	quickCheck: false,
	review: false,
	pitchReview: false,
	fraud: false,
	personalInfo: false,
	fulfillment: false,
	log: false,
	team: false,
	adminPages: false,
	admin: false
};

describe('what each role lets someone do', () => {
	it('gives each role only its own thing', () => {
		expect(accessFor([])).toMatchObject(NOTHING);
		expect(accessFor(['support'])).toMatchObject({ ...NOTHING, quickCheck: true });
		expect(accessFor(['reviewer'])).toMatchObject({ ...NOTHING, quickCheck: true, review: true });
		expect(accessFor(['pitch_reviewer'])).toMatchObject({ ...NOTHING, pitchReview: true });
		expect(accessFor(['fraud'])).toMatchObject({ ...NOTHING, quickCheck: true, fraud: true });
		expect(accessFor(['fulfillment'])).toMatchObject({
			...NOTHING,
			personalInfo: true,
			fulfillment: true,
			adminPages: true
		});
		expect(accessFor(['log'])).toMatchObject({ ...NOTHING, log: true, adminPages: true });
		expect(accessFor(['team'])).toMatchObject({ ...NOTHING, team: true, adminPages: true });
	});

	it('gives admins everything', () => {
		const admin = accessFor(['admin']);
		for (const [need, allowed] of Object.entries(admin)) {
			if (need !== 'roles') expect(allowed, need).toBe(true);
		}
	});

	it('adds up roles, so someone can get the log or fraud without full admin', () => {
		expect(accessFor(['reviewer', 'log'])).toMatchObject({
			...NOTHING,
			quickCheck: true,
			review: true,
			log: true,
			adminPages: true
		});
	});
});
