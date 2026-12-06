import { renderMarkdown } from '#lib/markdown.ts';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import { MARKDOWN_SAMPLE } from '../catalog.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const slug = params.slug ?? '';
	if (slug !== 'markdown' && slug !== 'all') {
		return {
			markdownEmojis: {} as Record<string, string>,
			markdownSsrHtml: ''
		};
	}
	const markdownEmojis = await resolveMarkdownEmojis(MARKDOWN_SAMPLE);
	const markdownSsrHtml = renderMarkdown(MARKDOWN_SAMPLE, { emojis: markdownEmojis });
	return { markdownEmojis, markdownSsrHtml };
};
