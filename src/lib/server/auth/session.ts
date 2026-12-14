import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import type { User } from '@prisma/client';
import { getPrisma } from '../prisma.ts';

export const SESSION_COOKIE = 'session';

const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;

/** what pages get to know about whoever is logged in (locals.user) */
export interface SessionUser {
	id: number;
	firstName: string;
	lastName: string;
	email: string;
	slackId: string | null;
	slackUsername: string | null;
	slackAvatarUrl: string | null;
	verificationStatus: string | null;
	yswsEligible: boolean;
	/** their hackatime user id, once they linked it. hours are read with it */
	hackatimeId: string | null;
	bannedAt: Date | null;
}

export function toSessionUser(user: User): SessionUser {
	return {
		id: user.id,
		firstName: user.firstName,
		lastName: user.lastName,
		email: user.email,
		slackId: user.slackId,
		slackUsername: user.slackUsername,
		slackAvatarUrl: user.slackAvatarUrl,
		verificationStatus: user.verificationStatus,
		yswsEligible: user.yswsEligible,
		hackatimeId: user.hackatimeId,
		bannedAt: user.bannedAt
	};
}

/** 32 random bytes, base64url. this goes in the cookie */
export function newSessionToken(): string {
	return randomBytes(32).toString('base64url');
}

/** what goes in the database instead of the token */
export function hashSessionToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

export async function createSession(userId: number): Promise<{ token: string; expiresAt: Date }> {
	const token = newSessionToken();
	const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY_MS);
	await getPrisma().session.create({
		data: { id: hashSessionToken(token), userId, expiresAt }
	});
	return { token, expiresAt };
}

/**
 * the logged in user for a cookie token, or null. sessions last 30 days, and using the site
 * with less than 15 left pushes them back to 30 (renewed = the cookie needs the new date too)
 */
export async function validateSession(
	token: string
): Promise<{ user: User; expiresAt: Date; renewed: boolean } | null> {
	if (!TOKEN_SHAPE.test(token)) return null;
	const prisma = getPrisma();
	const id = hashSessionToken(token);
	const session = await prisma.session.findUnique({ where: { id }, include: { user: true } });
	if (!session) return null;

	const now = Date.now();
	if (session.expiresAt.getTime() <= now) {
		await prisma.session.deleteMany({ where: { id } });
		return null;
	}
	if (session.expiresAt.getTime() - now < (SESSION_DAYS / 2) * DAY_MS) {
		const expiresAt = new Date(now + SESSION_DAYS * DAY_MS);
		await prisma.session.update({ where: { id }, data: { expiresAt } });
		return { user: session.user, expiresAt, renewed: true };
	}
	return { user: session.user, expiresAt: session.expiresAt, renewed: false };
}

export async function deleteSession(token: string): Promise<void> {
	if (!TOKEN_SHAPE.test(token)) return;
	await getPrisma().session.deleteMany({ where: { id: hashSessionToken(token) } });
}

export function setSessionCookie(
	cookies: Cookies,
	token: string,
	expiresAt: Date,
	secure: boolean
): void {
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure,
		expires: expiresAt
	});
}

export function clearSessionCookie(cookies: Cookies, secure: boolean): void {
	cookies.delete(SESSION_COOKIE, { path: '/', httpOnly: true, sameSite: 'lax', secure });
}
