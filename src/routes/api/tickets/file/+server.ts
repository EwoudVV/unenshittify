import { SLACK_BOT_TOKEN } from '$app/env/private';
import { error } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import type { RequestHandler } from './$types';

function isAllowedSlackFileHost(hostname: string): boolean {
	const host = hostname.toLowerCase();
	return (
		host === 'files.slack.com' ||
		host.endsWith('.slack.com') ||
		host.endsWith('.slack-edge.com')
	);
}

export const GET: RequestHandler = async ({ locals, url }) => {
	await requireStaff(locals, 'support');

	const rawUrl = url.searchParams.get('url')?.trim() ?? '';
	if (!rawUrl) throw error(400, 'missing file url');

	let parsed: URL;
	try {
		parsed = new URL(rawUrl);
	} catch {
		throw error(400, 'invalid file url');
	}

	if (parsed.protocol !== 'https:' || !isAllowedSlackFileHost(parsed.hostname)) {
		throw error(400, 'disallowed file host');
	}

	const token = (SLACK_BOT_TOKEN ?? '').trim();
	if (!token) {
		throw error(503, 'slack bot token not configured');
	}

	const upstream = await fetch(parsed.toString(), {
		headers: {
			Authorization: `Bearer ${token}`
		}
	});

	if (!upstream.ok || !upstream.body) {
		throw error(upstream.status === 404 ? 404 : 502, 'failed to fetch slack file');
	}

	const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
	const headers = new Headers({
		'Content-Type': contentType,
		'Cache-Control': 'private, max-age=300',
		'X-Content-Type-Options': 'nosniff'
	});

	if (url.searchParams.get('download') === '1') {
		const disposition = upstream.headers.get('content-disposition');
		if (disposition) headers.set('Content-Disposition', disposition);
	}

	return new Response(upstream.body, {
		status: 200,
		headers
	});
};
