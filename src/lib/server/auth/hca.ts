import { z } from 'zod';

/**
 * talking to hack club auth (auth.hackclub.com), a normal oauth / openid connect server.
 * the endpoints are in https://auth.hackclub.com/.well-known/openid-configuration
 */

/** what the app asks for. birthday and address only come once hq makes the app official */
export const HCA_SCOPES = 'openid profile email name slack_id verification_status';

/** hca only fills in the address (and then keeps it in sync) once the app asks for it */
export const HCA_SENDS_ADDRESS = HCA_SCOPES.split(' ').includes('address');

export interface HcaConfig {
	/** https://auth.hackclub.com, without a trailing slash */
	baseUrl: string;
	clientId: string;
	clientSecret: string;
}

export class HcaError extends Error {
	override name = 'HcaError';
}

const TIMEOUT_MS = 10_000;

/** where to send someone to log in. state comes back on the callback and has to match */
export function buildAuthorizeUrl(config: HcaConfig, redirectUri: string, state: string): string {
	const url = new URL(`${config.baseUrl}/oauth/authorize`);
	url.searchParams.set('response_type', 'code');
	url.searchParams.set('client_id', config.clientId);
	url.searchParams.set('redirect_uri', redirectUri);
	url.searchParams.set('scope', HCA_SCOPES);
	url.searchParams.set('state', state);
	return url.toString();
}

const tokenSchema = z.object({ access_token: z.string().min(1) });

/** trades the code from the callback for an access token. the token is only used once, right after */
export async function exchangeCode(
	config: HcaConfig,
	code: string,
	redirectUri: string,
	fetchFn: typeof fetch = fetch
): Promise<string> {
	const res = await fetchFn(`${config.baseUrl}/oauth/token`, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'application/json'
		},
		body: new URLSearchParams({
			grant_type: 'authorization_code',
			code,
			redirect_uri: redirectUri,
			client_id: config.clientId,
			client_secret: config.clientSecret
		}),
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!res.ok) {
		throw new HcaError(`token exchange failed with ${res.status}`);
	}
	const parsed = tokenSchema.safeParse(await res.json().catch(() => null));
	if (!parsed.success) {
		throw new HcaError('token response had no access_token');
	}
	return parsed.data.access_token;
}

const addressSchema = z
	.object({
		formatted: z.string().nullish(),
		street_address: z.string().nullish(),
		line1: z.string().nullish(),
		line2: z.string().nullish(),
		locality: z.string().nullish(),
		city: z.string().nullish(),
		region: z.string().nullish(),
		state: z.string().nullish(),
		postal_code: z.string().nullish(),
		zip_code: z.string().nullish(),
		country: z.string().nullish()
	})
	.nullish();

const userInfoSchema = z.object({
	/** hack club's id for the person, like ident!abc123. never changes */
	sub: z.string().min(1),
	email: z.string().min(1),
	name: z.string().nullish(),
	given_name: z.string().nullish(),
	family_name: z.string().nullish(),
	slack_id: z.string().nullish(),
	/** verified, pending, needs_submission or ineligible */
	verification_status: z.string().nullish(),
	ysws_eligible: z.boolean().nullish(),
	birthdate: z.string().nullish(),
	birthday: z.string().nullish(),
	address: addressSchema
});

export type HcaUserInfo = z.infer<typeof userInfoSchema>;

export async function fetchUserInfo(
	config: HcaConfig,
	accessToken: string,
	fetchFn: typeof fetch = fetch
): Promise<HcaUserInfo> {
	const res = await fetchFn(`${config.baseUrl}/oauth/userinfo`, {
		headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!res.ok) {
		throw new HcaError(`userinfo failed with ${res.status}`);
	}
	const parsed = userInfoSchema.safeParse(await res.json().catch(() => null));
	if (!parsed.success) {
		throw new HcaError('userinfo had no sub or email');
	}
	return parsed.data;
}

/** only people hack club verified (id checked, 13-18) can ship */
export function isYswsEligible(
	info: Pick<HcaUserInfo, 'verification_status' | 'ysws_eligible'>
): boolean {
	return info.verification_status === 'verified' && info.ysws_eligible === true;
}

/** first and last name, falling back to splitting the full name */
export function splitName(info: Pick<HcaUserInfo, 'name' | 'given_name' | 'family_name'>): {
	first: string;
	last: string;
} {
	const first = info.given_name?.trim();
	const last = info.family_name?.trim();
	if (first || last) {
		return { first: first ?? '', last: last ?? '' };
	}
	const [head = '', ...rest] = (info.name ?? '').trim().split(/\s+/);
	return { first: head, last: rest.join(' ') };
}
