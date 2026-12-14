function toBase64Url(buf: ArrayBuffer | Uint8Array): string {
	const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
	let binary = '';
	for (let i = 0; i < bytes.length; i++) {
		binary += String.fromCharCode(bytes[i]);
	}
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): ArrayBuffer {
	const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
	const binary = atob(padded);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes.buffer;
}

export async function registerAdminPasskey(name: string): Promise<{
	ok: boolean;
	error?: string;
	passkey?: { id: string; name: string; createdAt: string };
}> {
	if (typeof window === 'undefined' || !window.PublicKeyCredential) {
		return { ok: false, error: 'passkeys are not supported in this browser.' };
	}

	let optRes = await fetch('/api/admin/passkeys/register/options', { method: 'POST' });
	if (optRes.status === 403) {
		const errBody = (await optRes.json().catch(() => null)) as {
			error?: string;
			requiresExistingPasskey?: boolean;
		} | null;
		if (errBody?.requiresExistingPasskey) {
			const auth = await authenticateAdminPasskey();
			if (!auth.ok) {
				return { ok: false, error: auth.error };
			}
			optRes = await fetch('/api/admin/passkeys/register/options', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ assertion: auth.assertion })
			});
		}
	}
	if (!optRes.ok) {
		const errBody = (await optRes.json().catch(() => null)) as { error?: string } | null;
		return { ok: false, error: errBody?.error ?? 'could not start passkey registration.' };
	}
	const opts = (await optRes.json()) as {
		challenge: string;
		rp: PublicKeyCredentialRpEntity;
		user: { id: string; name: string; displayName: string };
		pubKeyCredParams: PublicKeyCredentialParameters[];
		timeout: number;
		attestation: AttestationConveyancePreference;
		excludeCredentials: { id: string; type: 'public-key'; transports?: string[] }[];
		authenticatorSelection: AuthenticatorSelectionCriteria;
	};

	let cred: PublicKeyCredential | null;
	try {
		cred = (await navigator.credentials.create({
			publicKey: {
				challenge: fromBase64Url(opts.challenge),
				rp: opts.rp,
				user: {
					id: fromBase64Url(opts.user.id),
					name: opts.user.name,
					displayName: opts.user.displayName
				},
				pubKeyCredParams: opts.pubKeyCredParams,
				timeout: opts.timeout,
				attestation: opts.attestation,
				excludeCredentials: opts.excludeCredentials.map((c) => ({
					id: fromBase64Url(c.id),
					type: c.type,
					transports: c.transports as AuthenticatorTransport[] | undefined
				})),
				authenticatorSelection: opts.authenticatorSelection
			}
		})) as PublicKeyCredential | null;
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : 'passkey prompt was cancelled.'
		};
	}

	if (!cred) {
		return { ok: false, error: 'passkey creation was cancelled.' };
	}

	const response = cred.response as AuthenticatorAttestationResponse;
	const spki = response.getPublicKey?.();
	if (!spki) {
		return { ok: false, error: 'browser did not expose public key (spki).' };
	}

	const verifyRes = await fetch('/api/admin/passkeys/register/verify', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			id: cred.id,
			name,
			clientDataJSON: toBase64Url(response.clientDataJSON),
			publicKey: toBase64Url(spki),
			algorithm: response.getPublicKeyAlgorithm?.() ?? -7,
			transports: response.getTransports?.() ?? []
		})
	});

	const body = (await verifyRes.json()) as {
		ok?: boolean;
		error?: string;
		passkey?: { id: string; name: string; createdAt: string };
	};
	if (!verifyRes.ok || !body.ok) {
		return { ok: false, error: body.error ?? 'passkey verification failed.' };
	}
	return { ok: true, passkey: body.passkey };
}

export async function authenticateAdminPasskey(): Promise<
	| {
			ok: true;
			assertion: {
				id: string;
				clientDataJSON: string;
				authenticatorData: string;
				signature: string;
			};
	  }
	| { ok: false; error: string; noPasskeys?: boolean }
> {
	if (typeof window === 'undefined' || !window.PublicKeyCredential) {
		return { ok: false, error: 'passkeys are not supported in this browser.' };
	}

	const optRes = await fetch('/api/admin/passkeys/auth/options', { method: 'POST' });
	const optBody = (await optRes.json()) as {
		ok?: boolean;
		error?: string;
		options?: {
			challenge: string;
			rpId: string;
			timeout: number;
			userVerification: UserVerificationRequirement;
			allowCredentials: { id: string; type: 'public-key'; transports?: string[] }[];
		};
	};

	if (!optRes.ok || !optBody.ok || !optBody.options) {
		return {
			ok: false,
			error:
				optBody.error === 'no_passkeys'
					? 'no passkey registered yet. add one in settings -> account first.'
					: (optBody.error ?? 'could not start passkey check.'),
			noPasskeys: optBody.error === 'no_passkeys'
		};
	}

	const opts = optBody.options;
	let cred: PublicKeyCredential | null;
	try {
		cred = (await navigator.credentials.get({
			publicKey: {
				challenge: fromBase64Url(opts.challenge),
				rpId: opts.rpId,
				timeout: opts.timeout,
				userVerification: opts.userVerification,
				allowCredentials: opts.allowCredentials.map((c) => ({
					id: fromBase64Url(c.id),
					type: c.type,
					transports: c.transports as AuthenticatorTransport[] | undefined
				}))
			}
		})) as PublicKeyCredential | null;
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : 'passkey prompt was cancelled.'
		};
	}

	if (!cred) {
		return { ok: false, error: 'passkey verification was cancelled.' };
	}

	const response = cred.response as AuthenticatorAssertionResponse;
	return {
		ok: true,
		assertion: {
			id: cred.id,
			clientDataJSON: toBase64Url(response.clientDataJSON),
			authenticatorData: toBase64Url(response.authenticatorData),
			signature: toBase64Url(response.signature)
		}
	};
}
