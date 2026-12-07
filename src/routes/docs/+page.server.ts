import { marked } from 'marked';
import { loadWorkspaceShell } from '#lib/server/workspaceShell.ts';
import source from './docs.md?raw';
import type { PageServerLoad } from './$types';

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

// the docs only change when the site is rebuilt, so parse docs.md once at module load
const text = source.replace(/<!--[\s\S]*?-->/g, '');
const [introRaw, ...parts] = text.split(/^## /m);
const parsedSections = parts.map((part, i) => {
	const end = part.indexOf('\n');
	const title = part.slice(0, end).trim();
	return { num: i + 1, title, id: slug(title), body: part.slice(end + 1) };
});

const render = (markdown: string) =>
	marked
		.parse(markdown, { async: false })
		.replace(/\bsection (\d+)\b/gi, (match, n: string) => {
			const target = parsedSections[Number(n) - 1];
			return target ? `<a href="#${target.id}">${match}</a>` : match;
		})
		.replace(/the tiers section/g, '<a href="#rolls-and-tiers">$&</a>')
		.replace(/#(unenshittify(?:-help)?)(?![\w-])/g, (match, name: string) => {
			const id = channels[name];
			return id ? `<a href="https://hackclub.slack.com/archives/${id}">${match}</a>` : match;
		});

const intro = render(introRaw);
const sections = parsedSections.map(({ body, ...section }) => ({
	...section,
	html: render(body)
}));

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	if (locals.user) {
		setHeaders({ 'cache-control': 'private, no-store' });
	}
	const shell = await loadWorkspaceShell(locals);
	return {
		signedIn: shell.signedIn,
		shell,
		intro,
		sections
	};
};
