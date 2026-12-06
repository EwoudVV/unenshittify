import { json } from '@sveltejs/kit';
import { lookupSlackEmojis, searchSlackEmojis } from '#lib/server/emojis.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const namesParam = url.searchParams.get('names');
	if (namesParam !== null) {
		const names = namesParam
			.split(',')
			.map((n) => n.trim())
			.filter(Boolean);
		const emojis = await lookupSlackEmojis(names);
		return json(
			{ emojis },
			{
				headers: {
					'cache-control': 'public, max-age=300, stale-while-revalidate=600'
				}
			}
		);
	}

	const query = url.searchParams.get('q') ?? '';
	const rawLimit = Number(url.searchParams.get('limit') ?? '24');
	const limit = Number.isFinite(rawLimit) ? rawLimit : 24;
	const items = await searchSlackEmojis(query, limit);
	return json(
		{ items },
		{
			headers: {
				'cache-control': 'public, max-age=120'
			}
		}
	);
};
