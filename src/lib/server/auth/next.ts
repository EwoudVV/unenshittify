/**
 * where to go after logging in. only paths on this site, so a link like
 * /auth/login?next=https://evil.example can't bounce people somewhere else
 */
export function safeNext(next: string | null | undefined, fallback = '/account'): string {
	if (!next || !next.startsWith('/')) return fallback;
	let url: URL;
	try {
		url = new URL(next, 'http://site.invalid');
	} catch {
		return fallback;
	}
	// //evil.example and /\evil.example both parse to another host
	if (url.origin !== 'http://site.invalid') return fallback;
	// no going back into the login itself
	if (url.pathname.startsWith('/auth/')) return fallback;
	return `${url.pathname}${url.search}${url.hash}`;
}
