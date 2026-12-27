<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import EmojiInlineInput from '#lib/components/EmojiInlineInput.svelte';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import JournalComposer from '#lib/components/JournalComposer.svelte';
	import Markdown from '#lib/components/Markdown.svelte';
	import { formatAmount, formatDate, SHIP_STATUS, shipStatusBadge, shipStatusLabel } from '#lib/ships.ts';
	import { TIERS, type TierNumber } from '#lib/review.ts';
	import { formatDuration } from '#lib/time.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import DropdownMenu, { type DropdownMenuItem } from '#ui/DropdownMenu.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Popover from '#ui/Popover.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import { tick } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { slide } from 'svelte/transition';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const project = $derived(data.project);
	const isTier4 = $derived(project.tier === 4);
	const latestStatus = $derived(data.ships[0]?.status ?? null);
	const isPendingReview = $derived(latestStatus === 'pending');

	// Tier picker, downgrade confirmation & Tier 4 upgrade pitch modal
	const TIER_NUMBERS: TierNumber[] = [1, 2, 3, 4];
	let tierOverlayOpen = $state(false);
	let savingTier = $state(false);
	let tierError = $state('');
	let downgradeTarget = $state<'' | 'tier1' | 'tier2' | 'tier3'>('');
	let downgradeOpen = $state(false);

	let upgradeOpen = $state(false);
	let upgradeScope = $state('');
	let upgradeReplaces = $state('');
	let upgradeHours = $state('');
	let upgradeDemo = $state('');
	let upgradeLinks = $state('');
	let upgradeBomSeq = $state(1);
	let upgradeBomRows = $state<Array<{ id: number; item: string; price: string }>>([]);
	let upgradeNewBomItem = $state('');
	let upgradeNewBomPrice = $state('');
	let upgradeBomErr = $state('');
	let upgradeBomItemEl = $state<HTMLInputElement | undefined>(undefined);
	let submittingUpgrade = $state(false);
	let upgradeFormErr = $state('');
	let upgradeFieldErrs = $state<Record<string, string>>({});

	function sanitizeUpgradeHours(raw: string): string {
		const cleaned = raw.replace(/[^0-9.]/g, '');
		const dot = cleaned.indexOf('.');
		if (dot === -1) return cleaned;
		return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
	}
	function formatUpgradeHours(raw: string): string {
		const num = sanitizeUpgradeHours(raw).replace(/\.$/, '');
		return num ? `${num}h` : '';
	}
	const normalizedUpgradeHours = $derived(formatUpgradeHours(upgradeHours));

	function parseBomPrice(raw: string): number {
		return Number.parseFloat(raw.replace(/[$,\s]/g, ''));
	}
	const upgradeBomTotal = $derived(
		upgradeBomRows.reduce((sum, r) => {
			const n = parseBomPrice(r.price);
			return sum + (Number.isFinite(n) && n >= 0 ? n : 0);
		}, 0)
	);
	const serializedUpgradeBom = $derived(
		JSON.stringify(
			upgradeBomRows
				.map((r) => ({ item: r.item.trim(), price: parseBomPrice(r.price) }))
				.filter((r) => r.item && Number.isFinite(r.price) && r.price >= 0)
		)
	);

	function addUpgradeBomRow() {
		const item = upgradeNewBomItem.trim();
		const price = parseBomPrice(upgradeNewBomPrice);
		if (!item) {
			upgradeBomErr = 'enter a part name.';
			upgradeBomItemEl?.focus();
			return;
		}
		if (!upgradeNewBomPrice.trim() || !Number.isFinite(price) || price < 0) {
			upgradeBomErr = 'enter a valid price in dollars (e.g. 12.50).';
			return;
		}
		if (upgradeBomRows.length >= 35) {
			upgradeBomErr = 'maximum of 35 bom rows.';
			return;
		}
		upgradeBomErr = '';
		upgradeBomRows = [...upgradeBomRows, { id: upgradeBomSeq++, item, price: price.toFixed(2) }];
		upgradeNewBomItem = '';
		upgradeNewBomPrice = '';
		upgradeBomItemEl?.focus();
	}

	function openUpgradeModal() {
		tierOverlayOpen = false;
		upgradeFormErr = '';
		upgradeFieldErrs = {};
		if (!upgradeReplaces && project.replacesWhat) {
			upgradeReplaces = [project.replacesWhat, project.whatGotWorse].filter(Boolean).join(' — ');
		}
		upgradeOpen = true;
	}

	async function saveTierValue(nextTier: '' | 'tier1' | 'tier2' | 'tier3') {
		savingTier = true;
		tierError = '';
		try {
			const fd = new FormData();
			fd.append('tier', nextTier);
			const res = await fetch('?/setTier', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'failure' && parsed.data && typeof parsed.data.tierError === 'string') {
				tierError = parsed.data.tierError;
			} else {
				downgradeOpen = false;
				tierOverlayOpen = false;
				await invalidateAll();
			}
		} catch {
			tierError = 'couldnt update tier right now.';
		} finally {
			savingTier = false;
		}
	}

	function pickTierOption(next: '' | 'tier1' | 'tier2' | 'tier3' | 'tier4') {
		tierError = '';
		if (next === 'tier4') {
			if (isTier4) {
				tierOverlayOpen = false;
				return;
			}
			openUpgradeModal();
			return;
		}
		if (isTier4) {
			downgradeTarget = next;
			tierOverlayOpen = false;
			downgradeOpen = true;
			return;
		}
		void saveTierValue(next);
	}
	const latestApprovedShipAt = $derived.by(() => {
		let maxMs = 0;
		for (const s of data.ships) {
			if (s.status === 'approved' || s.status === 'approved_with_hours_cut') {
				const ms = new Date(s.createdAt).getTime();
				if (ms > maxMs) maxMs = ms;
			}
		}
		return maxMs > 0 ? maxMs : null;
	});
	let removingFromQueue = $state(false);

	let coverInputEl = $state<HTMLInputElement | undefined>(undefined);
	let uploadingCover = $state(false);
	let todoExpanded = $state(false);
	let journalFormOpen = $state(false);
	let journalSectionEl = $state<HTMLElement | undefined>(undefined);

	// In-place project field editing
	type EditableProjectField = 'name' | 'description' | 'replacesWhat' | 'whatGotWorse';
	let editingField = $state<EditableProjectField | null>(null);
	let fieldError = $state('');
	let savingField = $state(false);

	// Flyout overlays for source URL & demo URL
	let sourceOverlayOpen = $state(false);
	let sourceDraftUrl = $state('');
	let savingSource = $state(false);

	let demoOverlayOpen = $state(false);
	let demoDraftUrl = $state('');
	let savingDemo = $state(false);

	let repoOverlayOpen = $state(false);
	let repoDraftUrl = $state('');
	let savingRepo = $state(false);

	let hackatimeOverlayOpen = $state(false);
	let hackatimeFilter = $state('');
	let savingHackatime = $state(false);

	const selectedHackatimeSet = $derived(
		new Set(
			(project.hackatimeProject ?? '')
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean)
		)
	);

	const selectedHackatimeList = $derived(Array.from(selectedHackatimeSet));

	let deleteOpen = $state(false);
	let deletingProject = $state(false);

	let highlightedTarget = $state<string | null>(null);
	let highlightTimer: ReturnType<typeof setTimeout> | undefined;

	let coverEl = $state<HTMLElement | undefined>(undefined);
	let descEl = $state<HTMLElement | undefined>(undefined);
	let replacesEl = $state<HTMLElement | undefined>(undefined);
	let worseEl = $state<HTMLElement | undefined>(undefined);
	let demoBtnWrapEl = $state<HTMLElement | undefined>(undefined);
	let hackatimeBtnWrapEl = $state<HTMLElement | undefined>(undefined);
	let repoBtnWrapEl = $state<HTMLElement | undefined>(undefined);

	function flashTarget(name: string, el?: HTMLElement) {
		clearTimeout(highlightTimer);
		highlightedTarget = name;
		el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		highlightTimer = setTimeout(() => {
			if (highlightedTarget === name) highlightedTarget = null;
		}, 1500);
	}

	// In-place journal entry editing
	type JournalEntryItem = (typeof data.journalEntries)[number];
	let olderEntries = $state<JournalEntryItem[]>([]);
	let streamedEmojis = $state<Record<string, string>>({});
	const mergedEmojis = $derived({ ...data.emojis, ...streamedEmojis });

	$effect(() => {
		const projectId = data.project.id;
		const hasMore = data.hasMoreJournals;
		const initial = data.journalEntries;
		olderEntries = [];
		streamedEmojis = {};
		if (!hasMore || initial.length === 0) return;

		const last = initial[initial.length - 1];
		const controller = new AbortController();
		const params = new URLSearchParams({
			before: last.loggedAt,
			beforeId: String(last.id)
		});

		void (async () => {
			try {
				const res = await fetch(
					`/api/projects/${projectId}/journals/stream?${params.toString()}`,
					{ signal: controller.signal }
				);
				if (!res.ok || !res.body) return;
				const reader = res.body.getReader();
				const decoder = new TextDecoder();
				let buffer = '';

				while (!controller.signal.aborted) {
					const { value, done } = await reader.read();
					if (done) break;
					buffer += decoder.decode(value, { stream: true });
					const lines = buffer.split('\n');
					buffer = lines.pop() ?? '';
					for (const line of lines) {
						if (!line.trim()) continue;
						const chunk = JSON.parse(line) as {
							entries?: JournalEntryItem[];
							emojis?: Record<string, string>;
						};
						if (chunk.emojis && Object.keys(chunk.emojis).length > 0) {
							streamedEmojis = { ...streamedEmojis, ...chunk.emojis };
						}
						if (chunk.entries && chunk.entries.length > 0) {
							olderEntries = [...olderEntries, ...chunk.entries];
						}
					}
				}
			} catch {
				// aborted on navigation or transient network drop
			}
		})();

		return () => {
			controller.abort();
		};
	});
	const allJournalEntries = $derived([...data.journalEntries, ...olderEntries]);
	let editingEntryId = $state<number | null>(null);
	let entryEditError = $state('');

	function parseLapseUrls(raw: string | null): string[] {
		if (!raw) return [];
		return raw
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean);
	}

	function focusAtEnd(el: HTMLElement) {
		el.focus();
		const sel = window.getSelection();
		if (!sel) return;
		const range = document.createRange();
		range.selectNodeContents(el);
		range.collapse(false);
		sel.removeAllRanges();
		sel.addRange(range);
	}

	function startProjectEdit(field: EditableProjectField) {
		if (isPendingReview) return;
		if (field === 'name' && isTier4) return;
		fieldError = '';
		editingField = field;
	}

	async function commitProjectEdit(field: EditableProjectField, rawValue: string) {
		if (editingField !== field || savingField) return;
		const raw = rawValue.replace(/\r/g, '').trim();
		const current =
			field === 'name'
				? project.name
				: field === 'description'
					? project.description
					: field === 'replacesWhat'
						? project.replacesWhat
						: project.whatGotWorse;

		editingField = null;
		if (raw === current) return;

		savingField = true;
		fieldError = '';
		try {
			const fd = new FormData();
			fd.append('field', field);
			fd.append('value', raw);
			const res = await fetch('?/updateField', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'failure' && parsed.data && typeof parsed.data.fieldError === 'string') {
				fieldError = parsed.data.fieldError;
			} else {
				await invalidateAll();
			}
		} catch {
			fieldError = 'couldnt save that change.';
		} finally {
			savingField = false;
		}
	}

	function openSourceOverlay() {
		fieldError = '';
		sourceDraftUrl = project.gotWorseLink ?? '';
		sourceOverlayOpen = true;
	}

	async function saveSourceUrl(clear = false) {
		savingSource = true;
		fieldError = '';
		try {
			const fd = new FormData();
			fd.append('field', 'gotWorseLink');
			fd.append('value', clear ? '' : sourceDraftUrl.trim());
			const res = await fetch('?/updateField', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'failure' && parsed.data && typeof parsed.data.fieldError === 'string') {
				fieldError = parsed.data.fieldError;
			} else {
				sourceOverlayOpen = false;
				await invalidateAll();
			}
		} catch {
			fieldError = 'couldnt save source url.';
		} finally {
			savingSource = false;
		}
	}

	function openDemoOverlay() {
		fieldError = '';
		demoDraftUrl = data.demoUrl ?? '';
		demoOverlayOpen = true;
	}

	async function saveDemoUrl(clear = false) {
		savingDemo = true;
		fieldError = '';
		try {
			const fd = new FormData();
			fd.append('field', 'demoUrl');
			fd.append('value', clear ? '' : demoDraftUrl.trim());
			const res = await fetch('?/updateField', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'failure' && parsed.data && typeof parsed.data.fieldError === 'string') {
				fieldError = parsed.data.fieldError;
			} else {
				demoOverlayOpen = false;
				await invalidateAll();
			}
		} catch {
			fieldError = 'couldnt save demo url.';
		} finally {
			savingDemo = false;
		}
	}

	function openRepoOverlay() {
		fieldError = '';
		repoDraftUrl = project.repoUrl ?? '';
		repoOverlayOpen = true;
	}

	async function saveRepoUrl(clear = false) {
		savingRepo = true;
		fieldError = '';
		try {
			const fd = new FormData();
			fd.append('field', 'repoUrl');
			fd.append('value', clear ? '' : repoDraftUrl.trim());
			const res = await fetch('?/updateField', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'failure' && parsed.data && typeof parsed.data.fieldError === 'string') {
				fieldError = parsed.data.fieldError;
			} else {
				repoOverlayOpen = false;
				await invalidateAll();
			}
		} catch {
			fieldError = 'couldnt save repo url.';
		} finally {
			savingRepo = false;
		}
	}

	let resolvedHackatimeOptions = $state<Array<{ name: string; seconds: number }>>([]);
	let hackatimeLoading = $state(true);

	$effect(() => {
		let cancelled = false;
		const src = data.hackatimeOptions as
			| Array<{ name: string; seconds: number }>
			| Promise<Array<{ name: string; seconds: number }>>;
		if (Array.isArray(src)) {
			resolvedHackatimeOptions = src;
			hackatimeLoading = false;
			return;
		}
		hackatimeLoading = true;
		void Promise.resolve(src).then((list) => {
			if (cancelled) return;
			resolvedHackatimeOptions = list ?? [];
			hackatimeLoading = false;
		});
		return () => {
			cancelled = true;
		};
	});

	const filteredHackatime = $derived.by(() => {
		const q = hackatimeFilter.trim().toLowerCase();
		if (!q) return resolvedHackatimeOptions;
		return resolvedHackatimeOptions.filter((p) => p.name.toLowerCase().includes(q));
	});

	async function handleHackatimeOptionClick(
		e: MouseEvent,
		opt: { name: string; seconds: number }
	) {
		if (e.shiftKey) {
			const next = new Set(selectedHackatimeSet);
			if (next.has(opt.name)) {
				next.delete(opt.name);
			} else {
				next.add(opt.name);
			}
			const names = Array.from(next);
			const totalSeconds = resolvedHackatimeOptions
				.filter((p) => next.has(p.name))
				.reduce((sum, p) => sum + p.seconds, 0);
			await saveHackatimeSelection(names.join(', '), totalSeconds, false);
			return;
		}
		await saveHackatimeSelection(opt.name, opt.seconds, true);
	}

	async function saveHackatimeSelection(value: string, seconds: number, closeAfter: boolean) {
		savingHackatime = true;
		fieldError = '';
		try {
			const fd = new FormData();
			fd.append('field', 'hackatimeProject');
			fd.append('value', value);
			fd.append('seconds', String(seconds));
			const res = await fetch('?/updateField', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'failure' && parsed.data && typeof parsed.data.fieldError === 'string') {
				fieldError = parsed.data.fieldError;
			} else {
				if (closeAfter) hackatimeOverlayOpen = false;
				await invalidateAll();
			}
		} catch {
			fieldError = 'couldnt update hackatime project.';
		} finally {
			savingHackatime = false;
		}
	}

	async function toggleProjectKind() {
		const nextKind = project.kind === 'software' ? 'hardware' : 'software';
		fieldError = '';
		try {
			const fd = new FormData();
			fd.append('field', 'kind');
			fd.append('value', nextKind);
			const res = await fetch('?/updateField', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'failure' && parsed.data && typeof parsed.data.fieldError === 'string') {
				fieldError = parsed.data.fieldError;
			} else {
				await invalidateAll();
			}
		} catch {
			fieldError = 'couldnt change project kind.';
		}
	}

	function handleMissingClick(item: string) {
		if (item === 'a cover image') {
			flashTarget('cover', coverEl);
			coverInputEl?.click();
			return;
		}
		if (item === 'a journal entry') {
			flashTarget('journal', journalSectionEl);
			openInlineJournalForm();
			return;
		}
		if (item === 'a demo link') {
			flashTarget('demo', demoBtnWrapEl);
			openDemoOverlay();
			return;
		}
		if (item === 'the hackatime project') {
			flashTarget('hackatime', hackatimeBtnWrapEl);
			hackatimeFilter = '';
			hackatimeOverlayOpen = true;
			return;
		}
		if (item === 'the repo') {
			flashTarget('repo', repoBtnWrapEl);
			openRepoOverlay();
			return;
		}
		if (item === 'what it replaces') {
			flashTarget('replaces', replacesEl);
			void startProjectEdit('replacesWhat');
			return;
		}
		if (item === 'what got worse, with a link') {
			flashTarget('worse', worseEl);
			if (!project.whatGotWorse) {
				void startProjectEdit('whatGotWorse');
			} else {
				openSourceOverlay();
			}
			return;
		}
		if (item === 'what it does') {
			flashTarget('desc', descEl);
			void startProjectEdit('description');
		}
	}

	function startEntryEdit(entry: JournalEntryItem) {
		entryEditError = '';
		editingEntryId = entry.id;
	}

	function shortUrl(url: string): string {
		return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
	}

	async function deleteJournalEntry(entryId: number) {
		try {
			const fd = new FormData();
			fd.append('entryId', String(entryId));
			await fetch('?/deleteJournalEntry', { method: 'POST', body: fd });
			if (editingEntryId === entryId) editingEntryId = null;
			await invalidateAll();
			await tick();
			window.dispatchEvent(new Event('resize'));
		} catch {
			entryEditError = 'couldnt delete that entry.';
		}
	}

	function entryMenuItems(): DropdownMenuItem[] {
		return [
			{ id: 'edit', label: 'edit in place', icon: 'pencil' },
			{ id: 'delete', label: 'delete entry', icon: 'trash', danger: true }
		];
	}

	$effect(() => {
		if (typeof window === 'undefined') return;
		try {
			if (window.localStorage.getItem(`unenshittify:journal-draft:${project.id}`)) {
				journalFormOpen = true;
			}
		} catch {
			// ignore storage errors
		}
	});

	function openInlineJournalForm() {
		journalFormOpen = true;
		journalSectionEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	const totalTodoCount = $derived(data.missing.length + (data.canShip ? 0 : 1));
	const canCollapseTodo = $derived(totalTodoCount > 3);

	function formatDateTime(iso: string): string {
		const d = new Date(iso);
		const date = formatDate(iso);
		const time = new Intl.DateTimeFormat('en', {
			hour: 'numeric',
			minute: '2-digit'
		})
			.format(d)
			.toLowerCase();
		return `${date} · ${time}`;
	}

	function timelinePath(seed: number): string {
		const paths = [
			'M6 0 C7.1 30 4.9 70 6 100',
			'M6 0 C4.9 32 7.0 68 6 100',
			'M6 0 C6.8 25 5.2 75 6 100',
			'M6 0 C5.1 28 6.9 72 6 100'
		];
		return paths[Math.abs(seed) % paths.length];
	}

	function repoIcon(url: string): 'github' | 'gitlab' | 'link' {
		try {
			const host = new URL(url).hostname.toLowerCase();
			if (host === 'github.com' || host.endsWith('.github.com')) return 'github';
			if (host === 'gitlab.com' || host.endsWith('.gitlab.com')) return 'gitlab';
		} catch {
			// ignore invalid URL
		}
		return 'link';
	}

	const menuItems = $derived<DropdownMenuItem[]>([
		...(!isPendingReview && !isTier4
			? [
					{
						id: 'toggle-kind',
						label: project.kind === 'software' ? 'switch to hardware' : 'switch to software',
						icon: 'repeat' as const
					}
				]
			: []),
		{
			id: 'back',
			label: 'all projects',
			icon: 'arrow-left',
			href: '/projects'
		},
		...(data.ships.length === 0 && !isTier4
			? [
					{ id: 'sep', separator: true },
					{ id: 'delete', label: 'delete project', icon: 'trash' as const, danger: true }
				]
			: [])
	]);

	type Ship = (typeof data.ships)[number];

	const isApproved = (ship: Ship) =>
		ship.status === 'approved' || ship.status === 'approved_with_hours_cut';

	type TimelineEvent =
		| {
				key: string;
				seed: number;
				kind: 'journal';
				icon: 'git-commit';
				timestamp: string;
				entry: (typeof data.journalEntries)[number];
		  }
		| {
				key: string;
				seed: number;
				kind: 'ship_submitted';
				icon: 'ship';
				timestamp: string;
				ship: Ship;
		  }
		| {
				key: string;
				seed: number;
				kind: 'ship_approved';
				icon: 'check';
				timestamp: string;
				ship: Ship;
		  }
		| {
				key: string;
				seed: number;
				kind: 'ship_approved_note';
				icon: 'check';
				timestamp: string;
				ship: Ship;
		  }
		| {
				key: string;
				seed: number;
				kind: 'ship_returned';
				icon: 'warning-diamond' | 'close';
				timestamp: string;
				ship: Ship;
		  }
		| {
				key: string;
				seed: number;
				kind: 'created';
				icon: 'folder-plus';
				timestamp: string;
		  };

	const timelineEvents = $derived.by<TimelineEvent[]>(() => {
		const events: TimelineEvent[] = [];

		for (const entry of allJournalEntries) {
			events.push({
				key: `journal-${entry.id}`,
				seed: entry.id,
				kind: 'journal',
				icon: 'git-commit',
				timestamp: entry.loggedAt,
				entry
			});
		}

		for (const ship of data.ships) {
			events.push({
				key: `ship-sub-${ship.id}`,
				seed: ship.id + 17,
				kind: 'ship_submitted',
				icon: 'ship',
				timestamp: ship.createdAt,
				ship
			});
			if (ship.status !== 'pending') {
				if (isApproved(ship)) {
					events.push({
						key: `ship-app-${ship.id}`,
						seed: ship.id + 31,
						kind: 'ship_approved',
						icon: 'check',
						timestamp: ship.reviewedAt ?? ship.createdAt,
						ship
					});
				} else {
					events.push({
						key: `ship-ret-${ship.id}`,
						seed: ship.id + 31,
						kind: 'ship_returned',
						icon: ship.status === 'sent_back' ? 'warning-diamond' : 'close',
						timestamp: ship.reviewedAt ?? ship.createdAt,
						ship
					});
				}
			}
		}

		events.push({
			key: `created-${project.id}`,
			seed: project.id + 53,
			kind: 'created',
			icon: 'folder-plus',
			timestamp: project.createdAt
		});

		return events.sort(
			(a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
		);
	});

	type TimelineBlock =
		| { kind: 'separator'; key: string; event: Extract<TimelineEvent, { kind: 'ship_approved' }> }
		| { kind: 'segment'; key: string; events: Exclude<TimelineEvent, { kind: 'ship_approved' }>[] };

	const timelineBlocks = $derived.by<TimelineBlock[]>(() => {
		const blocks: TimelineBlock[] = [];
		let current: Exclude<TimelineEvent, { kind: 'ship_approved' }>[] = [];

		for (const ev of timelineEvents) {
			if (ev.kind === 'ship_approved') {
				if (current.length > 0) {
					blocks.push({ kind: 'segment', key: `seg-${blocks.length}`, events: current });
					current = [];
				}
				blocks.push({ kind: 'separator', key: ev.key, event: ev });
				if (ev.ship.noteToMaker) {
					current.push({
						key: `ship-app-note-${ev.ship.id}`,
						seed: ev.ship.id + 41,
						kind: 'ship_approved_note',
						icon: 'check',
						timestamp: ev.timestamp,
						ship: ev.ship
					});
				}
			} else {
				current.push(ev);
			}
		}

		if (current.length > 0) {
			blocks.push({ kind: 'segment', key: `seg-${blocks.length}`, events: current });
		}
		return blocks;
	});

	const hasLeftCard = true;
</script>

<svelte:head>
	<title>{project.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<form
		method="POST"
		action="?/uploadCover"
		enctype="multipart/form-data"
		use:enhance={() => {
			uploadingCover = true;
			return async ({ update }) => {
				uploadingCover = false;
				await update();
			};
		}}
	>
		<input
			bind:this={coverInputEl}
			class="sr-only-input"
			type="file"
			name="cover"
			accept="image/png,image/jpeg,image/webp"
			onchange={(e) => e.currentTarget.form?.requestSubmit()}
		/>
		<div class="top-cover-wrap">
			<a href="/projects" class="cover-back-btn">
				<Icon name="arrow-left" size={14} />
				<span>back to projects</span>
			</a>
			<button
				bind:this={coverEl}
				type="button"
				class="top-cover"
				class:is-uploading={uploadingCover}
				class:is-locked={isPendingReview}
				class:is-highlighted={highlightedTarget === 'cover'}
				disabled={isPendingReview}
				onclick={() => {
					if (!isPendingReview) coverInputEl?.click();
				}}
				aria-label={isPendingReview
					? 'cover image locked while waiting for review'
					: project.coverImage
						? 'change cover image'
						: 'upload cover image'}
			>
			<div class="cover-visual">
				{#if project.coverImage}
					<img
						src={project.coverImage}
						alt="{project.name} cover"
						loading="eager"
						decoding="async"
					/>
				{:else}
					<div class="media-fallback" aria-hidden="true">
						<svg
							class="pixel-bg-svg"
							viewBox="0 0 160 100"
							preserveAspectRatio="xMidYMid slice"
							shape-rendering="crispEdges"
						>
							<rect width="160" height="100" fill="#2b0f54" />
							<rect x="20" y="14" width="3" height="3" fill="#ffbfea" opacity="0.65" />
							<rect x="58" y="22" width="2" height="2" fill="#ffbfea" opacity="0.45" />
							<rect x="96" y="10" width="2" height="2" fill="#ffbfea" opacity="0.55" />
							<rect x="132" y="16" width="10" height="10" fill="#ffbfea" opacity="0.22" />
							<rect x="134" y="14" width="6" height="14" fill="#ffbfea" opacity="0.22" />
							<rect x="14" y="30" width="24" height="4" fill="#4d267a" />
							<rect x="18" y="26" width="14" height="4" fill="#4d267a" />
							<rect x="108" y="34" width="30" height="4" fill="#4d267a" />
							<rect x="114" y="30" width="18" height="4" fill="#4d267a" />
							<rect x="0" y="64" width="160" height="36" fill="#59296b" />
							<rect x="8" y="58" width="28" height="6" fill="#59296b" />
							<rect x="14" y="54" width="16" height="4" fill="#59296b" />
							<rect x="92" y="56" width="36" height="8" fill="#59296b" />
							<rect x="102" y="52" width="16" height="4" fill="#59296b" />
							<rect x="0" y="76" width="160" height="24" fill="#382247" />
							<rect x="44" y="70" width="44" height="6" fill="#382247" />
							<rect x="54" y="66" width="24" height="4" fill="#382247" />
							<rect x="128" y="72" width="32" height="4" fill="#382247" />
						</svg>
						<div class="no-cover-badge">
							<svg
								class="no-cover-svg"
								viewBox="0 0 48 40"
								fill="none"
								xmlns="http://www.w3.org/2000/svg"
								shape-rendering="crispEdges"
							>
								<rect
									x="4"
									y="4"
									width="40"
									height="32"
									stroke="currentColor"
									stroke-width="2"
									stroke-dasharray="4 3"
									opacity="0.6"
								/>
								<rect x="13" y="12" width="4" height="4" fill="currentColor" opacity="0.85" />
								<path
									d="M8 30 L17 20 L23 26 L29 18 L40 30 Z"
									fill="currentColor"
									opacity="0.35"
								/>
								<path d="M10 34 L38 6" stroke="currentColor" stroke-width="2.5" opacity="0.9" />
							</svg>
							<span>no cover image</span>
						</div>
					</div>
				{/if}
			</div>

			{#if !isPendingReview}
				<div class="cover-upload-overlay" aria-hidden="true">
					<span class="cover-upload-pill">
						<Icon name="image-new" size={18} />
						<span>
							{uploadingCover
								? 'uploading...'
								: project.coverImage
									? 'change cover image'
									: 'upload cover image'}
						</span>
					</span>
				</div>
			{/if}

			<div class="cover-seam">
				<DitherEdge
					side="bottom"
					bgColor="transparent"
					color="var(--ui-bg, #fff5ed)"
					midColor={project.coverImage ? (project.paletteBottom?.mid ?? undefined) : undefined}
					cellSize={6}
					rows={18}
					layers={5}
					seed={77 + project.id}
				/>
			</div>
			</button>
		</div>
	</form>

	<div class="part header-part">
		{#if form?.coverError}
			<Alert variant="danger">{form.coverError}</Alert>
		{/if}
		{#if fieldError}
			<Alert variant="danger">{fieldError}</Alert>
		{/if}
		{#if tierError}
			<Alert variant="danger">{tierError}</Alert>
		{/if}
		{#if form?.upgradePitchSubmitted}
			<Alert variant="success" title="tier 4 upgrade pitch submitted!">
				pitch #{form.upgradePitchSubmitted.id} is posted for review. once approved, this project
				will automatically switch to tier 4.
			</Alert>
		{/if}
		<div class="title-row">
			<div class="title-editable-wrap">
				{#if editingField === 'name'}
					<EmojiInlineInput
						tag="h1"
						class="inline-editing"
						value={project.name}
						emojis={mergedEmojis}
						oncommit={(val) => void commitProjectEdit('name', val)}
						oncancel={() => (editingField = null)}
					/>
				{:else}
					<h1 class="editable-target">
						<button
							type="button"
							class="inline-edit-trigger"
							class:is-locked={isPendingReview || isTier4}
							disabled={isPendingReview || isTier4}
							onclick={() => void startProjectEdit('name')}
							title={isTier4
								? 'Locked for Tier 4 projects'
								: isPendingReview
									? 'Locked while waiting for review'
									: 'Click to edit title'}
						>
							<span><EmojiText text={project.name} emojis={mergedEmojis} /></span>
							{#if !isPendingReview && !isTier4}
								<span class="hover-pencil" aria-hidden="true">
									<Icon name="pencil" size={16} />
								</span>
							{/if}
						</button>
					</h1>
				{/if}
			</div>
			<div class="title-actions">
				{#if data.demoUrl || project.kind === 'software' || project.kind === 'hardware'}
					<div bind:this={demoBtnWrapEl} class:is-highlighted={highlightedTarget === 'demo'}>
						<Popover bind:open={demoOverlayOpen} placement="bottom" align="end" torn>
							{#snippet trigger({ open, controls })}
								{#if data.demoUrl}
									<a
										class="repo-btn"
										href={data.demoUrl}
										target="_blank"
										rel="noopener nofollow"
										aria-expanded={open}
										aria-controls={controls}
										title={isPendingReview ? undefined : 'Right-click to change demo URL'}
										oncontextmenu={(e) => {
											if (isPendingReview) return;
											e.preventDefault();
											openDemoOverlay();
										}}
									>
										<Icon name="external-link" size={16} />
										<span>open demo</span>
									</a>
								{:else}
									<button
										type="button"
										class="repo-btn is-missing"
										disabled={isPendingReview}
										aria-expanded={open}
										aria-controls={controls}
										onclick={() => {
											if (!isPendingReview) openDemoOverlay();
										}}
									>
										<Icon name="external-link" size={16} />
										<span>{project.kind === 'hardware' ? 'add photos / video' : 'add demo'}</span>
									</button>
								{/if}
							{/snippet}
							<form
								onsubmit={(e) => {
									e.preventDefault();
									void saveDemoUrl(false);
								}}
								class="flyout-form"
							>
								<span class="flyout-label">demo url</span>
								<Input
									type="url"
									size="sm"
									placeholder="https://..."
									bind:value={demoDraftUrl}
								/>
								<div class="flyout-actions">
									{#if data.demoUrl}
										<Button
											variant="outline"
											size="sm"
											disabled={savingDemo}
											onclick={() => void saveDemoUrl(true)}
										>
											clear
										</Button>
									{/if}
									<Button
										variant="outline"
										size="sm"
										onclick={() => (demoOverlayOpen = false)}
									>
										cancel
									</Button>
									<Button type="submit" variant="primary" size="sm" loading={savingDemo}>
										save
									</Button>
								</div>
							</form>
						</Popover>
					</div>
				{/if}

				{#if project.kind === 'software'}
					<div bind:this={hackatimeBtnWrapEl} class:is-highlighted={highlightedTarget === 'hackatime'}>
						<Popover bind:open={hackatimeOverlayOpen} placement="bottom" align="end" torn>
							{#snippet trigger({ open, controls })}
								<button
									type="button"
									class="repo-btn"
									class:is-missing={!project.hackatimeProject}
									disabled={isPendingReview}
									aria-expanded={open}
									aria-controls={controls}
									onclick={() => {
										if (isPendingReview) return;
										hackatimeFilter = '';
										hackatimeOverlayOpen = !hackatimeOverlayOpen;
									}}
								>
									<Icon name="clock" size={16} />
									<span title={project.hackatimeProject || undefined}>
										{#if selectedHackatimeList.length > 1}
											{selectedHackatimeList.length} hackatime projects
										{:else if selectedHackatimeList.length === 1}
											{selectedHackatimeList[0]}
										{:else}
											add hackatime
										{/if}
									</span>
								</button>
							{/snippet}
							<div class="flyout-form">
								<span class="flyout-label">hackatime project</span>
								<Input
									size="sm"
									placeholder="filter projects..."
									bind:value={hackatimeFilter}
								/>
								<div class="hackatime-list">
									{#each filteredHackatime as opt (opt.name)}
										<button
											type="button"
											class="hackatime-opt"
											class:is-selected={selectedHackatimeSet.has(opt.name)}
											disabled={savingHackatime}
											onclick={(e) => void handleHackatimeOptionClick(e, opt)}
										>
											<span class="hackatime-name">{opt.name}</span>
											<span class="hackatime-time">{formatDuration(opt.seconds)}</span>
										</button>
									{:else}
										<p class="hackatime-empty">no matching projects</p>
									{/each}
								</div>
								<span class="flyout-hint">hold shift + click to select multiple</span>
								{#if project.hackatimeProject}
									<div class="flyout-actions">
										<Button
											variant="outline"
											size="sm"
											disabled={savingHackatime}
											onclick={() => void saveHackatimeSelection('', 0, true)}
										>
											clear
										</Button>
										<Button
											variant="primary"
											size="sm"
											onclick={() => (hackatimeOverlayOpen = false)}
										>
											done
										</Button>
									</div>
								{/if}
							</div>
						</Popover>
					</div>
				{/if}

				<div bind:this={repoBtnWrapEl} class:is-highlighted={highlightedTarget === 'repo'}>
					<Popover bind:open={repoOverlayOpen} placement="bottom" align="end" torn>
						{#snippet trigger({ open, controls })}
							{#if project.repoUrl}
								<a
									class="repo-btn"
									href={project.repoUrl}
									target="_blank"
									rel="noopener nofollow"
									aria-expanded={open}
									aria-controls={controls}
									title={isPendingReview ? undefined : 'Right-click to change repository URL'}
									oncontextmenu={(e) => {
										if (isPendingReview) return;
										e.preventDefault();
										openRepoOverlay();
									}}
								>
									<Icon name={repoIcon(project.repoUrl)} size={16} />
									<span>open repository</span>
								</a>
							{:else}
								<button
									type="button"
									class="repo-btn is-missing"
									disabled={isPendingReview}
									aria-expanded={open}
									aria-controls={controls}
									onclick={() => {
										if (!isPendingReview) openRepoOverlay();
									}}
								>
									<Icon name="code" size={16} />
									<span>add repo</span>
								</button>
							{/if}
						{/snippet}
						<form
							onsubmit={(e) => {
								e.preventDefault();
								void saveRepoUrl(false);
							}}
							class="flyout-form"
						>
							<span class="flyout-label">repository url</span>
							<Input
								type="url"
								size="sm"
								placeholder="https://github.com/..."
								bind:value={repoDraftUrl}
							/>
							<div class="flyout-actions">
								{#if project.repoUrl}
									<Button
										variant="outline"
										size="sm"
										disabled={savingRepo}
										onclick={() => void saveRepoUrl(true)}
									>
										clear
									</Button>
								{/if}
								<Button
									variant="outline"
									size="sm"
									onclick={() => (repoOverlayOpen = false)}
								>
									cancel
								</Button>
								<Button type="submit" variant="primary" size="sm" loading={savingRepo}>
									save
								</Button>
							</div>
						</form>
					</Popover>
				</div>

				<DropdownMenu
					items={menuItems}
					placement="bottom-end"
					size="sm"
					label="project actions"
					onSelect={(item) => {
						if (item.id === 'toggle-kind') void toggleProjectKind();
						else if (item.id === 'delete') deleteOpen = true;
						else if (item.href) void goto(item.href);
					}}
				>
					{#snippet trigger()}
						<span class="more-btn" aria-hidden="true">
							<Icon name="more-horizontal" size={16} />
						</span>
					{/snippet}
				</DropdownMenu>
			</div>
		</div>

		<div class="badge-row">
			<Badge variant="outline" size="sm">{project.kind}</Badge>
			<Popover bind:open={tierOverlayOpen} placement="bottom" align="start" torn>
				{#snippet trigger({ open, controls })}
					<button
						type="button"
						class="tier-pill-trigger"
						disabled={isPendingReview || savingTier}
						aria-expanded={open}
						aria-controls={controls}
						onclick={() => {
							if (!isPendingReview) tierOverlayOpen = !tierOverlayOpen;
						}}
						title={isPendingReview ? 'Locked while waiting for review' : 'Click to change tier'}
					>
						{#if project.tier}
							<Badge variant="outline" size="sm">tier {project.tier}</Badge>
						{:else}
							<span class="tier-empty-pill">
								<Icon name="label" size={12} />
								<span>pick tier</span>
							</span>
						{/if}
					</button>
				{/snippet}
				<div class="flyout-form tier-flyout">
					<span class="flyout-label">target tier</span>
					<div class="tier-list">
						{#each TIER_NUMBERS as n (n)}
							{@const value = `tier${n}` as 'tier1' | 'tier2' | 'tier3' | 'tier4'}
							<button
								type="button"
								class="tier-opt"
								class:is-selected={project.tier === n}
								disabled={savingTier}
								onclick={() => pickTierOption(value)}
							>
								<span class="tier-opt-top">
									<span class="tier-opt-name">tier {n}</span>
									<span class="tier-opt-rate">
										{TIERS[n].rate} rolls/hr{n === 4 && !isTier4 ? ' · pitch' : ''}
									</span>
								</span>
								<span class="tier-opt-hint">{TIERS[n].hint}</span>
							</button>
						{/each}
					</div>
					{#if project.tier}
						<div class="flyout-actions">
							<Button
								variant="outline"
								size="sm"
								disabled={savingTier}
								onclick={() => pickTierOption('')}
							>
								clear tier
							</Button>
						</div>
					{/if}
				</div>
			</Popover>
			{#if data.pendingUpgradePitch && !isTier4}
				<a
					class="upgrade-pending-link"
					href={data.pendingUpgradePitch.threadUrl || '/projects/pitch'}
					target={data.pendingUpgradePitch.threadUrl ? '_blank' : undefined}
					rel={data.pendingUpgradePitch.threadUrl ? 'noreferrer' : undefined}
				>
					<Badge variant="accent" size="sm">t4 pitch pending</Badge>
				</a>
			{/if}
			{#if project.hackatimeProject}
				<Badge variant="outline" size="sm">
					{formatDuration(project.trackedSeconds)} tracked
				</Badge>
			{/if}
			<Badge variant={shipStatusBadge(latestStatus)} size="sm" dot>
				{shipStatusLabel(latestStatus)}
			</Badge>
		</div>

		<div bind:this={descEl} class:is-highlighted={highlightedTarget === 'desc'}>
			{#if editingField === 'description'}
				<EmojiInlineInput
					class="project-desc inline-editing"
					value={project.description}
					emojis={mergedEmojis}
					multiline
					oncommit={(val) => void commitProjectEdit('description', val)}
					oncancel={() => (editingField = null)}
				/>
			{:else}
				<p class="project-desc editable-target">
					<button
						type="button"
						class="inline-edit-trigger"
						class:is-empty={!project.description}
						class:is-locked={isPendingReview}
						disabled={isPendingReview}
						onclick={() => void startProjectEdit('description')}
						title={isPendingReview ? 'Locked while waiting for review' : 'Click to edit description'}
					>
						<span>
							{#if project.description}
								<EmojiText text={project.description} emojis={mergedEmojis} />
							{:else}
								add a description...
							{/if}
						</span>
						{#if !isPendingReview}
							<span class="hover-pencil" aria-hidden="true">
								<Icon name="pencil" size={14} />
							</span>
						{/if}
					</button>
				</p>
			{/if}
		</div>

		<div class="main-cards-grid" class:is-single={!hasLeftCard}>
			{#if hasLeftCard}
				<div class="replaces-card is-split">
					<div
						bind:this={replacesEl}
						class="replaces-section"
						class:is-highlighted={highlightedTarget === 'replaces'}
					>
						<span class="replaces-head">
							<Icon name="repeat" size={16} />
							<span>replaces</span>
						</span>
						{#if editingField === 'replacesWhat'}
							<EmojiInlineInput
								class="replaces-v inline-editing"
								value={project.replacesWhat}
								emojis={mergedEmojis}
								oncommit={(val) => void commitProjectEdit('replacesWhat', val)}
								oncancel={() => (editingField = null)}
							/>
						{:else}
							<p class="replaces-v editable-target">
								<button
									type="button"
									class="inline-edit-trigger"
									class:is-empty={!project.replacesWhat}
									class:is-locked={isPendingReview}
									disabled={isPendingReview}
									onclick={() => void startProjectEdit('replacesWhat')}
									title={isPendingReview
										? 'Locked while waiting for review'
										: 'Click to edit what it replaces'}
								>
									<span>
										{#if project.replacesWhat}
											<EmojiText text={project.replacesWhat} emojis={mergedEmojis} />
										{:else}
											add what it replaces...
										{/if}
									</span>
									{#if !isPendingReview}
										<span class="hover-pencil" aria-hidden="true">
											<Icon name="pencil" size={14} />
										</span>
									{/if}
								</button>
							</p>
						{/if}
					</div>

					<svg
						class="replaces-divider-svg"
						viewBox="0 0 200 8"
						preserveAspectRatio="none"
						aria-hidden="true"
					>
						<path d="M0 4 C45 2.4 115 5.6 200 4" />
					</svg>

					<div
						bind:this={worseEl}
						class="replaces-section"
						class:is-highlighted={highlightedTarget === 'worse'}
					>
						<div class="section-head-row">
							<span class="replaces-head">
								<Icon name="warning-diamond" size={16} />
								<span>what got worse</span>
							</span>
							<div class="source-wrap">
								<Popover bind:open={sourceOverlayOpen} placement="bottom" align="end" torn>
									{#snippet trigger({ open, controls })}
										{#if project.gotWorseLink}
											<a
												class="source-btn"
												href={project.gotWorseLink}
												target="_blank"
												rel="noopener nofollow"
												aria-expanded={open}
												aria-controls={controls}
												title={isPendingReview ? undefined : 'Right-click to change source URL'}
												oncontextmenu={(e) => {
													if (isPendingReview) return;
													e.preventDefault();
													openSourceOverlay();
												}}
											>
												<Icon name="link" size={14} />
												<span>source</span>
											</a>
										{:else}
											<button
												type="button"
												class="source-btn is-empty"
												disabled={isPendingReview}
												aria-expanded={open}
												aria-controls={controls}
												onclick={() => {
													if (!isPendingReview) openSourceOverlay();
												}}
												oncontextmenu={(e) => {
													if (isPendingReview) return;
													e.preventDefault();
													openSourceOverlay();
												}}
											>
												<Icon name="link" size={14} />
												<span>add source</span>
											</button>
										{/if}
									{/snippet}
									<form
										onsubmit={(e) => {
											e.preventDefault();
											void saveSourceUrl(false);
										}}
										class="flyout-form"
									>
										<span class="flyout-label">source url</span>
										<Input
											type="url"
											size="sm"
											placeholder="https://..."
											bind:value={sourceDraftUrl}
										/>
										<div class="flyout-actions">
											{#if project.gotWorseLink}
												<Button
													variant="outline"
													size="sm"
													disabled={savingSource}
													onclick={() => void saveSourceUrl(true)}
												>
													clear
												</Button>
											{/if}
											<Button
												variant="outline"
												size="sm"
												onclick={() => (sourceOverlayOpen = false)}
											>
												cancel
											</Button>
											<Button type="submit" variant="primary" size="sm" loading={savingSource}>
												save
											</Button>
										</div>
									</form>
								</Popover>
							</div>
						</div>

						{#if editingField === 'whatGotWorse'}
							<EmojiInlineInput
								class="replaces-v is-body inline-editing"
								value={project.whatGotWorse}
								emojis={mergedEmojis}
								multiline
								oncommit={(val) => void commitProjectEdit('whatGotWorse', val)}
								oncancel={() => (editingField = null)}
							/>
						{:else}
							<p class="replaces-v is-body editable-target">
								<button
									type="button"
									class="inline-edit-trigger"
									class:is-empty={!project.whatGotWorse}
									class:is-locked={isPendingReview}
									disabled={isPendingReview}
									onclick={() => void startProjectEdit('whatGotWorse')}
									title={isPendingReview
										? 'Locked while waiting for review'
										: 'Click to edit what got worse'}
								>
									<span>
										{#if project.whatGotWorse}
											<EmojiText text={project.whatGotWorse} emojis={mergedEmojis} />
										{:else}
											add what got worse...
										{/if}
									</span>
									{#if !isPendingReview}
										<span class="hover-pencil" aria-hidden="true">
											<Icon name="pencil" size={14} />
										</span>
									{/if}
								</button>
							</p>
						{/if}
					</div>
				</div>
			{/if}

			<div class="ship-panel">
				{#if data.justShipped && data.waiting}
					<Alert variant="success">shipped! a reviewer looks at it within 3 days.</Alert>
				{:else if data.waiting}
					<Alert>
						your last ship is waiting for review. reviews take up to 3 days, and you can ship again
						after.
					</Alert>
				{/if}
				{#if data.waiting}
					<form
						method="POST"
						action="?/removeFromQueue"
						class="queue-withdraw-form"
						use:enhance={() => {
							removingFromQueue = true;
							return async ({ update }) => {
								removingFromQueue = false;
								await update();
							};
						}}
					>
						{#if form?.queueError}
							<Alert variant="danger">{form.queueError}</Alert>
						{/if}
						<div class="queue-withdraw-row">
							<span class="queue-withdraw-hint">need to make changes?</span>
							<Button
								type="submit"
								variant="outline"
								size="sm"
								wobble="interact"
								loading={removingFromQueue}
							>
								<span class="btn-with-icon">
									<Icon name="close" size={14} />
									<span>remove from queue</span>
								</span>
							</Button>
						</div>
					</form>
				{:else if data.missing.length > 0 || !data.canShip}
					<!-- everything thats left, at once, so nobody fills in the project and only then hears about their id -->
					<Card paper seed={project.id} padding="md" wobble="always">
						<div class="todo-card">
							<p class="note">before you can ship it:</p>
							<div
								class="todo-links-wrap"
								class:is-collapsed={canCollapseTodo && !todoExpanded}
							>
								<div class="todo-links">
									{#each data.missing as item (item)}
										<button
											type="button"
											class="todo-item-link"
											onclick={() => handleMissingClick(item)}
										>
											<span>add {item}</span>
											<Icon
												name={item === 'a cover image'
													? 'image'
													: item === 'a journal entry'
														? 'plus'
														: item === 'the hackatime project'
															? 'clock'
															: 'pencil'}
												size={14}
											/>
										</button>
									{/each}
									{#if !data.canShip}
										<a class="todo-item-link" href="/account">
											<span>verify your hack club id</span>
											<Icon name="arrow-right" size={14} />
										</a>
									{/if}
								</div>

								{#if canCollapseTodo && !todoExpanded}
									<div class="todo-fade">
										<button
											type="button"
											class="todo-expand-btn"
											onclick={() => (todoExpanded = true)}
										>
											view more ({totalTodoCount - 3} more)
										</button>
									</div>
								{/if}
							</div>

							{#if canCollapseTodo && todoExpanded}
								<button
									type="button"
									class="todo-collapse-btn"
									onclick={() => (todoExpanded = false)}
								>
									show less
								</button>
							{/if}
						</div>
					</Card>
				{:else}
					<Card paper padding="md" seed={project.id + 7}>
						<div class="ready-box">
							<p class="ready-title">ready to ship</p>
							<p class="small">you add the demo link and screenshots when you ship.</p>
							<Button
								variant="primary"
								wobble="interact"
								onclick={() => void goto(`/projects/${project.id}/ship`)}
							>
								{data.ships.length > 0 ? 'ship an update' : 'ship it'}
							</Button>
						</div>
					</Card>
				{/if}
			</div>
		</div>
	</div>

	<hr class="perf" />

	<section id="timeline" class="part journal-part" bind:this={journalSectionEl}>
		<div class="journal-header">
			<h2>activity</h2>
			<Button
				variant={journalFormOpen ? 'outline' : 'primary'}
				size="sm"
				wobble="interact"
				disabled={isPendingReview}
				title={isPendingReview ? 'Locked while waiting for review' : undefined}
				onclick={() => {
					if (!isPendingReview) journalFormOpen = !journalFormOpen;
				}}
			>
				<span class="btn-with-icon">
					<Icon name={journalFormOpen ? 'close' : 'plus'} size={15} />
					<span>{journalFormOpen ? 'close' : 'new entry'}</span>
				</span>
			</Button>
		</div>

		{#if journalFormOpen}
			<div class="inline-composer" transition:slide={{ duration: 240, easing: cubicOut }}>
				<Card
					torn
					tornEdges={['top', 'right', 'bottom', 'left']}
					paper
					padding="md"
					seed={project.id + 55}
				>
					<JournalComposer
						projectId={project.id}
						emojis={mergedEmojis}
						initialValues={form?.journalValues}
						errorMessage={form?.journalError}
						onSuccess={() => (journalFormOpen = false)}
						onCancel={() => (journalFormOpen = false)}
					/>
				</Card>
			</div>
		{/if}

		{#each timelineBlocks as block (block.key)}
			{#if block.kind === 'separator'}
				{@const ship = block.event.ship}
				<div class="approved-separator">
					<svg class="sep-line" viewBox="0 0 120 8" preserveAspectRatio="none" aria-hidden="true">
						<path d="M0 4 C35 2.8 85 5.2 120 4" />
					</svg>
					<div class="approved-pill">
						<Icon name="check" size={15} />
						<span>
							ship {ship.number} approved
							{#if ship.approvedHours !== null}
								· {formatAmount(ship.approvedHours)} h
							{/if}
							{#if ship.rolls !== null}
								· {formatAmount(ship.rolls)} rolls
							{/if}
						</span>
					</div>
					<svg class="sep-line" viewBox="0 0 120 8" preserveAspectRatio="none" aria-hidden="true">
						<path d="M0 4 C35 5.2 85 2.8 120 4" />
					</svg>
				</div>
			{:else}
				<ol class="journal-timeline">
					{#each block.events as ev, i (ev.key)}
						{@const isLast = i === block.events.length - 1}
						<li class="jt-item" transition:slide={{ duration: 220, easing: cubicOut }}>
							<div class="jt-rail" aria-hidden="true">
								<span class="jt-icon">
									<Icon name={ev.icon} size={18} />
								</span>
								{#if !isLast}
									<div class="jt-line-wrap">
										<svg
											class="jt-line-svg"
											viewBox="0 0 12 100"
											preserveAspectRatio="none"
											aria-hidden="true"
										>
											<path d={timelinePath(ev.seed)} />
										</svg>
									</div>
								{/if}
							</div>

							<div class="jt-body">
								{#if ev.kind === 'journal'}
									{@const entry = ev.entry}
									{@const isEditing = editingEntryId === entry.id}
									{@const entryLocked =
										isPendingReview ||
										(latestApprovedShipAt !== null &&
											new Date(entry.loggedAt).getTime() <= latestApprovedShipAt)}
									{@const lapseUrls = parseLapseUrls(entry.lapseUrl)}
									<div class="entry-head">
										<div class="entry-title-row">
											<h3 class="entry-title">
												<EmojiText text={entry.title} emojis={mergedEmojis} />
											</h3>
											<div class="entry-meta">
												<Badge variant="outline" size="sm">
													{formatAmount(entry.timeLogged)} h
												</Badge>
												{#if !isEditing && !entryLocked}
													<DropdownMenu
														items={entryMenuItems()}
														placement="bottom-end"
														size="sm"
														label="journal entry actions"
														onSelect={(item) => {
															if (item.id === 'edit') startEntryEdit(entry);
															else if (item.id === 'delete') void deleteJournalEntry(entry.id);
														}}
													>
														{#snippet trigger()}
															<span class="entry-more-btn" aria-hidden="true">
																<svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
																	<rect x="2" y="6.5" width="3" height="3" />
																	<rect x="6.5" y="6.5" width="3" height="3" />
																	<rect x="11" y="6.5" width="3" height="3" />
																</svg>
															</span>
														{/snippet}
													</DropdownMenu>
												{/if}
											</div>
										</div>
										<span class="entry-date">{formatDateTime(ev.timestamp)}</span>
									</div>

									<div class="jt-card">
										{#if isEditing}
											<div class="entry-editor-box" transition:slide={{ duration: 220, easing: cubicOut }}>
												<JournalComposer
													projectId={project.id}
													action="?/updateJournalEntry"
													entryId={entry.id}
													submitLabel="save changes"
													emojis={mergedEmojis}
													initialValues={{
														title: entry.title,
														content: entry.content,
														timeLogged: String(entry.timeLogged),
														lapseUrl: entry.lapseUrl ?? ''
													}}
													errorMessage={entryEditError || form?.journalEditError}
													onSuccess={() => (editingEntryId = null)}
													onCancel={() => (editingEntryId = null)}
												/>
											</div>
										{:else}
											<Card
												torn
												tornEdges={['top', 'right', 'bottom', 'left']}
												paper
												padding="md"
												seed={entry.id + 100}
											>
												<Markdown source={entry.content} emojis={mergedEmojis} />
												{#if lapseUrls.length > 0}
													<svg
														class="card-dashed-sep"
														viewBox="0 0 200 8"
														preserveAspectRatio="none"
														aria-hidden="true"
													>
														<path d="M0 4 C45 2.6 115 5.4 200 4" />
													</svg>
													<div class="lapse-cards-grid">
														{#each lapseUrls as url, lIdx (url + lIdx)}
															<a
																class="lapse-card"
																href={url}
																target="_blank"
																rel="noopener nofollow"
															>
																<div class="lapse-card-left">
																	<Icon name="link" size={14} />
																	<div class="lapse-card-text">
																		<span class="lapse-card-title">
																			{lapseUrls.length === 1 ? 'lapse' : `lapse ${lIdx + 1}`}
																		</span>
																		<span class="lapse-card-url">{shortUrl(url)}</span>
																	</div>
																</div>
																<Icon name="external-link" size={14} />
															</a>
														{/each}
													</div>
												{/if}
											</Card>
										{/if}
									</div>
								{:else if ev.kind === 'ship_submitted'}
									<div class="entry-head">
										<div class="entry-title-row">
											<h3 class="entry-title">ship {ev.ship.number} submitted for review</h3>
											{#if ev.ship.shipType}
												<div class="entry-meta">
													<Badge variant="outline" size="sm">{ev.ship.shipType}</Badge>
												</div>
											{/if}
										</div>
										<span class="entry-date">{formatDateTime(ev.timestamp)}</span>
									</div>
								{:else if ev.kind === 'ship_approved_note'}
									<div class="entry-head">
										<div class="entry-title-row">
											<h3 class="entry-title">
												approved{ev.ship.reviewerName ? ` by @${ev.ship.reviewerName}` : ''}
											</h3>
										</div>
										<span class="entry-date">{formatDateTime(ev.timestamp)}</span>
									</div>

									{#if ev.ship.noteToMaker}
										<div class="jt-card">
											<Card
												torn
												tornEdges={['top', 'right', 'bottom', 'left']}
												paper
												bg="#e6f6ec"
												borderColor="#1b873f"
												textColor="#103d20"
												padding="md"
												seed={ev.ship.id + 300}
											>
												<p class="reviewer-note in-card">{ev.ship.noteToMaker}</p>
											</Card>
										</div>
									{/if}
								{:else if ev.kind === 'ship_returned'}
									<div class="entry-head">
										<div class="entry-title-row">
											<h3 class="entry-title">
												{#if ev.ship.status === 'sent_back'}
													returned for changes{ev.ship.reviewerName
														? ` by @${ev.ship.reviewerName}`
														: ''}
												{:else}
													rejected{ev.ship.reviewerName ? ` by @${ev.ship.reviewerName}` : ''}
												{/if}
											</h3>
										</div>
										<span class="entry-date">{formatDateTime(ev.timestamp)}</span>
									</div>

									{#if ev.ship.noteToMaker}
										<div class="jt-card">
											<Card
												torn
												tornEdges={['top', 'right', 'bottom', 'left']}
												paper
												bg="#fff3bf"
												borderColor="#7c5800"
												textColor="#3a2700"
												padding="md"
												seed={ev.ship.id + 200}
											>
												<p class="reviewer-note in-card">{ev.ship.noteToMaker}</p>
											</Card>
										</div>
									{/if}
								{:else}
									<div class="entry-head">
										<h3 class="entry-title">project created</h3>
										<span class="entry-date">{formatDateTime(ev.timestamp)}</span>
									</div>
								{/if}
							</div>
						</li>
					{/each}
				</ol>
			{/if}
		{/each}
	</section>

	<Dialog bind:open={deleteOpen} title="delete {project.name}?" torn size="sm">
		<form
			method="POST"
			action="?/deleteProject"
			class="delete-form"
			use:enhance={() => {
				deletingProject = true;
				return async ({ update }) => {
					deletingProject = false;
					await update();
				};
			}}
		>
			{#if form?.deleteError}
				<Alert variant="danger">{form.deleteError}</Alert>
			{/if}
			<p class="delete-copy">this removes the project and its journal entries. it cant be undone.</p>
			<div class="delete-actions">
				<Button variant="outline" size="sm" onclick={() => (deleteOpen = false)}>cancel</Button>
				<Button type="submit" variant="danger" size="sm" loading={deletingProject}>
					delete project
				</Button>
			</div>
		</form>
	</Dialog>

	<Dialog
		bind:open={downgradeOpen}
		title="downgrade from tier 4?"
		torn
		size="sm"
	>
		<div class="delete-form">
			<p class="delete-copy">
				you're switching <strong>{project.name}</strong> from tier 4 to
				<strong>{downgradeTarget ? downgradeTarget.replace('tier', 'tier ') : 'no tier'}</strong>.
				you may need to submit a new pitch to move it back to tier 4 later.
			</p>
			<p class="tier-modal-note">this change will be recorded in your pitch history.</p>
			<div class="delete-actions">
				<Button variant="outline" size="sm" onclick={() => (downgradeOpen = false)}>cancel</Button>
				<Button
					variant="danger"
					size="sm"
					loading={savingTier}
					onclick={() => void saveTierValue(downgradeTarget)}
				>
					confirm downgrade
				</Button>
			</div>
		</div>
	</Dialog>

	<Dialog
		bind:open={upgradeOpen}
		title="pitch {project.name} for tier 4"
		description="same {project.kind} project — once approved, only its tier updates to tier 4."
		torn
		size="lg"
	>
		<form
			id="tier4-upgrade-form"
			method="POST"
			action="?/submitTier4Pitch"
			class="upgrade-form"
			use:enhance={() => {
				if (project.kind === 'hardware' && upgradeNewBomItem.trim() && upgradeNewBomPrice.trim()) {
					const p = parseBomPrice(upgradeNewBomPrice);
					if (Number.isFinite(p) && p >= 0 && upgradeBomRows.length < 35) {
						upgradeBomRows = [
							...upgradeBomRows,
							{ id: upgradeBomSeq++, item: upgradeNewBomItem.trim(), price: p.toFixed(2) }
						];
						upgradeNewBomItem = '';
						upgradeNewBomPrice = '';
					}
				}
				submittingUpgrade = true;
				upgradeFormErr = '';
				upgradeFieldErrs = {};
				return async ({ result, update }) => {
					submittingUpgrade = false;
					if (result.type === 'success') {
						upgradeOpen = false;
						await update({ reset: false });
						await invalidateAll();
					} else if (result.type === 'failure') {
						const d = result.data as {
							pitchProblem?: string;
							pitchFieldErrors?: Record<string, string>;
						} | null;
						upgradeFormErr = d?.pitchProblem ?? 'please check the pitch fields.';
						upgradeFieldErrs = d?.pitchFieldErrors ?? {};
					} else {
						await update({ reset: false });
					}
				};
			}}
		>
			<input type="hidden" name="hours" value={normalizedUpgradeHours} />
			<input type="hidden" name="bomJson" value={serializedUpgradeBom} />

			{#if !data.pitchSlackConfigured}
				<Alert variant="neutral">
					slack pitch channel isn't configured on this server yet.
				</Alert>
			{/if}
			{#if upgradeFormErr}
				<Alert variant="danger">{upgradeFormErr}</Alert>
			{/if}

			<div class="upgrade-field">
				<label class="upgrade-label" for="upg-scope">what you're building &amp; why it's tier 4</label>
				<Textarea
					id="upg-scope"
					name="scopeSummary"
					rows={3}
					maxlength={1500}
					required
					placeholder="core features, architecture, and how it stays unenshittified."
					error={upgradeFieldErrs.scopeSummary}
					bind:value={upgradeScope}
				/>
			</div>

			<div class="upgrade-field">
				<label class="upgrade-label" for="upg-replaces">what it replaces &amp; how it got worse</label>
				<Textarea
					id="upg-replaces"
					name="replacesWhat"
					rows={2}
					maxlength={1000}
					required
					placeholder="name the app or product and explain its ads, tracking, paywalls, or lock-in."
					error={upgradeFieldErrs.replacesWhat}
					bind:value={upgradeReplaces}
				/>
			</div>

			<div class="upgrade-row-2">
				<div class="upgrade-field">
					<label class="upgrade-label" for="upg-hours">estimated hours</label>
					<Input
						id="upg-hours"
						inputmode="decimal"
						maxlength={12}
						required
						placeholder="e.g. 60"
						error={upgradeFieldErrs.hours}
						value={upgradeHours}
						onfocus={() => {
							upgradeHours = sanitizeUpgradeHours(upgradeHours);
						}}
						oninput={(e) => {
							const cleaned = sanitizeUpgradeHours(e.currentTarget.value);
							upgradeHours = cleaned;
							if (e.currentTarget.value !== cleaned) e.currentTarget.value = cleaned;
						}}
						onblur={() => {
							upgradeHours = formatUpgradeHours(upgradeHours);
						}}
					/>
				</div>

				<div class="upgrade-field">
					<label class="upgrade-label" for="upg-links">extra links &amp; notes (optional)</label>
					<Input
						id="upg-links"
						name="extraLinks"
						maxlength={500}
						placeholder="repo, mockups, article..."
						bind:value={upgradeLinks}
					/>
				</div>
			</div>

			{#if project.kind === 'software'}
				<div class="upgrade-field">
					<label class="upgrade-label" for="upg-demo">how will you demo it?</label>
					<Textarea
						id="upg-demo"
						name="demo"
						rows={2}
						maxlength={800}
						required
						placeholder="e.g. public hosted link, desktop release, CLI package..."
						error={upgradeFieldErrs.demo}
						bind:value={upgradeDemo}
					/>
				</div>
			{:else}
				<div class="upgrade-field">
					<span class="upgrade-label">rough bom</span>
					<div class="bom-table-wrap">
						<table class="upg-bom-table">
							<thead>
								<tr>
									<th class="col-item">item</th>
									<th class="col-price">est. cost</th>
									<th class="col-act"></th>
								</tr>
							</thead>
							<tbody>
								{#each upgradeBomRows as row (row.id)}
									<tr>
										<td class="col-item">
											<input
												type="text"
												class="upg-bom-input"
												maxlength={80}
												bind:value={row.item}
											/>
										</td>
										<td class="col-price">
											<div class="upg-bom-price">
												<span>$</span>
												<input
													type="text"
													inputmode="decimal"
													class="upg-bom-input is-num"
													bind:value={row.price}
													onblur={() => {
														const n = parseBomPrice(row.price);
														if (Number.isFinite(n) && n >= 0) row.price = n.toFixed(2);
													}}
												/>
											</div>
										</td>
										<td class="col-act">
											<button
												type="button"
												class="upg-bom-del"
												aria-label="Remove row"
												onclick={() => {
													upgradeBomRows = upgradeBomRows.filter((r) => r.id !== row.id);
												}}
											>
												<Icon name="close" size={14} />
											</button>
										</td>
									</tr>
								{/each}
								<tr>
									<td class="col-item">
										<input
											bind:this={upgradeBomItemEl}
											type="text"
											class="upg-bom-draft"
											maxlength={80}
											placeholder="add part (e.g. RP2040)"
											bind:value={upgradeNewBomItem}
											onkeydown={(e) => {
												if (e.key === 'Enter') {
													e.preventDefault();
													addUpgradeBomRow();
												}
											}}
										/>
									</td>
									<td class="col-price">
										<div class="upg-bom-draft-price">
											<span>$</span>
											<input
												type="text"
												inputmode="decimal"
												class="upg-bom-draft is-num"
												placeholder="0.00"
												bind:value={upgradeNewBomPrice}
												onkeydown={(e) => {
													if (e.key === 'Enter') {
														e.preventDefault();
														addUpgradeBomRow();
													}
												}}
											/>
										</div>
									</td>
									<td class="col-act">
										<button type="button" class="upg-bom-add" onclick={addUpgradeBomRow}>
											+ add
										</button>
									</td>
								</tr>
							</tbody>
							<tfoot>
								<tr>
									<td class="col-item">total ({upgradeBomRows.length})</td>
									<td class="col-price">${upgradeBomTotal.toFixed(2)}</td>
									<td class="col-act"></td>
								</tr>
							</tfoot>
						</table>
					</div>
					{#if upgradeBomErr}
						<p class="upgrade-err">{upgradeBomErr}</p>
					{/if}
					{#if upgradeFieldErrs.bom}
						<p class="upgrade-err">{upgradeFieldErrs.bom}</p>
					{/if}
				</div>
			{/if}
		</form>

		{#snippet footer()}
			<Button variant="outline" size="sm" onclick={() => (upgradeOpen = false)}>cancel</Button>
			<Button
				type="submit"
				form="tier4-upgrade-form"
				variant="primary"
				size="sm"
				loading={submittingUpgrade}
			>
				{submittingUpgrade ? 'submitting...' : 'submit upgrade pitch'}
			</Button>
		{/snippet}
	</Dialog>
</div>

<style>
	.tier-pill-trigger {
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
	}
	.tier-pill-trigger:disabled {
		cursor: not-allowed;
		opacity: 0.7;
	}
	.tier-empty-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 9px;
		border-radius: var(--ui-radius-pill, 9999px);
		border: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface-muted, #f1e6dc);
		color: var(--ui-muted);
		font-size: 0.78rem;
	}
	.tier-pill-trigger:hover .tier-empty-pill {
		border-color: var(--ui-border, #230b47);
		color: var(--ui-ink, #2b0f54);
	}
	.tier-flyout {
		min-width: 270px;
		max-width: 310px;
	}
	.tier-list {
		display: grid;
		gap: 4px;
	}
	.tier-opt {
		display: grid;
		gap: 2px;
		width: 100%;
		padding: 7px 9px;
		border: 1.5px solid transparent;
		border-radius: 6px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-body);
		text-align: left;
		cursor: pointer;
	}
	.tier-opt:hover,
	.tier-opt.is-selected {
		background: var(--ui-selected-bg, color-mix(in srgb, var(--ui-accent) 25%, #ffffff));
		border-color: var(--ui-border-soft, #d5c6bd);
	}
	.tier-opt-top {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}
	.tier-opt-name {
		font-family: var(--ui-font-heading);
		font-size: 0.88rem;
	}
	.tier-opt-rate,
	.tier-opt-hint {
		font-size: 0.75rem;
		color: var(--ui-muted);
	}
	.upgrade-pending-link {
		text-decoration: none;
	}
	.tier-modal-note {
		margin: 0;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}
	.upgrade-form {
		display: grid;
		gap: 18px;
		padding: 6px 0 10px;
		font-family: var(--ui-font-body);
	}
	.upgrade-field {
		display: grid;
		gap: 7px;
		min-width: 0;
	}
	.upgrade-field :global(.ui-field),
	.upgrade-field :global(.ui-input-box) {
		min-width: 0;
		width: 100%;
		box-sizing: border-box;
	}
	.upgrade-field :global(.ui-input-box input) {
		min-width: 0;
	}
	.upgrade-row-2 {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr);
		gap: 18px;
		align-items: start;
	}
	.upgrade-label {
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		color: var(--ui-muted);
	}
	.upgrade-err {
		margin: 0;
		font-size: 0.82rem;
		color: var(--ui-danger, #c62828);
	}
	.bom-table-wrap {
		overflow-x: auto;
	}
	.upg-bom-table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
		font-size: 0.92rem;
	}
	.upg-bom-table th,
	.upg-bom-table td {
		padding: 8px 6px;
		border-bottom: 1px dashed var(--ui-border-soft, #d5c6bd);
		vertical-align: middle;
	}
	.upg-bom-table thead th {
		padding: 4px 10px 10px;
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		color: var(--ui-muted);
		border-bottom: 2px solid var(--ui-border);
		text-align: left;
	}
	.upg-bom-table .col-price {
		width: 128px;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.upg-bom-table .col-act {
		width: 74px;
		text-align: right;
	}
	.upg-bom-input,
	.upg-bom-draft {
		width: 100%;
		height: 36px;
		min-width: 0;
		padding: 0 10px;
		border-radius: 7px;
		background: transparent;
		color: var(--ui-ink);
		font-family: var(--ui-font-body);
		font-size: 0.92rem;
		box-sizing: border-box;
	}
	.upg-bom-input {
		border: 1px solid transparent;
	}
	.upg-bom-input:focus {
		border-color: var(--ui-border);
		background: var(--ui-surface);
		outline: none;
	}
	.upg-bom-draft {
		border: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface);
	}
	.upg-bom-draft:focus {
		border-style: solid;
		border-color: var(--ui-border);
		outline: none;
	}
	.upg-bom-price,
	.upg-bom-draft-price {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-left: 6px;
		padding: 0 10px;
		border-radius: 7px;
		box-sizing: border-box;
	}
	.upg-bom-draft-price {
		height: 36px;
		border: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface);
	}
	.upg-bom-price .upg-bom-input,
	.upg-bom-draft-price .upg-bom-draft {
		border: 0;
		padding: 0;
		height: 100%;
		text-align: right;
		background: transparent;
	}
	.upg-bom-add {
		height: 36px;
		padding: 0 11px;
		border-radius: 7px;
		border: var(--ui-border-width, 2px) solid var(--ui-border);
		background: var(--ui-surface);
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		cursor: pointer;
	}
	.upg-bom-del {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border: 0;
		background: transparent;
		color: var(--ui-muted);
		cursor: pointer;
	}
	.upg-bom-table tfoot td {
		padding: 12px 10px 4px;
		border-top: 2px solid var(--ui-border);
		border-bottom: 0;
		font-family: var(--ui-font-heading);
	}
	@media (max-width: 560px) {
		.upgrade-row-2 {
			grid-template-columns: 1fr;
		}
	}

	.sr-only-input {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		border: 0;
	}

	.top-cover-wrap {
		position: relative;
		width: 100%;
	}

	.cover-back-btn {
		position: absolute;
		top: 24px;
		left: 20px;
		z-index: 6;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 11px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(in srgb, var(--ui-bg, #fff5ed) 92%, transparent);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.85rem;
		line-height: 1.2;
		text-decoration: none;
		box-shadow: 0 2px 8px rgba(35, 11, 71, 0.14);
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.cover-back-btn:hover {
		background: var(--ui-surface, #ffffff);
		transform: translateY(-1px);
	}

	.top-cover {
		position: relative;
		display: block;
		width: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		aspect-ratio: 21 / 9;
		min-height: 200px;
		max-height: 310px;
		overflow: hidden;
		background: var(--ui-bg, #fff5ed);
		cursor: pointer;
	}

	.cover-visual {
		width: 100%;
		height: 100%;
		transition:
			filter 0.2s ease,
			transform 0.2s ease;
	}

	.top-cover.is-locked {
		cursor: default;
	}

	.top-cover:not(.is-locked):hover .cover-visual,
	.top-cover:not(.is-locked):focus-visible .cover-visual,
	.top-cover.is-uploading .cover-visual {
		filter: blur(6px) brightness(0.82);
		transform: scale(1.03);
	}

	.cover-upload-overlay {
		position: absolute;
		inset: 0 0 42px 0;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: center;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.18s ease;
	}

	.top-cover:hover .cover-upload-overlay,
	.top-cover:focus-visible .cover-upload-overlay,
	.top-cover.is-uploading .cover-upload-overlay {
		opacity: 1;
	}

	.cover-upload-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 14px;
		border-radius: 8px;
		border: 2px solid var(--ui-border, #230b47);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
	}

	.cover-visual img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.media-fallback {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding-bottom: 52px;
		color: #fff5ed;
		overflow: hidden;
	}

	.pixel-bg-svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}

	.no-cover-badge {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		font-size: 0.82rem;
		letter-spacing: 0.03em;
		opacity: 0.9;
		text-align: center;
	}

	.no-cover-svg {
		width: 44px;
		height: 36px;
	}

	.cover-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -2px;
		pointer-events: none;
		z-index: 2;
	}

	.cover-seam :global(.ui-dither-edge) {
		margin: 0;
	}

	.header-part {
		position: relative;
		z-index: 3;
		margin-top: -2px;
		padding-top: 12px;
		padding-bottom: 24px;
		background: var(--ui-bg, #fff5ed);
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	h1 {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.title-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: none;
	}

	.repo-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 12px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		font-family: var(--ui-font-heading);
		font-size: 0.88rem;
		line-height: 1.2;
		transition: background-color 0.14s ease;
	}

	.repo-btn:hover {
		background: var(--ui-surface-hover);
	}

	.repo-btn.is-missing {
		border-style: dashed;
		color: var(--ui-muted);
	}

	.repo-btn.is-missing:hover {
		color: var(--ui-ink);
	}

	.more-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.project-desc {
		margin: 0;
		font-size: 1rem;
		line-height: 1.55;
		color: var(--ui-ink);
		overflow-wrap: anywhere;
	}

	.replaces-card {
		display: flex;
		flex-direction: column;
		justify-content: flex-start;
		gap: 16px;
		width: 100%;
		height: 100%;
		padding: 16px 18px;
		border-radius: 8px;
		background: var(--ui-surface-muted, #f1e6dc);
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	.replaces-card.is-split {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: 1fr auto 1fr;
		gap: 0;
		padding: 0;
	}

	.replaces-section {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 6px;
		padding: 14px 18px;
	}

	.replaces-card:not(.is-split) .replaces-section {
		padding: 0;
	}

	.replaces-divider-svg {
		display: block;
		width: 100%;
		height: 8px;
		overflow: visible;
	}

	.replaces-divider-svg path {
		fill: none;
		stroke: var(--ui-border-soft, #d5c6bd);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.section-head-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.source-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 9px;
		border: 1.5px solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		font-family: var(--ui-font-heading);
		font-size: 0.78rem;
		line-height: 1.2;
		transition: background-color 0.14s ease;
	}

	.source-btn:hover {
		background: var(--ui-surface-hover);
	}

	.replaces-head {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-family: var(--ui-font-heading);
		font-size: 0.96rem;
		color: var(--ui-muted);
	}

	.replaces-v {
		margin: 0;
		color: var(--ui-ink);
		font-size: 1.05rem;
		font-weight: 600;
		line-height: 1.45;
		overflow-wrap: anywhere;
	}

	.replaces-v.is-body {
		font-size: 0.95rem;
		font-weight: normal;
		line-height: 1.5;
	}

	.title-editable-wrap {
		min-width: 0;
		flex: 1 1 auto;
	}

	.editable-target {
		display: block;
	}

	.inline-edit-trigger {
		display: inline-flex;
		align-items: baseline;
		gap: 8px;
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		user-select: none;
		-webkit-user-select: none;
		max-width: 100%;
	}

	.inline-edit-trigger.is-locked {
		cursor: default;
	}

	.inline-edit-trigger.is-empty {
		color: var(--ui-muted);
		font-style: italic;
		font-weight: normal;
	}

	.hover-pencil {
		display: inline-flex;
		align-items: center;
		color: var(--ui-muted);
		opacity: 0;
		flex: none;
		transition: opacity 0.14s ease;
	}

	.inline-edit-trigger:hover .hover-pencil,
	.inline-edit-trigger:focus-visible .hover-pencil {
		opacity: 0.78;
	}

	.source-wrap {
		position: relative;
	}

	.source-btn.is-empty {
		border-style: dashed;
		color: var(--ui-muted);
		cursor: pointer;
	}

	.flyout-form {
		display: grid;
		gap: 8px;
		min-width: 240px;
	}

	.flyout-label {
		font-family: var(--ui-font-heading);
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.flyout-hint {
		font-size: 0.74rem;
		color: var(--ui-muted);
	}

	.flyout-actions {
		display: flex;
		justify-content: flex-end;
		gap: 6px;
	}

	.hackatime-list {
		display: grid;
		gap: 3px;
		max-height: 170px;
		overflow-y: auto;
	}

	.hackatime-opt {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		width: 100%;
		padding: 6px 8px;
		border: 1.5px solid transparent;
		border-radius: 6px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font);
		font-size: 0.85rem;
		text-align: left;
		cursor: pointer;
	}

	.hackatime-opt:hover,
	.hackatime-opt.is-selected {
		background: var(--ui-selected-bg, color-mix(in srgb, var(--ui-accent) 25%, #ffffff));
		border-color: var(--ui-border-soft, #d5c6bd);
	}

	.hackatime-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hackatime-time {
		flex: none;
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.hackatime-empty {
		margin: 6px 2px;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.entry-meta :global(.ui-menu-trigger) {
		height: 25px;
		min-height: 25px;
		padding: 0 7px;
		border-radius: 6px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border-color: var(--ui-border, #230b47);
	}

	.entry-meta :global(.ui-menu-trigger:hover) {
		background: var(--ui-surface-hover);
	}

	.entry-meta :global(.ui-menu-chev) {
		display: none;
	}

	.entry-more-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
	}

	.entry-editor-box {
		padding: 14px;
		border: 2px solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius, 10px);
		background: var(--ui-surface, #ffffff);
	}

	.card-dashed-sep {
		display: block;
		width: 100%;
		height: 8px;
		margin: 12px 0 10px;
		overflow: visible;
	}

	.card-dashed-sep path {
		fill: none;
		stroke: var(--ui-border-soft, #d5c6bd);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.lapse-cards-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
		gap: 8px;
	}

	.lapse-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 8px 12px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		border-radius: 7px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		min-width: 0;
		transition:
			border-color 0.14s ease,
			background-color 0.14s ease;
	}

	.lapse-card:hover {
		border-color: var(--ui-border, #230b47);
		background: var(--ui-surface-hover);
	}

	.lapse-card-left {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.lapse-card-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.lapse-card-title {
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		line-height: 1.2;
	}

	.lapse-card-url {
		font-size: 0.76rem;
		color: var(--ui-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.is-highlighted {
		border-radius: 7px;
		box-shadow: 0 0 0 3px var(--ui-accent, #ffbfea);
		animation: target-pulse 1.4s ease-out;
	}

	@keyframes target-pulse {
		0% {
			box-shadow: 0 0 0 5px var(--ui-accent, #ffbfea);
		}
		100% {
			box-shadow: 0 0 0 0 transparent;
		}
	}

	.main-cards-grid {
		margin-top: 6px;
		display: grid;
		grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		gap: 20px;
		align-items: stretch;
	}

	.ship-panel {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.queue-withdraw-form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.queue-withdraw-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.queue-withdraw-hint {
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.ship-panel :global(.ui-card-wrap),
	.ship-panel :global(.ui-card) {
		height: 100%;
	}

	.main-cards-grid.is-single {
		grid-template-columns: minmax(0, 1fr);
	}

	.todo-card {
		font-size: 0.98rem;
	}

	.todo-links-wrap {
		position: relative;
		margin-top: 10px;
	}

	.todo-links-wrap.is-collapsed {
		max-height: 150px;
		overflow: hidden;
	}

	.todo-links {
		display: grid;
		gap: 8px;
	}

	.todo-fade {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 68px;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		padding-bottom: 6px;
		background: linear-gradient(
			to bottom,
			transparent 0%,
			color-mix(in srgb, var(--ui-surface, #ffffff) 78%, transparent) 45%,
			var(--ui-surface, #ffffff) 90%
		);
		backdrop-filter: blur(2px);
	}

	.todo-expand-btn,
	.todo-collapse-btn {
		border: 1.5px solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-pill, 9999px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.8rem;
		padding: 4px 12px;
		cursor: pointer;
	}

	.todo-expand-btn:hover,
	.todo-collapse-btn:hover {
		background: var(--ui-surface-hover);
	}

	.todo-collapse-btn {
		margin-top: 10px;
		display: block;
		margin-inline: auto;
	}

	.todo-item-link {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 8px 10px;
		border-radius: 7px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		font-family: inherit;
		font-size: 0.9rem;
		text-align: left;
		cursor: pointer;
		transition:
			border-color 0.14s ease,
			background-color 0.14s ease;
	}

	.todo-item-link:hover {
		border-color: var(--ui-border, #230b47);
		background: var(--ui-surface-hover);
	}

	.ready-box {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 10px;
	}

	.ready-title {
		margin: 0;
		font-family: var(--ui-font-heading);
		font-size: 1.15rem;
	}

	.small {
		margin: 0;
		font-size: 0.875rem;
		color: var(--ui-muted);
	}

	.note {
		margin: 0;
		color: var(--ui-muted);
	}

	h2 {
		font-size: 2rem;
		margin-bottom: 24px;
	}

	.reviewer-note {
		margin-top: 12px;
		overflow-wrap: anywhere;
	}

	.reviewer-note.in-card {
		margin-top: 0;
	}

	.delete-form {
		display: grid;
		gap: 14px;
	}

	.delete-copy {
		margin: 0;
		color: var(--ui-muted);
		line-height: 1.5;
	}

	.delete-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
	}

	.journal-part {
		padding-top: 24px;
		padding-bottom: 28px;
	}

	.journal-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 20px;
	}

	.journal-header h2 {
		margin-bottom: 0;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.inline-composer {
		position: relative;
		z-index: 25;
		margin-bottom: 24px;
	}

	.approved-separator {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 12px;
		margin: 14px 0;
	}

	.sep-line {
		width: 100%;
		height: 8px;
		overflow: visible;
	}

	.sep-line path {
		fill: none;
		stroke: var(--ui-success, #1b873f);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.approved-pill {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 5px 12px;
		border-radius: var(--ui-radius-pill, 9999px);
		border: 1.5px solid var(--ui-success-border, #230b47);
		background: var(--ui-success-bg, #e6f6ec);
		color: var(--ui-success, #1b873f);
		font-family: var(--ui-font-heading);
		font-size: 0.88rem;
		white-space: nowrap;
	}

	.journal-timeline {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}

	.jt-item {
		display: grid;
		grid-template-columns: 20px minmax(0, 1fr);
		gap: 10px;
	}

	.jt-rail {
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.jt-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: var(--ui-ink, #2b0f54);
		margin-top: 3px;
		flex: none;
	}

	.jt-line-wrap {
		position: relative;
		width: 12px;
		flex: 1;
		min-height: 8px;
		margin-top: 4px;
	}

	.jt-line-svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		overflow: visible;
	}

	.jt-line-svg path {
		fill: none;
		stroke: var(--ui-muted, #6b4718);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.jt-body {
		min-width: 0;
		padding-bottom: 14px;
	}

	.jt-item:last-child .jt-body {
		padding-bottom: 0;
	}

	.jt-card {
		min-width: 0;
		margin-top: 10px;
	}

	.entry-head {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 4px;
	}

	.entry-title-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 8px 12px;
	}

	.entry-title {
		margin: 0;
		font-size: 1.15rem;
		max-width: 66.666%;
		overflow-wrap: anywhere;
	}

	.entry-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		flex: none;
	}

	.entry-date {
		font-size: 0.84rem;
		color: var(--ui-muted);
	}

	@media (max-width: 720px) {
		.title-editable-wrap {
		min-width: 0;
		flex: 1 1 auto;
	}

	.editable-target {
		display: block;
	}

	.inline-edit-trigger {
		display: inline-flex;
		align-items: baseline;
		gap: 8px;
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		user-select: none;
		-webkit-user-select: none;
		max-width: 100%;
	}

	.inline-edit-trigger.is-locked {
		cursor: default;
	}

	.inline-edit-trigger.is-empty {
		color: var(--ui-muted);
		font-style: italic;
		font-weight: normal;
	}

	.hover-pencil {
		display: inline-flex;
		align-items: center;
		color: var(--ui-muted);
		opacity: 0;
		flex: none;
		transition: opacity 0.14s ease;
	}

	.inline-edit-trigger:hover .hover-pencil,
	.inline-edit-trigger:focus-visible .hover-pencil {
		opacity: 0.78;
	}

	.source-wrap {
		position: relative;
	}

	.source-btn.is-empty {
		border-style: dashed;
		color: var(--ui-muted);
		cursor: pointer;
	}

	.flyout-form {
		display: grid;
		gap: 8px;
		min-width: 240px;
	}

	.flyout-label {
		font-family: var(--ui-font-heading);
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.flyout-hint {
		font-size: 0.74rem;
		color: var(--ui-muted);
	}

	.flyout-actions {
		display: flex;
		justify-content: flex-end;
		gap: 6px;
	}

	.hackatime-list {
		display: grid;
		gap: 3px;
		max-height: 170px;
		overflow-y: auto;
	}

	.hackatime-opt {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		width: 100%;
		padding: 6px 8px;
		border: 1.5px solid transparent;
		border-radius: 6px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font);
		font-size: 0.85rem;
		text-align: left;
		cursor: pointer;
	}

	.hackatime-opt:hover,
	.hackatime-opt.is-selected {
		background: var(--ui-selected-bg, color-mix(in srgb, var(--ui-accent) 25%, #ffffff));
		border-color: var(--ui-border-soft, #d5c6bd);
	}

	.hackatime-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hackatime-time {
		flex: none;
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.hackatime-empty {
		margin: 6px 2px;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.entry-meta :global(.ui-menu-trigger) {
		height: 25px;
		min-height: 25px;
		padding: 0 7px;
		border-radius: 6px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border-color: var(--ui-border, #230b47);
	}

	.entry-meta :global(.ui-menu-trigger:hover) {
		background: var(--ui-surface-hover);
	}

	.entry-meta :global(.ui-menu-chev) {
		display: none;
	}

	.entry-more-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
	}

	.entry-editor-box {
		padding: 14px;
		border: 2px solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius, 10px);
		background: var(--ui-surface, #ffffff);
	}

	.card-dashed-sep {
		display: block;
		width: 100%;
		height: 8px;
		margin: 12px 0 10px;
		overflow: visible;
	}

	.card-dashed-sep path {
		fill: none;
		stroke: var(--ui-border-soft, #d5c6bd);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.lapse-cards-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
		gap: 8px;
	}

	.lapse-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 8px 12px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		border-radius: 7px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		text-decoration: none;
		min-width: 0;
		transition:
			border-color 0.14s ease,
			background-color 0.14s ease;
	}

	.lapse-card:hover {
		border-color: var(--ui-border, #230b47);
		background: var(--ui-surface-hover);
	}

	.lapse-card-left {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.lapse-card-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.lapse-card-title {
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		line-height: 1.2;
	}

	.lapse-card-url {
		font-size: 0.76rem;
		color: var(--ui-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.is-highlighted {
		border-radius: 7px;
		box-shadow: 0 0 0 3px var(--ui-accent, #ffbfea);
		animation: target-pulse 1.4s ease-out;
	}

	@keyframes target-pulse {
		0% {
			box-shadow: 0 0 0 5px var(--ui-accent, #ffbfea);
		}
		100% {
			box-shadow: 0 0 0 0 transparent;
		}
	}

	.main-cards-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
