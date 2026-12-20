import { building, dev } from '$app/env';
import { DATABASE_URL } from '$app/env/private';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { staffAccess } from '#lib/server/access.ts';
import { installAppLog, record as recordAppLog } from '#lib/server/appLog.ts';
import { hasDatabase } from '#lib/server/auth/config.ts';
import {
	clearSessionCookie,
	SESSION_COOKIE,
	setSessionCookie,
	toSessionUser,
	validateSession
} from '#lib/server/auth/session.ts';
import { startEmojiSync, stopEmojiSync } from '#lib/server/emojis.ts';
import { checkKairosKey } from '#lib/server/hours.ts';
import { startSweeping, stopSweeping } from '#lib/server/invite.ts';
import { recordCrashReport, recordNetworkRequest } from '#lib/server/networkMetrics.ts';
import { disconnectPrisma, seedInitialTeamMembers } from '#lib/server/prisma.ts';
import { importLegacyRsvpsIfPresent } from '#lib/server/rsvps.ts';
import { hydrateSiteControls, isMaintenanceActiveNow } from '#lib/server/siteControls.ts';
import {
	startSlackSocketModeIfConfigured,
	stopSlackSocketMode
} from '#lib/server/tickets/runtime.ts';

// on a restart, systemd sends SIGTERM. adapter-bun then stops taking requests and emits
// 'sveltekit:shutdown', but the slack socket and the database connection would keep the
// process alive until systemd kills it. so close them and exit.
// `vite dev` never emits this event, and the flag keeps reloads from adding more listeners
function exitCleanlyOnShutdown() {
	const global = globalThis as { shutdownHooked?: boolean };
	if (global.shutdownHooked) return;
	global.shutdownHooked = true;

	process.once('sveltekit:shutdown', async (reason: string) => {
		// if closing something hangs, go anyway
		setTimeout(() => process.exit(0), 5000).unref();
		stopSweeping();
		stopEmojiSync();
		await Promise.allSettled([stopSlackSocketMode(), disconnectPrisma()]);
		console.log(`shut down cleanly (${reason})`);
		process.exit(0);
	});
}

// copy everything the site logs into the admin log page (/admin/logs) from the very start
if (!building) {
	installAppLog();
}

// Eagerly begin Cachet emoji sync as soon as the server hooks module loads (idempotent).
if (!building) {
	startEmojiSync();
}

// runs once when the server starts
export const init: ServerInit = async () => {
	if (building) return;
	exitCleanlyOnShutdown();

	if (DATABASE_URL ?? process.env.DATABASE_URL) {
		// separate steps, so one failing doesn't skip the others
		try {
			await seedInitialTeamMembers();
		} catch (err) {
			console.error('Seeding initial team members failed:', err);
		}
		try {
			const imported = await importLegacyRsvpsIfPresent();
			if (imported > 0) {
				console.log(`Imported ${imported} legacy RSVP(s) into PostgreSQL`);
			}
		} catch (err) {
			console.error('Legacy RSVP import failed:', err);
		}
		startSweeping();
	} else {
		console.warn('DATABASE_URL is not set; skipping RSVP sweep and DB seed.');
	}

	startEmojiSync();

	// not awaited: socket mode keeps retrying while slack is unreachable, and the site
	// shouldn't wait for that. it catches and logs its own errors
	void startSlackSocketModeIfConfigured();

	// not awaited either: a slow kairos shouldnt hold up the start. if theres a kairos key and
	// kairos says no to it, this logs it loudly. it never throws
	void checkKairosKey();
};

// runs on every request
export const handle: Handle = async ({ event, resolve }) => {
	const startedAt = performance.now();
	// who's logged in. only asks the database when there's a session cookie
	event.locals.user = null;
	const token = event.cookies.get(SESSION_COOKIE);
	if (token && hasDatabase()) {
		try {
			const session = await validateSession(token);
			if (session) {
				event.locals.user = toSessionUser(session.user);
				if (session.renewed) {
					setSessionCookie(event.cookies, token, session.expiresAt, !dev);
				}
			} else {
				clearSessionCookie(event.cookies, !dev);
			}
		} catch (err) {
			// database trouble: treat them as logged out for this page, but keep the cookie
			console.error('session check failed:', err);
		}
	}

	const controls = await hydrateSiteControls();
	const path = event.url.pathname;

	if (event.locals.user?.bannedAt) {
		const isAllowedForBanned =
			path === '/' ||
			path === '/docs' ||
			path.startsWith('/docs/') ||
			path === '/banned' ||
			path === '/auth/logout' ||
			path === '/api/health' ||
			path.startsWith('/fonts/') ||
			path.startsWith('/photos/') ||
			path === '/favicon.svg' ||
			path === '/mascot.svg';
		if (!isAllowedForBanned) {
			if (path.startsWith('/api/')) {
				return new Response(JSON.stringify({ error: 'banned' }), {
					status: 403,
					headers: { 'content-type': 'application/json' }
				});
			}
			return new Response(null, {
				status: 303,
				headers: { location: '/banned', 'cache-control': 'no-store' }
			});
		}
	}
	const isBypassPath =
		path === '/maintenance' ||
		path.startsWith('/maintenance/') ||
		path.startsWith('/auth') ||
		path === '/api/health' ||
		path.startsWith('/fonts') ||
		path === '/favicon.svg';

	if (!isBypassPath && (isMaintenanceActiveNow(controls) || controls.lockdown)) {
		const isAdmin =
			event.locals.user && hasDatabase()
				? (await staffAccess(event.locals.user).catch(() => null))?.admin === true
				: false;
		if (!isAdmin) {
			if (path.startsWith('/api/')) {
				return new Response(
					JSON.stringify({
						error: controls.lockdown ? 'site_lockdown' : 'maintenance',
						until: controls.maintenanceUntil
					}),
					{
						status: 503,
						headers: { 'content-type': 'application/json', 'retry-after': '300' }
					}
				);
			}
			const next = `${path}${event.url.search}`;
			return new Response(null, {
				status: 307,
				headers: {
					location: `/maintenance?next=${encodeURIComponent(next)}`,
					'cache-control': 'no-store'
				}
			});
		}
	}

	if (
		event.request.method !== 'GET' &&
		event.request.method !== 'HEAD' &&
		(controls.freezeShop || controls.freezeShips)
	) {
		const isShopMut =
			controls.freezeShop && (path.startsWith('/shop') || path.startsWith('/api/shop'));
		const isShipMut = controls.freezeShips && /^\/projects\/\d+\/ship/.test(path);
		if (isShopMut || isShipMut) {
			const isAdmin =
				event.locals.user && hasDatabase()
					? (await staffAccess(event.locals.user).catch(() => null))?.admin === true
					: false;
			if (!isAdmin) {
				return new Response(
					JSON.stringify({
						error: isShopMut ? 'shop_frozen' : 'ships_frozen'
					}),
					{ status: 503, headers: { 'content-type': 'application/json' } }
				);
			}
		}
	}

	const response = await resolve(event);
	try {
		let clientIp =
			event.request.headers.get('cf-connecting-ip')?.trim() ||
			event.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
			event.request.headers.get('x-real-ip')?.trim() ||
			'';
		if (!clientIp) {
			try {
				clientIp = event.getClientAddress();
			} catch {
				clientIp = '';
			}
		}
		recordNetworkRequest({
			path: event.url.pathname,
			method: event.request.method,
			status: response.status,
			durationMs: performance.now() - startedAt,
			referer: event.request.headers.get('referer'),
			siteOrigin: event.url.origin,
			headers: event.request.headers,
			clientIp,
			utmSource: event.url.searchParams.get('utm_source')
		});
	} catch {
		// telemetry must never break a request
	}
	// no other site can show this page in a frame (and trick people into clicking rsvp there)
	response.headers.set('content-security-policy', "frame-ancestors 'none'");
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	return response;
};

export const handleError: HandleServerError = async ({ error, event }) => {
	const errObj = error instanceof Error ? error : null;
	const status =
		typeof (error as { status?: unknown })?.status === 'number'
			? (error as { status: number }).status
			: 500;
	// handleError doesn't print anything itself, so keep server errors in the admin log and stderr
	if (status >= 500) {
		console.error(`${status} ${event.request.method} ${event.url.pathname}`, error);
		recordAppLog(
			'error',
			`${status} ${event.request.method} ${event.url.pathname}`,
			errObj?.stack ?? errObj?.message ?? String(error)
		);
	}
	void recordCrashReport({
		status,
		message: errObj?.message || 'Internal server error',
		path: event.url.pathname,
		previousPath: event.request.headers.get('referer'),
		action: `${event.request.method} ${event.url.pathname}${event.url.search}`,
		stack: errObj?.stack ?? null,
		userId: event.locals.user?.id ?? null,
		userAgent: event.request.headers.get('user-agent')
	}).catch(() => {});
};
