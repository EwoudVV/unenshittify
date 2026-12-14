import { requireStaff } from '#lib/server/access.ts';
import {
	parseIdKindFilter,
	parseSearchScope,
	searchAdminRecords,
	type IdKindFilter,
	type SearchScope
} from '#lib/server/adminSearch.ts';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import type { PageServerLoad } from './$types';

function parseSearchPrefix(raw: string): {
	mode: SearchScope | null;
	idKind: IdKindFilter | null;
	term: string;
} {
	const trimmed = raw.trim();
	if (trimmed.startsWith('@#')) {
		return { mode: 'ids', idKind: 'user', term: trimmed.slice(2).trim() };
	}
	if (trimmed.startsWith('-#')) {
		return { mode: 'ids', idKind: 'project', term: trimmed.slice(2).trim() };
	}
	if (trimmed.startsWith('@')) {
		return { mode: 'users', idKind: null, term: trimmed.slice(1).trim() };
	}
	if (trimmed.startsWith('-')) {
		return { mode: 'projects', idKind: null, term: trimmed.slice(1).trim() };
	}
	if (trimmed.startsWith('#')) {
		const rest = trimmed.slice(1).trim();
		const typed = /^([posru])(\d+)$/i.exec(rest);
		if (typed) {
			const map: Record<string, IdKindFilter> = {
				p: 'project',
				o: 'order',
				s: 'ship',
				r: 'request',
				u: 'user'
			};
			return { mode: 'ids', idKind: map[typed[1].toLowerCase()] ?? 'all', term: typed[2] };
		}
		return { mode: 'ids', idKind: null, term: rest };
	}
	return { mode: null, idKind: null, term: trimmed };
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const { access } = await requireStaff(locals, 'adminPages');

	const q = (url.searchParams.get('q') ?? '').trim();
	const pref = parseSearchPrefix(q);
	const parsedScope = parseSearchScope(url.searchParams.get('type'));
	const scope = pref.mode ?? parsedScope;
	const idKind = pref.idKind ?? parseIdKindFilter(url.searchParams.get('kind'));

	const { projects, users, ids } = await searchAdminRecords(
		pref.term,
		scope,
		access,
		25,
		idKind
	);

	const emojis =
		projects.length > 0
			? await resolveMarkdownEmojis(projects.map((p) => p.name).join(' ')).catch(() => ({}))
			: {};

	return {
		q,
		scope,
		idKind,
		projects,
		users,
		ids,
		emojis,
		canOpenProject: access.quickCheck
	};
};
