import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: 'postgres://test', INITIAL_STAFF_IDS: '' }));
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => ({}) }));
vi.mock('../src/lib/server/tickets/runtime.ts', () => ({ getSlackWebClient: () => ({}) }));

import { isLate, QUICK_CHECKS, rollsFor, waitedText } from '../src/lib/review.ts';
import { reviewMessage, slackEscape } from '../src/lib/server/notify.ts';
import { missingQuickChecks, parseReviewForm } from '../src/lib/server/review.ts';

function formOf(fields: Record<string, string>): FormData {
	const form = new FormData();
	for (const [key, value] of Object.entries(fields)) form.append(key, value);
	return form;
}

const approve = {
	decision: 'approve',
	claimedHours: '12.5',
	approvedHours: '12.5',
	tier: '2',
	checkedDuplicates: 'on'
};

describe('review form', () => {
	it('takes a plain approve without a note', () => {
		const parsed = parseReviewForm(formOf(approve), { hackatimeHours: null });
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.data).toMatchObject({
			decision: 'approve',
			claimedHours: 12.5,
			approvedHours: 12.5,
			tier: 2,
			noteToMaker: null
		});
	});

	it('needs a tier and the duplicate check to approve', () => {
		const parsed = parseReviewForm(formOf({ ...approve, tier: '7', checkedDuplicates: '' }), {
			hackatimeHours: null
		});
		expect(!parsed.ok && Object.keys(parsed.errors).sort()).toEqual(['checkedDuplicates', 'tier']);
	});

	it('never lets hours go up, and wants a reason when they go down', () => {
		const up = parseReviewForm(formOf({ ...approve, approvedHours: '13' }), {
			hackatimeHours: null
		});
		expect(!up.ok && up.errors.approvedHours).toBe(
			'hours can only go down from what hackatime or the journal says'
		);
		const cut = parseReviewForm(formOf({ ...approve, approvedHours: '10' }), {
			hackatimeHours: null
		});
		expect(!cut.ok && cut.errors.noteToMaker).toBe('say why some hours were cut');
		const explained = parseReviewForm(
			formOf({ ...approve, approvedHours: '10', noteToMaker: 'the readme was ai' }),
			{ hackatimeHours: null }
		);
		expect(explained.ok).toBe(true);
	});

	it('uses hackatimes hours over whatever the form says', () => {
		const parsed = parseReviewForm(
			formOf({ ...approve, claimedHours: '999', approvedHours: '20' }),
			{
				hackatimeHours: 12.5
			}
		);
		expect(!parsed.ok && parsed.errors.approvedHours).toBeTruthy();
		const fine = parseReviewForm(formOf({ ...approve, claimedHours: '1', approvedHours: '12.5' }), {
			hackatimeHours: 12.5
		});
		expect(fine.ok && fine.data.claimedHours).toBe(12.5);
	});

	it('caps a kairos ship at what kairos says, and keeps where the hours came from', () => {
		const up = parseReviewForm(formOf({ ...approve, approvedHours: '13' }), {
			hackatimeHours: 12.5,
			hoursSource: 'kairos'
		});
		expect(!up.ok && up.errors.approvedHours).toBe(
			'hours can only go down from what kairos or the journal says'
		);
		const fine = parseReviewForm(formOf(approve), { hackatimeHours: 12.5, hoursSource: 'kairos' });
		expect(fine.ok && fine.data).toMatchObject({ claimedHours: 12.5, hoursSource: 'kairos' });
		const hardware = parseReviewForm(formOf(approve), { hackatimeHours: null });
		expect(hardware.ok && hardware.data.hoursSource).toBeNull();
	});

	it('needs a note to send back or reject, and drops hours and tier for those', () => {
		for (const decision of ['send_back', 'reject']) {
			const bare = parseReviewForm(formOf({ decision }), { hackatimeHours: null });
			expect(!bare.ok && bare.errors.noteToMaker).toBeTruthy();
			const noted = parseReviewForm(
				formOf({ ...approve, decision, noteToMaker: 'the demo link is dead' }),
				{ hackatimeHours: null }
			);
			expect(noted.ok && noted.data.approvedHours).toBeNull();
			expect(noted.ok && noted.data.tier).toBeNull();
		}
	});

	it('refuses an unknown decision', () => {
		const parsed = parseReviewForm(formOf({ decision: 'yolo' }), { hackatimeHours: null });
		expect(!parsed.ok && parsed.errors.decision).toBe('pick a decision');
	});
});

describe('quick check', () => {
	it('lists the unticked boxes', () => {
		const all = Object.fromEntries(QUICK_CHECKS.map((check) => [check.key, 'on']));
		expect(missingQuickChecks(formOf(all))).toEqual([]);
		const { demo: _demo, ...withoutDemo } = all;
		expect(missingQuickChecks(formOf(withoutDemo))).toEqual(['demo']);
	});
});

describe('rolls and waiting', () => {
	it('pays approved hours times the tier rate, to the cent', () => {
		expect(rollsFor(12.5, 2)).toBe(62.5);
		expect(rollsFor(3.33, 3)).toBe(21.65);
		expect(rollsFor(10, 4)).toBe(75);
	});

	it('says how long something waited and when its late', () => {
		const now = new Date('2026-12-10T12:00:00Z');
		expect(waitedText('2026-12-10T11:30:00Z', now)).toBe('under an hour');
		expect(waitedText('2026-12-10T02:00:00Z', now)).toBe('10 h');
		expect(waitedText('2026-12-06T12:00:00Z', now)).toBe('4 days');
		expect(isLate('2026-12-08T12:00:00Z', now)).toBe(false);
		expect(isLate('2026-12-06T12:00:00Z', now)).toBe(true);
	});
});

describe('wipeys dm', () => {
	it('escapes slack formatting so a note cant ping anyone', () => {
		expect(slackEscape('<!channel> & <@U123>')).toBe('&lt;!channel&gt; &amp; &lt;@U123&gt;');
		const text = reviewMessage({
			projectName: 'tube<!here>less',
			projectUrl: 'https://site.example/projects/1',
			status: 'sent_back',
			note: 'the demo link is dead\n<!channel>',
			rolls: null
		});
		expect(text).not.toContain('<!');
		expect(text).toContain('> the demo link is dead');
		expect(text).toContain('https://site.example/projects/1');
	});

	it('says the rolls on an approve', () => {
		const text = reviewMessage({
			projectName: 'tubeless',
			projectUrl: 'https://site.example/projects/1',
			status: 'approved',
			note: null,
			rolls: 62.5
		});
		expect(text).toContain('got approved! you got 62.5 rolls.');
	});
});
