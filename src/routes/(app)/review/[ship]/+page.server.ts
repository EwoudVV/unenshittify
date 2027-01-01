import { error, fail, redirect } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import type { HoursSource } from '#lib/server/hours.ts';
import { dmReviewResult } from '#lib/server/notify.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { shareReview } from '#lib/server/shiplog.ts';
import {
	claimShip,
	releaseClaim,
	hackatimeHoursForShip,
	missingQuickChecks,
	parseReviewForm,
	ReviewProblem,
	sendBackFromQuickCheck,
	submitReview,
	passQuickCheck,
	type ReviewOutcome,
	type Staff
} from '#lib/server/review.ts';
import type { Actions, PageServerLoad } from './$types';

const PROBLEMS: Record<ReviewProblem['reason'], string> = {
	gone: 'this ship already got a decision.',
	claimed: 'someone else has this ship open right now.',
	own: 'you cant review your own project.',
	not_ready: 'it has to pass the quick check first.',
	already_checked: 'this already passed the quick check.'
};

function shipIdFrom(raw: string): number {
	const id = Number(raw);
	if (!Number.isSafeInteger(id) || id <= 0) error(404, 'Not found');
	return id;
}

function loadShip(id: number) {
	return getPrisma().ship.findUnique({
		where: { id },
		include: {
			quickCheckedBy: { select: { firstName: true } },
			project: {
				include: {
					user: {
						select: {
							id: true,
							firstName: true,
							lastName: true,
							slackId: true,
							hackatimeId: true
						}
					},
					ships: {
						orderBy: { createdAt: 'desc' },
						include: {
							reviewedBy: { select: { firstName: true } },
							quickCheckedBy: { select: { firstName: true } }
						}
					}
				}
			}
		}
	});
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { user, access } = await requireStaff(locals, 'quickCheck');
	const ship = await loadShip(shipIdFrom(params.ship));
	if (!ship || ship.project.deletedAt) error(404, 'Not found');

	const own = ship.project.userId === user.id;
	const waiting = ship.status === 'pending';
	// reviewers only open quick-checked ships, support only the quick check
	const stage = !waiting ? 'decided' : ship.quickCheckedAt ? 'review' : 'quick_check';
	const canAct = waiting && !own && (stage === 'quick_check' || access.review);

	// opening a ship claims it, so two people dont review the same one
	const claim = canAct ? await claimShip(ship.id, user.id) : null;

	const hours =
		ship.project.kind === 'software' ? await hackatimeHoursForShip(ship, ship.project.user) : null;

	const approvedPitch = await getPrisma().pitch.findFirst({
		where: { projectId: ship.project.id, status: 'approved' },
		select: { id: true }
	});

	const number = ship.project.ships.length - ship.project.ships.findIndex((s) => s.id === ship.id);
	return {
		ship: {
			id: ship.id,
			number,
			status: ship.status,
			stage,
			createdAt: ship.createdAt.toISOString(),
			shipType: ship.shipType,
			demoType: ship.demoType,
			demoUrl: ship.demoUrl,
			screenshots: ship.screenshots,
			hackatimeProjects: ship.hackatimeProjects,
			journalLink: ship.journalLink,
			bomTotal: ship.bomTotal === null ? null : Number(ship.bomTotal),
			usedAi: ship.usedAi,
			aiUsageDetails: ship.aiUsageDetails,
			makerNotes: ship.makerNotes,
			quickCheckedBy: ship.quickCheckedBy?.firstName ?? null
		},
		project: {
			id: ship.project.id,
			name: ship.project.name,
			kind: ship.project.kind,
			tier: ship.project.tier ? Number(ship.project.tier.replace('tier', '')) : null,
			pitchApproved: approvedPitch !== null,
			replacesWhat: ship.project.replacesWhat,
			whatGotWorse: ship.project.whatGotWorse,
			gotWorseLink: ship.project.gotWorseLink,
			repoUrl: ship.project.repoUrl,
			description: ship.project.description,
			hidden: ship.project.isHidden,
			maker: `${ship.project.user.firstName} ${ship.project.user.lastName}`.trim()
		},
		history: ship.project.ships
			.filter((s) => s.id !== ship.id)
			.map((s) => ({
				id: s.id,
				createdAt: s.createdAt.toISOString(),
				status: s.status,
				claimedHours: s.claimedHours === null ? null : Number(s.claimedHours),
				approvedHours: s.approvedHours === null ? null : Number(s.approvedHours),
				tier: s.tierAtReview ? Number(s.tierAtReview.replace('tier', '')) : null,
				noteToMaker: s.noteToMaker,
				internalNotes: s.internalNotes,
				reviewedBy: s.reviewedBy?.firstName ?? s.quickCheckedBy?.firstName ?? null
			})),
		hours:
			hours === null
				? null
				: hours.state === 'ok'
					? {
							state: 'ok' as const,
							source: hours.source,
							total: hours.total,
							tracked: hours.tracked,
							aiHours: hours.aiHours,
							projects: hours.projects,
							since: hours.since?.toISOString() ?? null,
							gap: hours.gap
						}
					: { state: hours.state, source: hours.source },
		own,
		canAct,
		canReview: access.review,
		claim:
			claim === null ? null : claim.mine ? { mine: true } : { mine: false, holder: claim.holder }
	};
};

async function staffFrom(locals: App.Locals, need: 'quickCheck' | 'review'): Promise<Staff> {
	const { user } = await requireStaff(locals, need);
	// requireStaff only lets people with a slack id through: roles are looked up by it
	return { userId: user.id, slackId: user.slackId ?? '' };
}

/** after a decision: wipey tells them, the shiplog shows it, then back to the queue */
async function finish(
	outcome: ReviewOutcome,
	note: string | null,
	origin: string,
	share: { shipId: number; reviewerSlackId: string; quickCheck: boolean }
): Promise<never> {
	// not awaited either. shareReview skips hidden projects and results that dont go in the
	// public shiplog, and never throws
	void shareReview({
		shipId: share.shipId,
		reviewerSlackId: share.reviewerSlackId || null,
		note,
		quickCheck: share.quickCheck
	});
	const project = await getPrisma().project.findUnique({
		where: { id: outcome.projectId },
		select: { name: true, user: { select: { slackId: true } } }
	});
	if (project) {
		// not awaited: slack's client retries for a long time when slack is down, and the
		// reviewer shouldnt wait for that. dmReviewResult catches and logs its own errors
		void dmReviewResult({
			slackId: project.user.slackId,
			projectName: project.name,
			projectUrl: `${origin}/projects/${outcome.projectId}`,
			status: outcome.status,
			note,
			rolls: outcome.rolls
		});
	}
	redirect(303, `/review?done=${outcome.status}`);
}

export const actions: Actions = {
	// let go of it without deciding, so the next reviewer doesnt wait 5 minutes
	release: async ({ locals, params }) => {
		const staff = await staffFrom(locals, 'quickCheck');
		await releaseClaim(shipIdFrom(params.ship), staff.userId);
		redirect(303, '/review?done=released');
	},

	pass: async ({ locals, params, request }) => {
		const staff = await staffFrom(locals, 'quickCheck');
		const missing = missingQuickChecks(await request.formData());
		if (missing.length > 0) {
			return fail(400, { form: 'quick_check', missing, problem: 'tick every box to pass it on' });
		}
		try {
			await passQuickCheck(shipIdFrom(params.ship), staff);
		} catch (err) {
			if (err instanceof ReviewProblem)
				return fail(409, { form: 'quick_check', problem: PROBLEMS[err.reason] });
			throw err;
		}
		redirect(303, '/review?done=checked');
	},

	sendBack: async ({ locals, params, request, url }) => {
		const staff = await staffFrom(locals, 'quickCheck');
		const raw = (await request.formData()).get('noteToMaker');
		const note = typeof raw === 'string' ? raw.trim() : '';
		if (!note || note.length > 2000) {
			return fail(400, {
				form: 'send_back',
				note,
				problem: note ? 'keep it under 2000 characters' : 'tell them what to fix'
			});
		}
		const shipId = shipIdFrom(params.ship);
		let outcome: ReviewOutcome;
		try {
			outcome = await sendBackFromQuickCheck(shipId, staff, note);
		} catch (err) {
			if (err instanceof ReviewProblem)
				return fail(409, { form: 'send_back', note, problem: PROBLEMS[err.reason] });
			throw err;
		}
		return finish(outcome, note, url.origin, {
			shipId,
			reviewerSlackId: staff.slackId,
			quickCheck: true
		});
	},

	review: async ({ locals, params, request, url }) => {
		const staff = await staffFrom(locals, 'review');
		const shipId = shipIdFrom(params.ship);
		const ship = await getPrisma().ship.findUnique({
			where: { id: shipId },
			select: {
				projectId: true,
				createdAt: true,
				hackatimeProjects: true,
				hoursSource: true,
				project: {
					select: {
						kind: true,
						user: { select: { slackId: true, hackatimeId: true } }
					}
				}
			}
		});
		if (!ship) error(404, 'Not found');

		// software hours come from the ships own source (kairos or hackatime) again right now,
		// so approved hours cant go above them
		let hackatimeHours: number | null = null;
		let hoursSource: HoursSource | null = null;
		if (ship.project.kind === 'software') {
			const hours = await hackatimeHoursForShip(ship, ship.project.user);
			hoursSource = hours.source;
			if (hours.state === 'ok') hackatimeHours = hours.total;
		}

		const formData = await request.formData();
		const parsed = parseReviewForm(formData, { hackatimeHours, hoursSource });
		if (!parsed.ok)
			return fail(400, { form: 'review', values: parsed.values, errors: parsed.errors });
		if (ship.project.kind === 'software' && parsed.data.decision === 'approve' && hackatimeHours === null) {
			return fail(400, {
				form: 'review',
				values: parsed.values,
				problem: 'cannot approve software hours while tracker hours are unavailable.'
			});
		}

		let outcome: ReviewOutcome;
		try {
			outcome = await submitReview(shipId, staff, parsed.data);
		} catch (err) {
			if (err instanceof ReviewProblem) {
				return fail(409, { form: 'review', values: parsed.values, problem: PROBLEMS[err.reason] });
			}
			throw err;
		}
		return finish(outcome, parsed.data.noteToMaker, url.origin, {
			shipId,
			reviewerSlackId: staff.slackId,
			quickCheck: false
		});
	}
};
