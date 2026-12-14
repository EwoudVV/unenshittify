import { json } from '@sveltejs/kit';
import { dev } from '$app/env';
import { requireStaff } from '#lib/server/access.ts';
import { SESSION_COOKIE } from '#lib/server/auth/session.ts';
import type { AssertionPayload } from '#lib/server/passkeys.ts';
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
		};
	} | null;

	if (!body?.action) {
		return json({ ok: false, error: 'missing action.' }, { status: 400 });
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
