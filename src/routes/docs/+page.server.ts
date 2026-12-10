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

// photos from outernet, a hack club hackathon in 2023 (cc by 4.0, credited under each one).
// keyed by section id, so docs.md stays just text
const photos: Record<string, { src: string; alt: string }> = {
	software: {
		src: '/photos/outernet-63.webp',
		alt: 'someone coding on a laptop next to a little drawing machine they built'
	},
	hardware: {
		src: '/photos/outernet-45.webp',
		alt: 'a table covered in electronics, tools and parts, someone building'
	},
	'rolls-and-tiers': {
		src: '/photos/outernet-2.webp',
		alt: 'a table covered in hack club stickers'
	},
	ideas: { src: '/photos/outernet-72.webp', alt: 'a homemade pen plotter drawing a spiral' }
};

const intro = render(introRaw);
const sections = parsedSections.map(({ body, ...section }) => ({
	...section,
	html: render(body),
	photo: photos[section.id] ?? null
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
