import { json } from '@sveltejs/kit';
import { dev } from '$app/env';
import { requireStaff } from '#lib/server/access.ts';
import { logEvent } from '#lib/server/audit.ts';
import { invalidateUserSessionCache, SESSION_COOKIE } from '#lib/server/auth/session.ts';
import { verifyPasskeyAssertion, type AssertionPayload } from '#lib/server/passkeys.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import {
	executeBigAdminAction,
	executeQuickAdminOp,
	hydrateSiteControls,
	type BigAdminAction
} from '#lib/server/siteControls.ts';
import type { RequestHandler } from './$types';

const VIEW_AS_MAKER_COOKIE = 'ue_view_as_maker';

const BIG_ACTIONS = new Set<string>([
	'maintenance',
	'lockdown',
	'freeze_shop',
	'freeze_ships',
	'revoke_sessions',
	'banner'
]);

export const GET: RequestHandler = async ({ locals, cookies }) => {
	await requireStaff(locals, 'admin');
	const state = await hydrateSiteControls();
	return json(
		{
			...state,
			viewAsMaker: cookies.get(VIEW_AS_MAKER_COOKIE) === '1'
		},
		{ headers: { 'cache-control': 'no-store' } }
	);
};

export const POST: RequestHandler = async ({ locals, request, url, cookies }) => {
	const { user } = await requireStaff(locals, 'admin');
	const body = (await request.json().catch(() => null)) as {
		action?: string;
		assertion?: AssertionPayload;
		payload?: {
			enabled?: boolean;
			startAt?: string | null;
			durationMinutes?: number | null;
			reason?: string | null;
			text?: string | null;
			targetUserId?: number;
		};
	} | null;

	if (!body?.action) {
		return json({ ok: false, error: 'missing action.' }, { status: 400 });
	}

	if (body.action === 'ban_user' || body.action === 'unban_user') {
		if (!body.assertion) {
			return json({ ok: false, error: 'passkey confirmation required.' }, { status: 403 });
		}
		const verified = await verifyPasskeyAssertion(user, url, body.assertion);
		if (!verified.ok) {
			return json({ ok: false, error: verified.error }, { status: 403 });
		}
		const targetUserId = Number(body.payload?.targetUserId);
		if (!Number.isSafeInteger(targetUserId) || targetUserId <= 0) {
			return json({ ok: false, error: 'invalid targetUserId.' }, { status: 400 });
		}
		if (targetUserId === user.id) {
			return json({ ok: false, error: 'cannot ban yourself.' }, { status: 400 });
		}
		const prisma = getPrisma();
		const targetUser = await prisma.user.findUnique({
			where: { id: targetUserId },
			select: { id: true, slackId: true }
		});
		if (!targetUser) {
			return json({ ok: false, error: 'user not found.' }, { status: 404 });
		}
		const isBan = body.action === 'ban_user';
		if (isBan && targetUser.slackId) {
			const member = await prisma.teamMember.findUnique({
				where: { slackUserId: targetUser.slackId },
				select: { roles: true }
			});
			if (member && member.roles.length > 0) {
				return json({ ok: false, error: 'cannot ban staff members.' }, { status: 403 });
			}
		}
		await prisma.user.update({
			where: { id: targetUserId },
			data: { bannedAt: isBan ? new Date() : null }
		});
		// sessions are cached for a few seconds, so drop theirs too or a ban lags behind
		invalidateUserSessionCache(targetUserId);
		if (isBan) {
			await prisma.session.deleteMany({ where: { userId: targetUserId } });
		}
		await logEvent({
			actorType: 'staff',
			actorId: user.slackId || String(user.id),
			domain: 'admin',
			action: isBan ? 'admin.user_ban' : 'admin.user_unban',
			targetType: 'user',
			targetId: String(targetUserId),
			details: body.payload?.reason ? { reason: body.payload.reason } : undefined
		});
		return json({ ok: true, banned: isBan });
	}

	if (body.action === 'view_as_maker') {
		const next = cookies.get(VIEW_AS_MAKER_COOKIE) !== '1';
		if (next) {
			cookies.set(VIEW_AS_MAKER_COOKIE, '1', {
				path: '/',
				httpOnly: true,
				sameSite: 'lax',
				secure: !dev,
				maxAge: 60 * 60 * 4
			});
		} else {
			cookies.delete(VIEW_AS_MAKER_COOKIE, { path: '/' });
		}
		return json({
			ok: true,
			viewAsMaker: next,
			message: next ? 'maker preview enabled.' : 'exited maker preview.'
		});
	}

	if (body.action === 'release_claims' || body.action === 'sync_emojis') {
		const result = await executeQuickAdminOp(user, body.action);
		return json(result);
	}

	if (!BIG_ACTIONS.has(body.action)) {
		return json({ ok: false, error: 'unknown command.' }, { status: 400 });
	}

	if (!body.assertion) {
		return json({ ok: false, error: 'passkey confirmation required.' }, { status: 403 });
	}

	const result = await executeBigAdminAction({
		user,
		url,
		action: body.action as BigAdminAction,
		assertion: body.assertion,
		currentSessionToken: cookies.get(SESSION_COOKIE),
		payload: body.payload
	});

	if (!result.ok) {
		return json({ ok: false, error: result.error }, { status: result.status });
	}

	return json({
		ok: true,
		state: result.state,
		message: result.message
	});
};
