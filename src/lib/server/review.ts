import { SEASON_START } from '$app/env/private';
import type { Prisma, ShipStatus } from '@prisma/client';
import { isTier, QUICK_CHECKS, rollsFor, type TierNumber } from '../review.ts';
import { logEvent } from './audit.ts';
import {
	fetchAiSeconds,
	fetchHackatimeProjects,
	type HackatimeGap,
	secondsToHours
} from './hackatime.ts';
import { type HoursSource, shipHoursSource, trackerFor, trackerIdFor } from './hours.ts';
import { getPrisma } from './prisma.ts';

/** a claim lapses this many minutes after the page stops pinging it */
export const CLAIM_MINUTES = 5;

export interface Staff {
	userId: number;
	slackId: string;
}

/** why a review didnt go through. the page turns these into words */
export class ReviewProblem extends Error {
	constructor(readonly reason: 'gone' | 'claimed' | 'own' | 'not_ready' | 'already_checked') {
		super(reason);
		this.name = 'ReviewProblem';
	}
}

// the queue

export async function loadQueue() {
	return getPrisma().ship.findMany({
		where: { status: 'pending', project: { deletedAt: null } },
		orderBy: { createdAt: 'asc' },
		select: {
			id: true,
			createdAt: true,
			reviewedAt: true,
			secondPassReviewedAt: true,
			shipType: true,
			project: {
				select: {
					id: true,
					name: true,
					kind: true,
					isHidden: true,
					user: { select: { firstName: true } }
				}
			},
			claim: { select: { lastSeenAt: true, user: { select: { id: true, firstName: true } } } }
		}
	});
}

/** the numbers at the top of /review. hidden (test or fraud) projects dont count */
export async function queueStats(now: Date = new Date()) {
	const prisma = getPrisma();
	const counted = { project: { isHidden: false, deletedAt: null } };
	const since = new Date(now.getTime() - 30 * 86_400_000);
	const [waiting, oldest, aggRows] = await Promise.all([
		prisma.ship.count({ where: { status: 'pending', ...counted } }),
		prisma.ship.findFirst({
			where: { status: 'pending', ...counted },
			orderBy: { createdAt: 'asc' },
			select: { createdAt: true }
		}),
		prisma.$queryRaw<
			Array<{ reviewed: bigint | number; approved: bigint | number; avg_ms: number | null }>
		>`
			SELECT
				COUNT(*)::bigint AS reviewed,
				COUNT(*) FILTER (WHERE s.status IN ('approved', 'approved_with_hours_cut'))::bigint AS approved,
				AVG(EXTRACT(EPOCH FROM (s.reviewed_at - s.created_at)) * 1000.0) AS avg_ms
			FROM ships s
			INNER JOIN projects p ON p.id = s.project_id
			WHERE s.reviewed_at >= ${since}
				AND p.is_hidden = false
				AND p.deleted_at IS NULL
		`
	]);
	const agg = aggRows[0];
	const reviewed = Number(agg?.reviewed ?? 0);
	const approved = Number(agg?.approved ?? 0);
	const avgMs = agg?.avg_ms !== null && agg?.avg_ms !== undefined ? Number(agg.avg_ms) : null;
	return {
		waiting,
		oldest: oldest?.createdAt ?? null,
		reviewed,
		approvalRate: reviewed > 0 ? approved / reviewed : null,
		averageHours: reviewed > 0 && avgMs !== null ? avgMs / 3_600_000 : null
	};
}

// claims: opening a ship claims it, and only the claimer can submit while its fresh

/** takes the claim if its free, lapsed or already theirs. otherwise says who has it */
export async function claimShip(
	shipId: number,
	userId: number
): Promise<{ mine: true } | { mine: false; holder: string }> {
	const prisma = getPrisma();
	// one statement, so two people opening it at the same moment cant both get it
	const taken = await prisma.$queryRaw<{ user_id: number }[]>`
		INSERT INTO review_claims (ship_id, user_id, claimed_at, last_seen_at)
		VALUES (${shipId}, ${userId}, now(), now())
		ON CONFLICT (ship_id) DO UPDATE
			SET user_id = EXCLUDED.user_id,
				claimed_at = CASE WHEN review_claims.user_id = EXCLUDED.user_id
					THEN review_claims.claimed_at ELSE now() END,
				last_seen_at = now()
			WHERE review_claims.user_id = EXCLUDED.user_id
				OR review_claims.last_seen_at < now() - make_interval(mins => ${CLAIM_MINUTES}::int)
		RETURNING user_id`;
	if (taken.length > 0) return { mine: true };
	const claim = await prisma.reviewClaim.findUnique({
		where: { shipId },
		select: { user: { select: { firstName: true } } }
	});
	return { mine: false, holder: claim?.user.firstName || 'someone' };
}

/** the page pings this while its open. false means someone else took it after it lapsed */
export async function touchClaim(shipId: number, userId: number): Promise<boolean> {
	const updated = await getPrisma().$executeRaw`
		UPDATE review_claims SET last_seen_at = now() WHERE ship_id = ${shipId} AND user_id = ${userId}`;
	return updated > 0;
}

/** they let go of it from the review page, so someone else can open it straight away */
export async function releaseClaim(shipId: number, userId: number): Promise<void> {
	await getPrisma().reviewClaim.deleteMany({ where: { shipId, userId } });
}

type Tx = Prisma.TransactionClient;

interface LockedShip {
	status: string;
	reviewed_at: Date | null;
	second_pass_reviewed_at: Date | null;
	project_version: number;
	created_at: Date;
	owner_id: number;
	project_id: number;
}

/**
 * locks the ship for this decision and checks it still can be decided by this person:
 * still waiting, not their own project, and nobody else holds a fresh claim
 */
async function lockShip(tx: Tx, shipId: number, staff: Staff): Promise<LockedShip> {
	const rows = await tx.$queryRaw<LockedShip[]>`
		SELECT s.status::text AS status, s.reviewed_at, s.second_pass_reviewed_at,
			s.project_version, s.created_at,
			p.user_id AS owner_id, p.id AS project_id
		FROM ships s JOIN projects p ON p.id = s.project_id
		WHERE s.id = ${shipId} AND p.deleted_at IS NULL
		FOR UPDATE OF s`;
	const ship = rows[0];
	if (!ship || ship.status !== 'pending') throw new ReviewProblem('gone');
	if (ship.owner_id === staff.userId) throw new ReviewProblem('own');
	const claims = await tx.$queryRaw<{ user_id: number; fresh: boolean }[]>`
		SELECT user_id, last_seen_at > now() - make_interval(mins => ${CLAIM_MINUTES}::int) AS fresh
		FROM review_claims WHERE ship_id = ${shipId} FOR UPDATE`;
	const claim = claims[0];
	if (claim && claim.user_id !== staff.userId && claim.fresh) throw new ReviewProblem('claimed');
	return ship;
}

// the quick check

/** which quick check boxes are still unticked */
export function missingQuickChecks(form: FormData): string[] {
	return QUICK_CHECKS.filter((check) => form.get(check.key) !== 'on').map((check) => check.key);
}

export async function passQuickCheck(shipId: number, staff: Staff): Promise<void> {
	await getPrisma().$transaction(async (tx) => {
		const ship = await lockShip(tx, shipId, staff);
		if (ship.reviewed_at) throw new ReviewProblem('already_checked');
		await tx.ship.update({
			where: { id: shipId },
			data: {
				reviewedAt: new Date(),
				reviewedById: staff.userId,
				reviewStage: 'first_pass'
			}
		});
		await tx.shipReviewEvent.create({
			data: {
				shipId,
				projectId: ship.project_id,
				projectVersion: ship.project_version,
				stage: 'first_pass',
				outcome: 'approved',
				reviewerId: staff.userId
			}
		});
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'review',
				action: 'quick_check.pass',
				targetType: 'ship',
				targetId: String(shipId),
				projectId: ship.project_id,
				affectedUserId: ship.owner_id
			},
			tx
		);
		// let it go, so a reviewer can pick it up right away
		await tx.reviewClaim.deleteMany({ where: { shipId } });
	});
}

// the real review

export interface ReviewInput {
	decision: 'approve' | 'send_back' | 'reject';
	/** what kairos, hackatime or the journal says */
	claimedHours: number | null;
	/** where software hours were read from. null for hardware */
	hoursSource: HoursSource | null;
	approvedHours: number | null;
	tier: TierNumber | null;
	noteToMaker: string | null;
	internalNotes: string | null;
	fraud: boolean;
	secondLook: boolean;
	checkedDuplicates: boolean;
}

export type ReviewForm =
	| { ok: true; data: ReviewInput; values: Record<string, string> }
	| { ok: false; errors: Record<string, string>; values: Record<string, string> };

function hours(raw: string): number | null {
	if (!raw) return null;
	const value = Number(raw);
	return Number.isFinite(value) ? Math.round(value * 100) / 100 : NaN;
}

/**
 * reads the review form. for software the claimed hours come from kairos or hackatime (pass them
 * in, with where they came from), for hardware the reviewer types what the journal adds up to
 */
export function parseReviewForm(
	form: FormData,
	opts: { hackatimeHours: number | null; hoursSource?: HoursSource | null }
): ReviewForm {
	const values: Record<string, string> = {};
	for (const name of [
		'decision',
		'claimedHours',
		'approvedHours',
		'tier',
		'noteToMaker',
		'internalNotes'
	]) {
		const raw = form.get(name);
		values[name] = typeof raw === 'string' ? raw.trim() : '';
	}
	for (const name of ['fraud', 'secondLook', 'checkedDuplicates']) {
		values[name] = form.get(name) === 'on' ? 'on' : '';
	}
	const errors: Record<string, string> = {};

	const decision = values.decision;
	if (decision !== 'approve' && decision !== 'send_back' && decision !== 'reject') {
		errors.decision = 'pick a decision';
	}
	if (values.noteToMaker.length > 2000) errors.noteToMaker = 'keep it under 2000 characters';
	if (values.internalNotes.length > 2000) errors.internalNotes = 'keep it under 2000 characters';

	const claimed = opts.hackatimeHours ?? hours(values.claimedHours);
	const approved = hours(values.approvedHours);
	const tierNumber = Number(values.tier);
	const tier = isTier(tierNumber) ? tierNumber : null;

	if (decision === 'approve') {
		if (claimed === null || Number.isNaN(claimed) || claimed <= 0 || claimed > 1000) {
			errors.claimedHours = 'add what the journal adds up to, in hours';
		}
		if (approved === null || Number.isNaN(approved) || approved <= 0) {
			errors.approvedHours = 'add the hours you approve';
		} else if (claimed !== null && !Number.isNaN(claimed) && approved > claimed + 0.001) {
			errors.approvedHours = `hours can only go down from what ${opts.hoursSource ?? 'hackatime'} or the journal says`;
		}
		if (!tier) errors.tier = 'pick a tier';
		if (values.checkedDuplicates !== 'on') {
			errors.checkedDuplicates =
				'check the repo isnt already in unified or on another project here';
		}
		const cut = approved !== null && claimed !== null && approved < claimed - 0.001;
		if (cut && !values.noteToMaker) errors.noteToMaker = 'say why some hours were cut';
	} else if (decision && !values.noteToMaker) {
		errors.noteToMaker = 'tell them what to fix, or why';
	}

	if (Object.keys(errors).length > 0) return { ok: false, errors, values };
	const isApprove = decision === 'approve';
	return {
		ok: true,
		values,
		data: {
			decision: decision as ReviewInput['decision'],
			claimedHours: claimed !== null && !Number.isNaN(claimed) ? claimed : null,
			hoursSource: opts.hoursSource ?? null,
			approvedHours: isApprove ? approved : null,
			tier: isApprove ? tier : null,
			noteToMaker: values.noteToMaker || null,
			internalNotes: values.internalNotes || null,
			fraud: values.fraud === 'on',
			secondLook: values.secondLook === 'on',
			checkedDuplicates: values.checkedDuplicates === 'on'
		}
	};
}

export interface ReviewOutcome {
	status: ShipStatus;
	rolls: number | null;
	ownerId: number;
	projectId: number;
}

/** adds rolls to someones balance and the ledger in the same transaction as the review */
async function creditRolls(
	tx: Tx,
	entry: { userId: number; amount: number; shipId: number; reason: string; actorSlackId: string }
): Promise<void> {
	const [row] = await tx.$queryRaw<{ balance: Prisma.Decimal }[]>`
		INSERT INTO roll_balances (user_id, balance, updated_at)
		VALUES (${entry.userId}, ${entry.amount}, now())
		ON CONFLICT (user_id) DO UPDATE
			SET balance = roll_balances.balance + EXCLUDED.balance, updated_at = now()
		RETURNING balance`;
	const ledger = await tx.rollsLedger.create({
		data: {
			userId: entry.userId,
			type: 'project_payout',
			amount: entry.amount,
			balanceAfter: row.balance,
			reason: entry.reason,
			referenceType: 'ship',
			referenceId: String(entry.shipId),
			actorType: 'staff',
			actorId: entry.actorSlackId
		}
	});
	await tx.rollBalance.update({
		where: { userId: entry.userId },
		data: { lastTransactionId: ledger.id }
	});
}

/** sends a ship back from the quick check: it never reaches a reviewer */
export async function sendBackFromQuickCheck(
	shipId: number,
	staff: Staff,
	note: string
): Promise<ReviewOutcome> {
	return getPrisma().$transaction(async (tx) => {
		const ship = await lockShip(tx, shipId, staff);
		if (ship.reviewed_at) throw new ReviewProblem('already_checked');
		await tx.ship.update({
			where: { id: shipId },
			data: {
				status: 'sent_back',
				noteToMaker: note,
				reviewedAt: new Date(),
				reviewedById: staff.userId,
				reviewStage: 'first_pass'
			}
		});
		await tx.shipReviewEvent.create({
			data: {
				shipId,
				projectId: ship.project_id,
				projectVersion: ship.project_version,
				stage: 'first_pass',
				outcome: 'sent_back',
				reviewerId: staff.userId,
				noteToMaker: note
			}
		});
		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'review',
				action: 'quick_check.send_back',
				targetType: 'ship',
				targetId: String(shipId),
				projectId: ship.project_id,
				affectedUserId: ship.owner_id,
				details: { note }
			},
			tx
		);
		await tx.reviewClaim.deleteMany({ where: { shipId } });
		return { status: 'sent_back', rolls: null, ownerId: ship.owner_id, projectId: ship.project_id };
	});
}

export async function submitReview(
	shipId: number,
	staff: Staff,
	input: ReviewInput
): Promise<ReviewOutcome> {
	return getPrisma().$transaction(async (tx) => {
		const ship = await lockShip(tx, shipId, staff);
		if (!ship.reviewed_at) throw new ReviewProblem('not_ready');

		const approve = input.decision === 'approve';
		const cut =
			approve &&
			input.approvedHours !== null &&
			input.claimedHours !== null &&
			input.approvedHours < input.claimedHours - 0.001;
		const status: ShipStatus = approve
			? cut
				? 'approved_with_hours_cut'
				: 'approved'
			: input.decision === 'send_back'
				? 'sent_back'
				: 'rejected';
		const flags = [...(input.fraud ? ['fraud'] : []), ...(input.secondLook ? ['second_look'] : [])];

		// Preserve 1st-pass (main) reviewer in reviewedAt/reviewedById; record 2nd-pass QA separately
		await tx.ship.update({
			where: { id: shipId },
			data: {
				status,
				claimedHours: input.claimedHours,
				approvedHours: approve ? input.approvedHours : null,
				tierAtReview: input.tier ? `tier${input.tier}` : null,
				secondPassReviewedAt: new Date(),
				secondPassReviewedById: staff.userId,
				reviewStage: 'second_pass',
				noteToMaker: input.noteToMaker,
				internalNotes: input.internalNotes,
				flags,
				duplicateCheckConfirmed: input.checkedDuplicates
			}
		});
		await tx.shipReviewEvent.create({
			data: {
				shipId,
				projectId: ship.project_id,
				projectVersion: ship.project_version,
				stage: 'second_pass',
				outcome: status,
				reviewerId: staff.userId,
				loggedHours: input.claimedHours,
				approvedHours: approve ? input.approvedHours : null,
				noteToMaker: input.noteToMaker ?? '',
				justification: input.internalNotes
			}
		});

		let rolls: number | null = null;
		if (approve && input.tier && input.approvedHours) {
			await tx.project.update({
				where: { id: ship.project_id },
				data: { tier: `tier${input.tier}` }
			});
			rolls = rollsFor(input.approvedHours, input.tier);
			await creditRolls(tx, {
				userId: ship.owner_id,
				amount: rolls,
				shipId,
				reason: `ship approved: ${input.approvedHours} h at tier ${input.tier}`,
				actorSlackId: staff.slackId
			});
		}

		await logEvent(
			{
				actorType: 'staff',
				actorId: staff.slackId,
				domain: 'review',
				action: `review.${input.decision}`,
				targetType: 'ship',
				targetId: String(shipId),
				projectId: ship.project_id,
				affectedUserId: ship.owner_id,
				details: {
					status,
					claimedHours: input.claimedHours,
					hoursSource: input.hoursSource,
					approvedHours: input.approvedHours,
					tier: input.tier,
					flags,
					rolls
				}
			},
			tx
		);
		await tx.reviewClaim.deleteMany({ where: { shipId } });
		return { status, rolls, ownerId: ship.owner_id, projectId: ship.project_id };
	});
}

// hours

/** hours count from the season start, or the last approved ship before this one if later */
async function countFrom(projectId: number, before: Date): Promise<Date | null> {
	const last = await getPrisma().ship.findFirst({
		where: {
			projectId,
			status: { in: ['approved', 'approved_with_hours_cut'] },
			createdAt: { lt: before }
		},
		orderBy: { createdAt: 'desc' },
		select: { createdAt: true }
	});
	const seasonText = SEASON_START ?? process.env.SEASON_START;
	const season = seasonText ? new Date(`${seasonText}T00:00:00Z`) : null;
	const start = season && !Number.isNaN(season.getTime()) ? season : null;
	const lastAt = last?.createdAt ?? null;
	if (start && lastAt) return start > lastAt ? start : lastAt;
	return start ?? lastAt;
}

export type ShipHours =
	| {
			state: 'ok';
			source: HoursSource;
			/** the hours that count: ai coding at a third (hackatime), or kairos's own count */
			total: number;
			/** everything tracked on these projects, ai coding in full */
			tracked: number;
			/** what hackatime tagged as ai coding in that. always 0 for kairos */
			aiHours: number;
			/** each project's tracked hours, ai coding in full */
			projects: { name: string; hours: number }[];
			since: Date | null;
			/** kairos answered without their hackatime time, and why. the total is still counted */
			gap: HackatimeGap | null;
	  }
	| {
			state: 'not_found' | 'private' | 'unavailable' | 'no_slack' | 'none' | 'no_key';
			source: HoursSource;
	  };

/** the docs promise ai coding counts for a third of its time */
const AI_SHARE = 1 / 3;

/** a year before, like hackatime when it gets no start */
const yearBefore = (date: Date) => new Date(date.getTime() - 365 * 24 * 60 * 60 * 1000);

/**
 * what the ships own source (kairos or hackatime) says for the projects on this ship, between the
 * last approved ship and this one. hackatime counts ai coding in full, so the ai coding part is
 * counted at a third here. if hackatime cant say how much ai coding there was, the hours arent
 * given at all, so nobody approves time that couldnt be checked. no_key means the ship reads from
 * kairos but the site has no kairos key right now. it never falls back to hackatime: the project
 * names and counting differ
 */
export async function hackatimeHoursForShip(
	ship: {
		projectId: number;
		createdAt: Date;
		hackatimeProjects: string[];
		hoursSource: string | null;
	},
	maker: { slackId: string | null; hackatimeId: string | null }
): Promise<ShipHours> {
	const source = shipHoursSource(ship.hoursSource);
	if (ship.hackatimeProjects.length === 0) return { state: 'none', source };
	const makerId = trackerIdFor(source, maker);
	if (!makerId) return { state: 'no_slack', source };
	const tracker = trackerFor(source);
	if (!tracker) return { state: 'no_key', source };
	const since = await countFrom(ship.projectId, ship.createdAt);
	// with nothing to count from (before the season start is set), the year before the ship. both
	// lookups below get the same window, so the ai part is out of the same hours
	const from = since ?? yearBefore(ship.createdAt);
	const [result, ai] = await Promise.all([
		fetchHackatimeProjects(makerId, {
			since: from,
			until: ship.createdAt,
			projects: ship.hackatimeProjects,
			baseUrl: tracker.baseUrl,
			apiKey: tracker.apiKey
		}),
		// kairos already leaves out time an ai agent runs on its own, so only hackatime gets this
		source === 'hackatime'
			? fetchAiSeconds(makerId, {
					projects: ship.hackatimeProjects,
					since: from,
					until: ship.createdAt,
					baseUrl: tracker.baseUrl
				})
			: Promise.resolve(null)
	]);
	if (!result.ok) return { state: result.reason, source };
	const projects = result.projects.map((p) => ({ name: p.name, hours: secondsToHours(p.seconds) }));
	const tracked = result.projects.reduce((sum, p) => sum + p.seconds, 0);

	let aiSeconds = 0;
	if (ai) {
		if (!ai.ok) return { state: ai.reason, source };
		// the two apis count a little differently, so ai coding never goes above the tracked time
		aiSeconds = Math.min(ai.aiSeconds, tracked);
	}
	const counted = tracked - aiSeconds * (1 - AI_SHARE);
	return {
		state: 'ok',
		source,
		total: secondsToHours(counted),
		tracked: secondsToHours(tracked),
		aiHours: secondsToHours(aiSeconds),
		projects,
		since,
		gap: result.hackatimeGap ?? null
	};
}
