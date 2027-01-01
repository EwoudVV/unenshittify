// carries what someone typed on /projects/new over to the pitch form when they pick tier 4 there.
// kept in this tab only, and gone once the form has read it

const KEY = 'unenshittify:pitch-draft';

export interface PitchDraft {
	projectName: string;
	kind: 'software' | 'hardware';
	replacesWhat: string;
	scopeSummary: string;
	extraLinks: string;
}

export function savePitchDraft(project: {
	name: string;
	kind: 'software' | 'hardware';
	description: string;
	replacesWhat: string;
	whatGotWorse: string;
	links: string[];
}): void {
	const join = (parts: string[], between: string) =>
		parts
			.map((part) => part.trim())
			.filter(Boolean)
			.join(between);
	const draft: PitchDraft = {
		projectName: project.name.trim(),
		kind: project.kind,
		replacesWhat: join([project.replacesWhat, project.whatGotWorse], ': '),
		scopeSummary: project.description.trim(),
		extraLinks: join(project.links, '\n')
	};
	if (!join([draft.projectName, draft.replacesWhat, draft.scopeSummary, draft.extraLinks], ''))
		return;
	try {
		sessionStorage.setItem(KEY, JSON.stringify(draft));
	} catch {
		// no storage: they type it again
	}
}

export function takePitchDraft(): PitchDraft | null {
	try {
		const raw = sessionStorage.getItem(KEY);
		if (!raw) return null;
		sessionStorage.removeItem(KEY);
		const saved = JSON.parse(raw) as Partial<Record<keyof PitchDraft, unknown>>;
		const text = (value: unknown) => (typeof value === 'string' ? value : '');
		return {
			projectName: text(saved.projectName),
			kind: saved.kind === 'hardware' ? 'hardware' : 'software',
			replacesWhat: text(saved.replacesWhat),
			scopeSummary: text(saved.scopeSummary),
			extraLinks: text(saved.extraLinks)
		};
	} catch {
		return null;
	}
}
