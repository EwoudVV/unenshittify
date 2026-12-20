import crypto from 'node:crypto';
import { logEvent } from './audit.ts';
import { hasDatabase } from './auth/config.ts';
import type { SessionUser } from './auth/session.ts';
import { syncCachetEmojisToDb } from './emojis.ts';
import { verifyPasskeyAssertion, type AssertionPayload } from './passkeys.ts';
import { getPrisma } from './prisma.ts';
import { notifyStaffBigAction } from './slack.ts';

export type BigAdminAction =
	| 'maintenance'
	| 'lockdown'
	| 'freeze_shop'
	| 'freeze_ships'
	| 'revoke_sessions'
	| 'banner';

export type QuickAdminOp = 'release_claims' | 'sync_emojis' | 'view_as_maker';

export interface SiteControlState {
	maintenance: boolean;
	maintenanceStartAt: string | null;
	maintenanceUntil: string | null;
	maintenanceReason: string | null;
	lockdown: boolean;
	freezeShop: boolean;
	freezeShips: boolean;
	banner: string | null;
}

const store = (() => {
	const g = globalThis as {
		__ueSiteControls?: {
			hydrated: boolean;
			state: SiteControlState;
		};
	};
	if (!g.__ueSiteControls) {
		g.__ueSiteControls = {
			hydrated: false,
			state: {
				maintenance: false,
				maintenanceStartAt: null,
				maintenanceUntil: null,
				maintenanceReason: null,
				lockdown: false,
				freezeShop: false,
				freezeShips: false,
				banner: null
			}
		};
	}
	return g.__ueSiteControls;
})();

function checkMaintenanceExpiry() {
	if (store.state.maintenance && store.state.maintenanceUntil) {
		const untilMs = Date.parse(store.state.maintenanceUntil);
		if (Number.isFinite(untilMs) && Date.now() >= untilMs) {
			store.state.maintenance = false;
			store.state.maintenanceStartAt = null;
			store.state.maintenanceUntil = null;
			store.state.maintenanceReason = null;
		}
	}
}

export function isMaintenanceActiveNow(state: SiteControlState = store.state): boolean {
	if (!state.maintenance) return false;
	const now = Date.now();
	if (state.maintenanceStartAt) {
		const startMs = Date.parse(state.maintenanceStartAt);
		if (Number.isFinite(startMs) && now < startMs) return false;
	}
	if (state.maintenanceUntil) {
		const untilMs = Date.parse(state.maintenanceUntil);
		if (Number.isFinite(untilMs) && now >= untilMs) return false;
	}
	return true;
}

const HYDRATE_RETRY_BACKOFF_MS = 15_000;
let lastHydrateFailAt = 0;

export async function hydrateSiteControls(): Promise<SiteControlState> {
	if (store.hydrated || !hasDatabase()) {
		checkMaintenanceExpiry();
		return { ...store.state };
	}
	if (lastHydrateFailAt > 0 && Date.now() - lastHydrateFailAt < HYDRATE_RETRY_BACKOFF_MS) {
		checkMaintenanceExpiry();
		return { ...store.state };
	}
	try {
		const prisma = getPrisma();
		const [maint, lock, fShop, fShips, bannerEv] = await Promise.all([
			prisma.auditEvent.findFirst({
				where: { domain: 'admin', action: 'admin.maintenance' },
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
				select: { details: true }
			}),
			prisma.auditEvent.findFirst({
				where: { domain: 'admin', action: 'admin.lockdown' },
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
				select: { details: true }
			}),
			prisma.auditEvent.findFirst({
				where: { domain: 'admin', action: 'admin.freeze_shop' },
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
				select: { details: true }
			}),
			prisma.auditEvent.findFirst({
				where: { domain: 'admin', action: 'admin.freeze_ships' },
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
				select: { details: true }
			}),
			prisma.auditEvent.findFirst({
				where: { domain: 'admin', action: 'admin.banner' },
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
				select: { details: true }
			})
		]);

		if (maint?.details && typeof maint.details === 'object') {
			const d = maint.details as {
				enabled?: unknown;
				startAt?: unknown;
				until?: unknown;
				reason?: unknown;
			};
			store.state.maintenance = Boolean(d.enabled);
			store.state.maintenanceStartAt = typeof d.startAt === 'string' ? d.startAt : null;
			store.state.maintenanceUntil = typeof d.until === 'string' ? d.until : null;
			store.state.maintenanceReason = typeof d.reason === 'string' ? d.reason : null;
		}
		if (lock?.details && typeof lock.details === 'object') {
			store.state.lockdown = Boolean((lock.details as { enabled?: unknown }).enabled);
		}
		if (fShop?.details && typeof fShop.details === 'object') {
			store.state.freezeShop = Boolean((fShop.details as { enabled?: unknown }).enabled);
		}
		if (fShips?.details && typeof fShips.details === 'object') {
			store.state.freezeShips = Boolean((fShips.details as { enabled?: unknown }).enabled);
		}
		if (bannerEv?.details && typeof bannerEv.details === 'object') {
			const t = (bannerEv.details as { text?: unknown }).text;
			store.state.banner = typeof t === 'string' && t.trim() ? t.trim() : null;
		}
		store.hydrated = true;
		lastHydrateFailAt = 0;
	} catch {
		// ignore if audit_events is unavailable (keep hydrated=false to retry after backoff)
		lastHydrateFailAt = Date.now();
	}
	checkMaintenanceExpiry();
	return { ...store.state };
}

export function getSiteControlState(): SiteControlState {
	checkMaintenanceExpiry();
	return { ...store.state };
}

export async function executeBigAdminAction(params: {
	user: SessionUser;
	url: URL;
	action: BigAdminAction;
	assertion: AssertionPayload;
	currentSessionToken?: string;
	payload?: {
		enabled?: boolean;
		startAt?: string | null;
		durationMinutes?: number | null;
		reason?: string | null;
		text?: string | null;
	};
}): Promise<
	| { ok: true; state: SiteControlState; message: string }
	| { ok: false; error: string; status: number }
> {
	await hydrateSiteControls();

	const verified = await verifyPasskeyAssertion(params.user, params.url, params.assertion);
	if (!verified.ok) {
		return { ok: false, error: verified.error, status: 403 };
	}

	const actorId = params.user.slackId || String(params.user.id);
	let message = '';

	switch (params.action) {
		case 'maintenance': {
			const enabled =
				typeof params.payload?.enabled === 'boolean'
					? params.payload.enabled
					: !store.state.maintenance;
			let startAt: string | null = null;
			if (enabled && typeof params.payload?.startAt === 'string' && params.payload.startAt) {
				const parsedStart = Date.parse(params.payload.startAt);
				if (Number.isFinite(parsedStart) && parsedStart > Date.now()) {
					startAt = new Date(parsedStart).toISOString();
				}
			}
			const baseMs = startAt ? Date.parse(startAt) : Date.now();
			const mins =
				enabled && typeof params.payload?.durationMinutes === 'number' && params.payload.durationMinutes > 0
					? Math.min(60 * 24 * 7, Math.round(params.payload.durationMinutes))
					: null;
			const until = enabled && mins ? new Date(baseMs + mins * 60_000).toISOString() : null;
			const reason = enabled ? (params.payload?.reason ?? '').trim().slice(0, 240) || null : null;

			store.state.maintenance = enabled;
			store.state.maintenanceStartAt = startAt;
			store.state.maintenanceUntil = until;
			store.state.maintenanceReason = reason;

			if (hasDatabase()) {
				await logEvent({
					actorType: 'staff',
					actorId,
					domain: 'admin',
					action: 'admin.maintenance',
					targetType: 'site',
					targetId: 'maintenance',
					details: { enabled, startAt, until, reason }
				});
			}
			message = enabled
				? startAt
					? `maintenance scheduled for ${new Date(startAt).toLocaleString()}.`
					: until
						? `maintenance enabled for ${mins}m.`
						: 'maintenance enabled indefinitely.'
				: 'maintenance disabled.';
			break;
		}
		case 'lockdown': {
			const enabled =
				typeof params.payload?.enabled === 'boolean'
					? params.payload.enabled
					: !store.state.lockdown;
			store.state.lockdown = enabled;
			if (hasDatabase()) {
				await logEvent({
					actorType: 'staff',
					actorId,
					domain: 'admin',
					action: 'admin.lockdown',
					targetType: 'site',
					targetId: 'lockdown',
					details: { enabled }
				});
			}
			message = enabled ? 'security lockdown enabled.' : 'security lockdown lifted.';
			break;
		}
		case 'freeze_shop': {
			const enabled =
				typeof params.payload?.enabled === 'boolean'
					? params.payload.enabled
					: !store.state.freezeShop;
			store.state.freezeShop = enabled;
			if (hasDatabase()) {
				await logEvent({
					actorType: 'staff',
					actorId,
					domain: 'admin',
					action: 'admin.freeze_shop',
					targetType: 'site',
					targetId: 'shop',
					details: { enabled }
				});
			}
			message = enabled ? 'shop orders & grant requests frozen.' : 'shop unfrozen.';
			break;
		}
		case 'freeze_ships': {
			const enabled =
				typeof params.payload?.enabled === 'boolean'
					? params.payload.enabled
					: !store.state.freezeShips;
			store.state.freezeShips = enabled;
			if (hasDatabase()) {
				await logEvent({
					actorType: 'staff',
					actorId,
					domain: 'admin',
					action: 'admin.freeze_ships',
					targetType: 'site',
					targetId: 'ships',
					details: { enabled }
				});
			}
			message = enabled ? 'ship submissions frozen.' : 'ship submissions unfrozen.';
			break;
		}
		case 'revoke_sessions': {
			let revoked = 0;
			if (hasDatabase()) {
				const keepId = params.currentSessionToken
					? crypto.createHash('sha256').update(params.currentSessionToken).digest('hex')
					: null;
				const res = await getPrisma().session.deleteMany({
					where: keepId ? { id: { not: keepId } } : undefined
				});
				revoked = res.count;
				await logEvent({
					actorType: 'staff',
					actorId,
					domain: 'admin',
					action: 'admin.revoke_sessions',
					targetType: 'site',
					targetId: 'sessions',
					details: { revoked }
				});
			}
			message = `revoked ${revoked} other active ${revoked === 1 ? 'session' : 'sessions'}.`;
			break;
		}
		case 'banner': {
			const text = (params.payload?.text ?? '').trim().slice(0, 240) || null;
			store.state.banner = text;
			if (hasDatabase()) {
				await logEvent({
					actorType: 'staff',
					actorId,
					domain: 'admin',
					action: 'admin.banner',
					targetType: 'site',
					targetId: 'banner',
					details: { text }
				});
			}
			message = text ? 'site banner updated.' : 'site banner cleared.';
			break;
		}
	}

	const actorName =
		`${params.user.firstName} ${params.user.lastName}`.trim() ||
		params.user.slackUsername ||
		params.user.email;
	void notifyStaffBigAction({
		actorSlackId: params.user.slackId,
		actorName,
		action: params.action,
		summary: message,
		pingChannel: params.action !== 'banner'
	});

	return { ok: true, state: { ...store.state }, message };
}

export async function executeQuickAdminOp(
	user: SessionUser,
	op: Exclude<QuickAdminOp, 'view_as_maker'>
): Promise<{ ok: true; message: string }> {
	const actorId = user.slackId || String(user.id);
	if (op === 'release_claims') {
		let count = 0;
		if (hasDatabase()) {
			const res = await getPrisma().reviewClaim.deleteMany();
			count = res.count;
			await logEvent({
				actorType: 'staff',
				actorId,
				domain: 'admin',
				action: 'admin.release_claims',
				targetType: 'review_claims',
				targetId: 'all',
				details: { released: count }
			});
		}
		return { ok: true, message: `released ${count} review ${count === 1 ? 'claim' : 'claims'}.` };
	}

	// sync_emojis
	if (hasDatabase()) {
		await syncCachetEmojisToDb();
		await logEvent({
			actorType: 'staff',
			actorId,
			domain: 'admin',
			action: 'admin.sync_emojis',
			targetType: 'slack_emojis',
			targetId: 'cachet',
			details: {}
		});
	}
	return { ok: true, message: 'slack emoji cache synced.' };
}
