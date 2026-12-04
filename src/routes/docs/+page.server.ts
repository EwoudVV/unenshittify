import { marked } from 'marked';
import source from './docs.md?raw';
import type { PageServerLoad } from './$types';

// the docs only change when the site is rebuilt, so the page is made once, at build time
export const prerender = true;

const channels: Record<string, string> = {
	unenshittify: 'C0CLFFLE84B',
	'unenshittify-help': 'C0CP0037TEX'
};

// "Shipping and review" -> "shipping-and-review", used for the #links
function slug(title: string) {
	return title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

export const load: PageServerLoad = () => {
	// the comment at the top is a note for whoever edits docs.md, not for readers
	const text = source.replace(/<!--[\s\S]*?-->/g, '');

	// everything before the first "## " is the intro, then one section per "## "
	const [intro, ...parts] = text.split(/^## /m);
	const sections = parts.map((part, i) => {
		const end = part.indexOf('\n');
		const title = part.slice(0, end).trim();
		return { num: i + 1, title, id: slug(title), body: part.slice(end + 1) };
	});

	// markdown -> html, then the links docs.md doesn't spell out
	const render = (markdown: string) =>
		marked
			.parse(markdown, { async: false })
			.replace(/\bsection (\d+)\b/gi, (match, n: string) => {
				const target = sections[Number(n) - 1];
				return target ? `<a href="#${target.id}">${match}</a>` : match;
			})
			.replace(/the tiers section/g, '<a href="#screws-and-tiers">$&</a>')
			.replace(/#(unenshittify(?:-help)?)(?![\w-])/g, (match, name: string) => {
				const id = channels[name];
				return id ? `<a href="https://hackclub.slack.com/archives/${id}">${match}</a>` : match;
			});

	return {
		intro: render(intro),
		sections: sections.map(({ body, ...section }) => ({ ...section, html: render(body) }))
	};
};
