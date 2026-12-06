import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import { MARKDOWN_SAMPLE } from '../catalog.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const slug = params.slug ?? '';
	if (slug !== 'markdown' && slug !== 'all') {
		return { markdownEmojis: {} as Record<string, string> };
	}
	const markdownEmojis = await resolveMarkdownEmojis(MARKDOWN_SAMPLE);
	return { markdownEmojis };
};
