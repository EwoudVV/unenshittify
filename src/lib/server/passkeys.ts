import crypto from 'node:crypto';
import { logEvent } from './audit.ts';
import type { SessionUser } from './auth/session.ts';
import { getPrisma } from './prisma.ts';

interface PasskeyChallenge {
	challenge: string;
	userId: number;
	purpose: 'register' | 'auth';
	rpId: string;
	origin: string;
	expiresAt: number;
}

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

const challenges = (() => {
	const g = globalThis as { __uePasskeyChallenges?: Map<string, PasskeyChallenge> };
	if (!g.__uePasskeyChallenges) {
		g.__uePasskeyChallenges = new Map();
	}
	return g.__uePasskeyChallenges;
})();

function sweepChallenges() {
	const now = Date.now();
	for (const [key, ch] of challenges.entries()) {
		if (ch.expiresAt <= now) challenges.delete(key);
	}
}

function storeChallenge(ch: PasskeyChallenge) {
	sweepChallenges();
	challenges.set(`${ch.purpose}:${ch.userId}:${ch.challenge}`, ch);
}

function consumeChallenge(
	purpose: 'register' | 'auth',
	userId: number,
	challenge: string
): PasskeyChallenge | null {
	sweepChallenges();
	const key = `${purpose}:${userId}:${challenge}`;
	const found = challenges.get(key) ?? null;
	if (found) challenges.delete(key);
	return found;
}

const regProofs = (() => {
	const g = globalThis as { __uePasskeyRegProofs?: Map<number, number> };
	if (!g.__uePasskeyRegProofs) {
		g.__uePasskeyRegProofs = new Map();
	}
	return g.__uePasskeyRegProofs;
})();

export function grantPasskeyRegProof(userId: number) {
	regProofs.set(userId, Date.now() + 5 * 60 * 1000);
}

export function hasPasskeyRegProof(userId: number): boolean {
	const exp = regProofs.get(userId);
	if (typeof exp !== 'number' || exp <= Date.now()) {
		regProofs.delete(userId);
		return false;
	}
	return true;
}

export function consumePasskeyRegProof(userId: number): boolean {
	const exp = regProofs.get(userId);
	regProofs.delete(userId);
	return typeof exp === 'number' && exp > Date.now();
}

export function rpIdFor(url: URL): string {
	return url.hostname;
}

export async function listUserPasskeys(userId: number) {
	return getPrisma().passkey.findMany({
		where: { userId },
		orderBy: { createdAt: 'desc' },
		select: {
			id: true,
			name: true,
			algorithm: true,
			transports: true,
			createdAt: true,
			lastUsedAt: true
		}
	});
}

export async function createRegistrationOptions(user: SessionUser, url: URL) {
	const rpId = rpIdFor(url);
	const challenge = crypto.randomBytes(32).toString('base64url');
	storeChallenge({
		challenge,
		userId: user.id,
		purpose: 'register',
		rpId,
		origin: url.origin,
		expiresAt: Date.now() + CHALLENGE_TTL_MS
	});

	const existing = await getPrisma().passkey.findMany({
		where: { userId: user.id },
		select: { id: true, transports: true }
	});

	const displayName = `${user.firstName} ${user.lastName}`.trim() || user.slackUsername || user.email;

	return {
		challenge,
		rp: { name: 'unenshittify admin', id: rpId },
		user: {
			id: Buffer.from(`ue-admin-${user.id}`, 'utf8').toString('base64url'),
			name: user.email,
			displayName
		},
		pubKeyCredParams: [
			{ type: 'public-key' as const, alg: -7 }, // ES256
			{ type: 'public-key' as const, alg: -257 } // RS256
		],
		timeout: 120_000,
		attestation: 'none' as const,
		excludeCredentials: existing.map((p) => ({
			id: p.id,
			type: 'public-key' as const,
			transports: p.transports
		})),
		authenticatorSelection: {
			residentKey: 'preferred' as const,
			userVerification: 'required' as const
		}
	};
}

export interface RegistrationPayload {
	id: string;
	name?: string;
	clientDataJSON: string;
	publicKey: string;
	algorithm?: number;
	transports?: string[];
}

export async function verifyAndSavePasskey(
	user: SessionUser,
	url: URL,
	payload: RegistrationPayload
): Promise<{ ok: true; passkey: { id: string; name: string; createdAt: string } } | { ok: false; error: string }> {
	if (!payload.id || !payload.clientDataJSON || !payload.publicKey) {
		return { ok: false, error: 'incomplete passkey registration payload.' };
	}

	let clientData: { type?: string; challenge?: string; origin?: string };
	try {
		clientData = JSON.parse(Buffer.from(payload.clientDataJSON, 'base64url').toString('utf8'));
	} catch {
		return { ok: false, error: 'invalid clientDataJSON.' };
	}

	if (clientData.type !== 'webauthn.create' || !clientData.challenge) {
		return { ok: false, error: 'invalid registration type.' };
	}

	const expected = consumeChallenge('register', user.id, clientData.challenge);
	if (!expected || expected.origin !== url.origin || expected.rpId !== rpIdFor(url)) {
		return { ok: false, error: 'registration challenge expired or origin mismatch.' };
	}
	if (clientData.origin !== expected.origin) {
		return { ok: false, error: 'origin mismatch.' };
	}

	try {
		crypto.createPublicKey({
			key: Buffer.from(payload.publicKey, 'base64url'),
			format: 'der',
			type: 'spki'
		});
	} catch {
		return { ok: false, error: 'unsupported passkey public key format.' };
	}

	const alg = payload.algorithm === -257 ? -257 : -7;
	const cleanName = (payload.name ?? '').trim().slice(0, 60) || 'admin passkey';
	const transports = Array.isArray(payload.transports)
		? payload.transports.filter((t): t is string => typeof t === 'string').slice(0, 8)
		: [];

	const saved = await getPrisma().passkey.create({
		data: {
			id: payload.id,
			userId: user.id,
			name: cleanName,
			publicKey: payload.publicKey,
			algorithm: alg,
			counter: 0,
			transports
		}
	});

	await logEvent({
		actorType: 'staff',
		actorId: user.slackId || String(user.id),
		domain: 'admin',
		action: 'admin.passkey_register',
		targetType: 'passkey',
		targetId: saved.id.slice(0, 16),
		details: { name: saved.name }
	});

	return {
		ok: true,
		passkey: {
			id: saved.id,
			name: saved.name,
			createdAt: saved.createdAt.toISOString()
		}
	};
}

export async function createAuthOptions(user: SessionUser, url: URL) {
	const existing = await getPrisma().passkey.findMany({
		where: { userId: user.id },
		select: { id: true, transports: true }
	});

	if (existing.length === 0) {
		return {
			ok: false as const,
			error: 'no_passkeys'
		};
	}

	const rpId = rpIdFor(url);
	const challenge = crypto.randomBytes(32).toString('base64url');
	storeChallenge({
		challenge,
		userId: user.id,
		purpose: 'auth',
		rpId,
		origin: url.origin,
		expiresAt: Date.now() + CHALLENGE_TTL_MS
	});

	return {
		ok: true as const,
		options: {
			challenge,
			rpId,
			timeout: 120_000,
			userVerification: 'required' as const,
			allowCredentials: existing.map((p) => ({
				id: p.id,
				type: 'public-key' as const,
				transports: p.transports
			}))
		}
	};
}

export interface AssertionPayload {
	id: string;
	clientDataJSON: string;
	authenticatorData: string;
	signature: string;
}

export async function verifyPasskeyAssertion(
	user: SessionUser,
	url: URL,
	assertion: AssertionPayload
): Promise<{ ok: true; passkeyId: string } | { ok: false; error: string }> {
	if (!assertion.id || !assertion.clientDataJSON || !assertion.authenticatorData || !assertion.signature) {
		return { ok: false, error: 'missing passkey assertion.' };
	}

	const passkey = await getPrisma().passkey.findFirst({
		where: { id: assertion.id, userId: user.id }
	});
	if (!passkey) {
		return { ok: false, error: 'passkey not found for this account.' };
	}

	const clientDataBuf = Buffer.from(assertion.clientDataJSON, 'base64url');
	let clientData: { type?: string; challenge?: string; origin?: string };
	try {
		clientData = JSON.parse(clientDataBuf.toString('utf8'));
	} catch {
		return { ok: false, error: 'invalid clientDataJSON.' };
	}

	if (clientData.type !== 'webauthn.get' || !clientData.challenge) {
		return { ok: false, error: 'invalid assertion type.' };
	}

	const expected = consumeChallenge('auth', user.id, clientData.challenge);
	if (!expected || expected.origin !== url.origin || expected.rpId !== rpIdFor(url)) {
		return { ok: false, error: 'passkey challenge expired or origin mismatch.' };
	}
	if (clientData.origin !== expected.origin) {
		return { ok: false, error: 'origin mismatch.' };
	}

	const authData = Buffer.from(assertion.authenticatorData, 'base64url');
	if (authData.length < 37) {
		return { ok: false, error: 'invalid authenticatorData.' };
	}

	const expectedRpHash = crypto.createHash('sha256').update(expected.rpId).digest();
	if (!crypto.timingSafeEqual(authData.subarray(0, 32), expectedRpHash)) {
		return { ok: false, error: 'rpId mismatch.' };
	}

	const flags = authData[32];
	const userPresent = (flags & 0x01) !== 0;
	const userVerified = (flags & 0x04) !== 0;
	if (!userPresent || !userVerified) {
		return { ok: false, error: 'user verification required.' };
	}

	const signCount = authData.readUInt32BE(33);
	if (passkey.counter > 0 && signCount > 0 && signCount <= passkey.counter) {
		return { ok: false, error: 'passkey counter check failed.' };
	}

	const clientDataHash = crypto.createHash('sha256').update(clientDataBuf).digest();
	const signedData = Buffer.concat([authData, clientDataHash]);
	const signatureBuf = Buffer.from(assertion.signature, 'base64url');

	let valid = false;
	try {
		const pubKey = crypto.createPublicKey({
			key: Buffer.from(passkey.publicKey, 'base64url'),
			format: 'der',
			type: 'spki'
		});
		if (passkey.algorithm === -7) {
			valid = crypto.verify('sha256', signedData, { key: pubKey, dsaEncoding: 'der' }, signatureBuf);
		} else {
			valid = crypto.verify('sha256', signedData, pubKey, signatureBuf);
		}
	} catch {
		valid = false;
	}

	if (!valid) {
		return { ok: false, error: 'invalid passkey signature.' };
	}

	await getPrisma().passkey.update({
		where: { id: passkey.id },
		data: {
			counter: Math.max(passkey.counter, signCount),
			lastUsedAt: new Date()
		}
	});

	return { ok: true, passkeyId: passkey.id };
}
