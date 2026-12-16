import { DEMO_TYPES, type DemoType } from '../ships.ts';
import { logEvent } from './audit.ts';
import type { HoursSource } from './hours.ts';
import { getPrisma } from './prisma.ts';

/** birthday and address. hq needs them for the unified db, asked on someone's first ship */
export interface PersonalInput {
	birthday: Date;
	addressLine1: string;
	addressLine2: string | null;
	city: string;
	stateProvince: string | null;
	country: string;
	zipCode: string | null;
}

export interface ShipInput {
	/** software: which hq demo rule applies */
	demoType: DemoType | null;
	/** null for a hardware design review, where reviewers look at the repo */
	demoUrl: string | null;
	/** hardware: design review or the final ship */
	stage: 'design' | 'build' | null;
	journalLink: string | null;
	bomTotal: number | null;
	hackatimeProjects: string[];
	usedAi: boolean;
	aiUsageDetails: string | null;
	makerNotes: string | null;
	personal: PersonalInput | null;
}

export type ShipFormResult =
	| { ok: true; data: ShipInput; values: Record<string, string | string[]> }
	| { ok: false; errors: Record<string, string>; values: Record<string, string | string[]> };

const MAX_HACKATIME_PROJECTS = 10;

function isHttpUrl(value: string): boolean {
	if (!/^https?:\/\//i.test(value)) return false;
	try {
		new URL(value);
		return true;
	} catch {
		return false;
	}
}

/**
 * reads the ship form. what's required depends on software or hardware, on the hardware stage,
 * on the ai box, and on whether this is their first ship (birthday and address)
 */
export function parseShipForm(
	form: FormData,
	opts: {
		kind: 'software' | 'hardware';
		needsPersonal: boolean;
		now?: Date;
		/** only changes the words: kairos lists more than hackatime projects */
		hoursSource?: HoursSource | null;
	}
): ShipFormResult {
	const errors: Record<string, string> = {};
	const values: Record<string, string | string[]> = {};
	const text = (name: string, max: number): string => {
		const raw = form.get(name);
		const value = typeof raw === 'string' ? raw.trim() : '';
		values[name] = value;
		if (value.length > max) errors[name] ??= `keep it under ${max} characters`;
		return value;
	};
	const url = (name: string, empty: string): string | null => {
		const value = text(name, 500);
		if (!value) {
			errors[name] ??= empty;
			return null;
		}
		if (!isHttpUrl(value)) {
			errors[name] ??= 'that has to be a link starting with https://';
			return null;
		}
		return value;
	};

	let demoType: DemoType | null = null;
	let demoUrl: string | null = null;
	let stage: 'design' | 'build' | null = null;
	let journalLink: string | null = null;
	let bomTotal: number | null = null;
	let hackatimeProjects: string[] = [];

	if (opts.kind === 'software') {
		const type = text('demoType', 20);
		if (type in DEMO_TYPES) demoType = type as DemoType;
		else errors.demoType = 'pick what kind of software it is';
		demoUrl = url('demoUrl', 'add the link to your demo');

		const picked = form
			.getAll('hackatime')
			.filter((v): v is string => typeof v === 'string')
			.map((v) => v.trim());
		values.hackatime = picked;
		const typed = text('hackatimeTyped', 500)
			.split(',')
			.map((v) => v.trim());
		hackatimeProjects = [...new Set([...picked, ...typed].filter(Boolean))];
		if (hackatimeProjects.length === 0)
			errors.hackatime =
				opts.hoursSource === 'kairos'
					? 'pick the project you worked in'
					: 'pick the hackatime project you worked in';
		else if (hackatimeProjects.length > MAX_HACKATIME_PROJECTS)
			errors.hackatime = `pick at most ${MAX_HACKATIME_PROJECTS}`;
		else if (hackatimeProjects.some((name) => name.length > 100))
			errors.hackatime = 'one of those project names is too long';
	} else {
		const pickedStage = text('stage', 10);
		if (pickedStage === 'design' || pickedStage === 'build') stage = pickedStage;
		else errors.stage = 'pick design review or final ship';
		journalLink = url('journalLink', 'add the link to your journal');
		if (stage === 'build')
			demoUrl = url('demoUrl', 'add a link to photos or a video of it working');
		if (stage === 'design') {
			const raw = text('bomTotal', 20).replace(/^\$/, '');
			const amount = Number(raw);
			if (!raw) errors.bomTotal = 'add what your bom costs with shipping and tax';
			else if (!Number.isFinite(amount) || amount <= 0 || amount > 5000)
				errors.bomTotal = 'that has to be a dollar amount, like 70 or 64.50';
			else bomTotal = Math.round(amount * 100) / 100;
		}
	}

	const usedAi = form.get('usedAi') === 'on';
	values.usedAi = usedAi ? 'on' : '';
	const aiUsageDetails = text('aiUsageDetails', 1000);
	if (usedAi && !aiUsageDetails) errors.aiUsageDetails = 'say what you used ai for';
	const makerNotes = text('makerNotes', 1000);

	let personal: PersonalInput | null = null;
	if (opts.needsPersonal) {
		const now = opts.now ?? new Date();
		const birthdayText = text('birthday', 10);
		const birthday = /^\d{4}-\d{2}-\d{2}$/.test(birthdayText)
			? new Date(`${birthdayText}T00:00:00Z`)
			: null;
		const year = birthday?.getUTCFullYear() ?? 0;
		if (!birthday || Number.isNaN(birthday.getTime())) errors.birthday = 'add your birthday';
		else if (birthday > now || year < now.getUTCFullYear() - 30)
			errors.birthday = 'that birthday doesnt look right';

		const line1 = text('addressLine1', 200);
		const line2 = text('addressLine2', 200);
		const city = text('city', 100);
		const region = text('stateProvince', 100);
		const country = text('country', 100);
		const zip = text('zipCode', 20);
		if (!line1) errors.addressLine1 = 'add your street address';
		if (!city) errors.city = 'add your city';
		if (!country) errors.country = 'add your country';

		if (birthday && line1 && city && country) {
			personal = {
				birthday,
				addressLine1: line1,
				addressLine2: line2 || null,
				city,
				stateProvince: region || null,
				country,
				zipCode: zip || null
			};
		}
	}

	if (Object.keys(errors).length > 0) return { ok: false, errors, values };
	return {
		ok: true,
		values,
		data: {
			demoType,
			demoUrl,
			stage,
			journalLink,
			bomTotal,
			hackatimeProjects,
			usedAi,
			aiUsageDetails: usedAi ? aiUsageDetails : null,
			makerNotes: makerNotes || null,
			personal
		}
	};
}

export class AlreadyWaitingError extends Error {
	override name = 'AlreadyWaitingError';
}

/** has this person already given hq their birthday and address? */
export async function hasPersonalInfo(userId: number): Promise<boolean> {
	const user = await getPrisma().user.findUnique({
		where: { id: userId },
		select: { birthday: true, addressLine1: true, city: true, country: true }
	});
	return Boolean(user?.birthday && user.addressLine1 && user.city && user.country);
}

/** the last approved ship on a project. hours from before it were already paid */
export async function lastApprovedShipAt(projectId: number): Promise<Date | null> {
	const ship = await getPrisma().ship.findFirst({
		where: { projectId, status: { in: ['approved', 'approved_with_hours_cut'] } },
		orderBy: { createdAt: 'desc' },
		select: { createdAt: true }
	});
	return ship?.createdAt ?? null;
}

/**
 * saves a ship, and their birthday and address if this is the first one, in one transaction
 * with its audit event. refuses if a ship on this project is still waiting for review
 */
export async function createShip(opts: {
	userId: number;
	project: { id: number; kind: 'software' | 'hardware'; repoUrl: string | null };
	input: ShipInput;
	screenshots: string[];
	/** where its hours get read from at review. null for hardware */
	hoursSource: HoursSource | null;
}) {
	const { userId, project, input, screenshots, hoursSource } = opts;
	return getPrisma().$transaction(async (tx) => {
		const locked = await tx.$queryRaw<{ id: number }[]>`
			SELECT id FROM projects WHERE id = ${project.id} AND user_id = ${userId} AND deleted_at IS NULL FOR UPDATE`;
		if (locked.length === 0) throw new Error('project not found');

		const waiting = await tx.ship.count({ where: { projectId: project.id, status: 'pending' } });
		if (waiting > 0) throw new AlreadyWaitingError('a ship on this project is still waiting');

		const ship = await tx.ship.create({
			data: {
				projectId: project.id,
				shipType: project.kind === 'hardware' ? input.stage : null,
				// a design review has no demo yet: reviewers look at the repo
				demoUrl: input.demoUrl ?? project.repoUrl ?? '',
				demoType: input.demoType,
				screenshots,
				hackatimeProjects: input.hackatimeProjects,
				hoursSource,
				usedAi: input.usedAi,
				aiUsageDetails: input.aiUsageDetails,
				makerNotes: input.makerNotes,
				journalLink: input.journalLink,
				bomTotal: input.bomTotal
			}
		});

		if (input.personal) {
			await tx.user.update({ where: { id: userId }, data: input.personal });
		}

		await logEvent(
			{
				actorType: 'user',
				actorId: String(userId),
				domain: 'ship',
				action: 'ship.create',
				targetType: 'ship',
				targetId: String(ship.id),
				projectId: project.id,
				affectedUserId: userId,
				details: {
					shipType: ship.shipType,
					demoType: ship.demoType,
					screenshots: screenshots.length,
					hackatimeProjects: input.hackatimeProjects,
					hoursSource,
					usedAi: input.usedAi,
					gavePersonalInfo: Boolean(input.personal)
				}
			},
			tx
		);
		return ship;
	});
}
