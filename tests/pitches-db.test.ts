import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * approving a pitch and taking it back against a real postgres: the locks and the tier going back
 * only prove anything there. skipped unless PITCH_TEST_DATABASE_URL points at an empty database
 * with the prisma schema pushed, like postgresql://...?schema=pitchtest
 */
const url = process.env.PITCH_TEST_DATABASE_URL;

vi.mock('$app/env/private', () => ({
	DATABASE_URL: process.env.PITCH_TEST_DATABASE_URL,
	INITIAL_STAFF_IDS: ''
}));

import type { Pitch, ProjectTier } from '@prisma/client';
import { disconnectPrisma, getPrisma } from '../src/lib/server/prisma.ts';
import {
	claimApprovedPitches,
	createProjectFromApprovedPitch,
	PrismaPitchStore
} from '../src/lib/server/pitches/store.ts';
import { submitReview } from '../src/lib/server/review.ts';

const store = new PrismaPitchStore();
let seq = 0;
let maker = { id: 0, slackId: '' };
let reviewer = { id: 0, slackId: '' };

async function person(name: string): Promise<{ id: number; slackId: string }> {
	const slackId = `U${name}${Date.now()}${++seq}`;
	const row = await getPrisma().user.create({
		data: {
			hcaId: `test-${slackId}`,
			email: `${slackId}@test.invalid`,
			firstName: name,
			lastName: 'test',
			slackId,
			yswsEligible: true
		}
	});
	return { id: row.id, slackId };
}

const pitchFor = (slackUserId: string, projectId: number | null = null) =>
	store.create({
		slackUserId,
		slackDisplayName: 'maker',
		slackAvatarUrl: null,
		channelId: 'C1',
		threadTs: `${Date.now()}.${++seq}`,
		reviewChannelId: null,
		projectName: 'Offline Notes',
		kind: 'software',
		projectId,
		originalText: 'x'
	});

async function projectAt(tier: ProjectTier | null): Promise<number> {
	const id = 10_000_000 + ++seq + (Date.now() % 1_000_000) * 100;
	await getPrisma().project.create({
		data: { id, userId: maker.id, name: 'mine', kind: 'software', tier, description: '' }
	});
	return id;
}

const tierOf = async (id: number) =>
	(await getPrisma().project.findUniqueOrThrow({ where: { id } })).tier;

const decision = (status: 'approved' | 'rejected') => ({
	status,
	decidedBySlackId: reviewer.slackId,
	decidedByName: 'rev',
	rejectionReason: status === 'rejected' ? 'no' : null
});

async function approve(pitch: Pitch) {
	const approved = await store.decide(pitch.id, decision('approved'), pitch);
	if (!approved) throw new Error('not approved');
	return { result: await createProjectFromApprovedPitch(approved), pitch: approved };
}

const reread = async (pitch: Pitch) => (await store.findById(pitch.id))!;

describe.skipIf(!url)('pitches against a real database', () => {
	beforeAll(async () => {
		reviewer = await person('rev');
	});
	beforeEach(async () => {
		maker = await person('maker');
	});
	afterAll(disconnectPrisma);

	it('makes a tier 4 project, and takes the tier back when the approval is undone', async () => {
		const pitch = await pitchFor(maker.slackId);
		const { result } = await approve(pitch);
		if (!result.created) throw new Error('no project');
		expect(await tierOf(result.projectId)).toBe('tier4');

		const undone = await store.reopen(pitch.id, await reread(pitch), reviewer.slackId);
		expect(undone?.status).toBe('pending');
		expect(await tierOf(result.projectId)).toBeNull();

		// approving it again uses the same project
		const again = await approve(await reread(pitch));
		expect(again.result).toMatchObject({ upgraded: true, projectId: result.projectId });
		expect(await tierOf(result.projectId)).toBe('tier4');
	});

	it('gives an upgraded project its old tier back', async () => {
		const project = await projectAt('tier2');
		const pitch = await pitchFor(maker.slackId, project);
		await approve(pitch);
		expect(await tierOf(project)).toBe('tier4');
		await store.decide(pitch.id, decision('rejected'), await reread(pitch));
		expect(await tierOf(project)).toBe('tier2');
	});

	it('leaves the tier alone when a ship review changed it since, and logs that change', async () => {
		const db = getPrisma();
		const project = await projectAt('tier1');
		const pitch = await pitchFor(maker.slackId, project);
		await approve(pitch);
		const ship = await db.ship.create({
			data: {
				projectId: project,
				shipType: 'build',
				demoUrl: 'https://demo.example',
				quickCheckedAt: new Date()
			}
		});
		await submitReview(
			ship.id,
			{ userId: reviewer.id, slackId: reviewer.slackId },
			{
				decision: 'approve',
				claimedHours: 5,
				hoursSource: null,
				approvedHours: 5,
				tier: 3,
				noteToMaker: null,
				internalNotes: null,
				fraud: false,
				secondLook: false,
				checkedDuplicates: true
			}
		);
		const events = await db.auditEvent.findMany({
			where: { projectId: project, action: 'project.tier_change' },
			orderBy: { id: 'asc' }
		});
		expect(events.map((e) => e.details)).toMatchObject([
			{ fromTier: 'tier1', toTier: 'tier4' },
			{ fromTier: 'tier4', toTier: 'tier3', source: 'ship_review' }
		]);
		await store.reopen(pitch.id, await reread(pitch), reviewer.slackId);
		expect(await tierOf(project)).toBe('tier3');
	});

	it('lets one of several decisions at the same moment through', async () => {
		const pitch = await pitchFor(maker.slackId);
		const results = await Promise.all(
			Array.from({ length: 6 }, (_, i) =>
				store.decide(pitch.id, decision(i % 2 ? 'approved' : 'rejected'), pitch)
			)
		);
		expect(results.filter(Boolean)).toHaveLength(1);
	});

	it('makes one project when an approval runs twice, and none once its taken back', async () => {
		const pitch = await pitchFor(maker.slackId);
		const approved = (await store.decide(pitch.id, decision('approved'), pitch))!;
		await Promise.all([1, 2, 3].map(() => createProjectFromApprovedPitch(approved)));
		expect(await getPrisma().project.count({ where: { userId: maker.id } })).toBe(1);

		const other = await pitchFor(maker.slackId);
		const stale = (await store.decide(other.id, decision('approved'), other))!;
		await store.reopen(other.id, stale, reviewer.slackId);
		expect(await createProjectFromApprovedPitch(stale)).toEqual({
			created: false,
			reason: 'not_approved'
		});
	});

	it('makes the project at login for a pitch approved before that', async () => {
		const slackId = `ULATE${Date.now()}`;
		const pitch = await pitchFor(slackId);
		expect((await approve(pitch)).result).toEqual({ created: false, reason: 'no_user' });
		const late = await getPrisma().user.create({
			data: {
				hcaId: `late-${slackId}`,
				email: 'l@test.invalid',
				firstName: 'l',
				lastName: 't',
				slackId
			}
		});
		await claimApprovedPitches(slackId);
		await claimApprovedPitches(slackId);
		const projects = await getPrisma().project.findMany({ where: { userId: late.id } });
		expect(projects).toMatchObject([{ name: 'Offline Notes', tier: 'tier4' }]);
		expect((await reread(pitch)).projectId).toBe(projects[0].id);
	});

	it('says so when the project of an upgrade pitch is gone', async () => {
		const project = await projectAt(null);
		const pitch = await pitchFor(maker.slackId, project);
		await getPrisma().project.update({ where: { id: project }, data: { deletedAt: new Date() } });
		expect((await approve(pitch)).result).toEqual({ created: false, reason: 'project_deleted' });
	});

	it('keeps a deleted pitch in the log when the team deletes it, not when the maker does', async () => {
		const logged = (pitch: Pitch) =>
			getPrisma().auditEvent.findMany({
				where: { action: 'pitch.delete', targetId: String(pitch.id) }
			});
		const pitch = await pitchFor(maker.slackId);
		expect(await store.deleteById(pitch.id, pitch, reviewer.slackId)).toBe(true);
		expect(await store.deleteById(pitch.id, pitch, reviewer.slackId)).toBe(false);
		expect(await store.findById(pitch.id)).toBeNull();
		expect(await logged(pitch)).toMatchObject([
			{
				actorId: reviewer.slackId,
				affectedUserId: maker.id,
				details: { projectName: 'Offline Notes', makerSlackId: maker.slackId, text: 'x' }
			}
		]);

		const own = await pitchFor(maker.slackId);
		expect(await store.deleteById(own.id, own)).toBe(true);
		expect(await logged(own)).toEqual([]);

		// approved in the meantime: nothing is deleted or logged
		const raced = await pitchFor(maker.slackId);
		await approve(raced);
		expect(await store.deleteById(raced.id, raced, reviewer.slackId)).toBe(false);
		expect(await logged(raced)).toEqual([]);
	});

	it('shows every waiting pitch to reviewers, however many are decided', async () => {
		const old = await pitchFor(maker.slackId);
		for (let i = 0; i < 4; i++) {
			const p = await pitchFor(maker.slackId);
			await store.decide(p.id, decision('rejected'), p);
		}
		const shown = await store.listForReview(2);
		expect(shown.map((p) => p.id)).toContain(old.id);
		expect(shown.filter((p) => p.status !== 'pending')).toHaveLength(2);
	});
});
