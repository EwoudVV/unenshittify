import { SLACK_BOT_TOKEN } from '$app/env/private';
import { error } from '@sveltejs/kit';
import { staffAccess } from '#lib/server/access.ts';
import type { RequestHandler } from './$types';

function isAllowedSlackFileUrl(parsed: URL): boolean {
	if (parsed.protocol !== 'https:') return false;
	const host = parsed.hostname.toLowerCase();
	return host === 'files.slack.com' && parsed.pathname.startsWith('/files-pri/');
}

export const GET: RequestHandler = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) throw error(404, 'Not found');
	const access = await staffAccess(user);
	if (!access.support && !access.pitchReview) throw error(404, 'Not found');

	const rawUrl = url.searchParams.get('url')?.trim() ?? '';
	if (!rawUrl) throw error(400, 'missing file url');

	let parsed: URL;
	try {
		parsed = new URL(rawUrl);
	} catch {
		throw error(400, 'invalid file url');
	}

	if (!isAllowedSlackFileUrl(parsed)) {
		throw error(400, 'disallowed file url');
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

	const isImage = contentType.toLowerCase().startsWith('image/') && !contentType.toLowerCase().includes('svg');
	const forceDownload = url.searchParams.get('download') === '1' || !isImage;
	if (forceDownload) {
		const upstreamDisp = upstream.headers.get('content-disposition');
		if (upstreamDisp && upstreamDisp.toLowerCase().startsWith('attachment')) {
			headers.set('Content-Disposition', upstreamDisp);
		} else {
			const rawName = parsed.pathname.split('/').pop() || 'file';
			const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_');
			headers.set('Content-Disposition', `attachment; filename="${safeName}"`);
		}
	}

	return new Response(upstream.body, {
		status: 200,
		headers
	});
};
