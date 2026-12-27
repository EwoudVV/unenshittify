<script lang="ts">
	import { goto } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import type { Attachment } from 'svelte/attachments';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import type { PixelIconName } from '#ui/pixelarticons.ts';
	import '#ui/tokens.css';
	import { tick } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { fly, slide } from 'svelte/transition';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type LogEvent = (typeof data.events)[number];
	type EventMeta = {
		actorType: string;
		actorId: string;
		actorRole: string | null;
		avatar: string | null;
		targetType: string;
		targetId: string;
		rawDetails: unknown;
	};

	const CATEGORY_ITEMS: (TabItem & { icon?: PixelIconName })[] = [
		{ value: 'all', label: 'all' },
		{ value: 'team', label: 'team', icon: 'users' },
		{ value: 'admin', label: 'admin', icon: 'shield' },
		{ value: 'projects', label: 'projects', icon: 'folder' },
		{ value: 'ships', label: 'ships', icon: 'send' },
		{ value: 'orders', label: 'orders', icon: 'shopping-cart' },
		{ value: 'tickets', label: 'tickets', icon: 'message' },
		{ value: 'security', label: 'security', icon: 'lock' }
	];

	const IMPACT_ITEMS: TabItem[] = [
		{ value: 'all', label: 'all' },
		{ value: 'created', label: 'added', icon: 'plus' },
		{ value: 'updated', label: 'updated', icon: 'pencil' },
		{ value: 'deleted', label: 'removed', icon: 'trash' }
	];

	const TARGET_ITEMS: TabItem[] = [
		{ value: 'all', label: 'any' },
		{ value: 'team_member', label: 'member' },
		{ value: 'project', label: 'project' },
		{ value: 'site', label: 'site' },
		{ value: 'ship', label: 'ship' },
		{ value: 'order', label: 'order' }
	];

	const ACTOR_ITEMS: TabItem[] = [
		{ value: 'all', label: 'everyone' },
		{ value: 'staff', label: 'staff', icon: 'shield' },
		{ value: 'user', label: 'makers', icon: 'user' },
		{ value: 'bot', label: 'system', icon: 'terminal' }
	];

	function actionIcon(action: string): PixelIconName {
		if (action.includes('passkey')) return 'key';
		if (action.includes('lockdown')) return 'lock';
		if (action.includes('maintenance')) return 'clock';
		if (action.includes('banner')) return 'megaphone';
		if (action.includes('revoke')) return 'shield';
		if (action.startsWith('team.')) return 'users';
		if (action === 'project.delete' || action === 'pitch.delete') return 'trash';
		if (action === 'project.update') return 'pencil';
		if (action.startsWith('project.')) return 'folder';
		if (action.startsWith('ship.') || action.startsWith('review.')) return 'send';
		if (action.startsWith('order.') || action.startsWith('fulfillment.')) return 'shopping-cart';
		if (action.startsWith('ticket.') || action.startsWith('support.')) return 'message';
		return 'terminal';
	}

	const ROLE_ITEMS: TabItem[] = [
		{ value: 'all', label: 'any' },
		{ value: 'admin', label: 'admin' },
		{ value: 'reviewer', label: 'reviewer' },
		{ value: 'fulfillment', label: 'fulfillment' },
		{ value: 'team', label: 'team' },
		{ value: 'fraud', label: 'fraud' },
		{ value: 'support', label: 'support' }
	];

	const RANGE_ITEMS: TabItem[] = [
		{ value: 'all', label: 'all' },
		{ value: '1h', label: '1h' },
		{ value: '24h', label: '24h' },
		{ value: '7d', label: '7d' },
		{ value: '30d', label: '30d' },
		{ value: 'custom', label: 'custom' }
	];

	function toLocalInputValue(iso: string): string {
		if (!iso) return '';
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return '';
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
	}

	function toUtcIso(localVal: string): string {
		if (!localVal) return '';
		const d = new Date(localVal);
		return Number.isNaN(d.getTime()) ? '' : d.toISOString();
	}

	let searchDraft = $state('');
	let categoryDraft = $state('all');
	let impactDraft = $state('all');
	let targetDraft = $state('all');
	let actorDraft = $state('all');
	let roleDraft = $state('all');
	let rangeDraft = $state('all');
	let fromDraft = $state('');
	let toDraft = $state('');
	let filtersOpen = $state(false);
	let exportOpen = $state(false);
	let expandedId = $state<number | null>(null);
	let copiedId = $state<number | null>(null);
	let searchWrapEl = $state<HTMLDivElement | undefined>(undefined);
	let exportWrapEl = $state<HTMLDivElement | undefined>(undefined);
	let filterBtnWrapEl = $state<HTMLDivElement | undefined>(undefined);
	let filterRect = $state<{ top: number; left: number; width: number } | null>(null);

	const portalToBody: Attachment<HTMLElement> = (node) => {
		const themeHost = filterBtnWrapEl?.closest('.ui-theme');
		const mode = themeHost?.getAttribute('data-ui-mode');
		if (mode) node.setAttribute('data-ui-mode', mode);
		document.body.appendChild(node);
		return () => node.remove();
	};

	function syncFilterRect() {
		if (!filterBtnWrapEl) {
			filterRect = null;
			return;
		}
		const r = filterBtnWrapEl.getBoundingClientRect();
		const width = Math.min(500, window.innerWidth - 24);
		const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
		filterRect = { top: r.bottom + 6, left, width };
	}

	$effect(() => {
		if (!filtersOpen) {
			filterRect = null;
			return;
		}
		syncFilterRect();
		let raf = 0;
		const onMove = () => {
			if (raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				syncFilterRect();
			});
		};
		const onDown = (e: PointerEvent) => {
			const target = e.target as HTMLElement | null;
			if (
				filterBtnWrapEl &&
				!filterBtnWrapEl.contains(target) &&
				!target?.closest('.filters-flyout')
			) {
				filtersOpen = false;
			}
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') filtersOpen = false;
		};
		window.addEventListener('scroll', onMove, { capture: true, passive: true });
		window.addEventListener('resize', onMove, { passive: true });
		window.addEventListener('pointerdown', onDown);
		window.addEventListener('keydown', onKey);
		return () => {
			if (raf) cancelAnimationFrame(raf);
			window.removeEventListener('scroll', onMove, true);
			window.removeEventListener('resize', onMove);
			window.removeEventListener('pointerdown', onDown);
			window.removeEventListener('keydown', onKey);
		};
	});

	$effect(() => {
		searchDraft = data.filters.q;
		categoryDraft = data.filters.category;
		impactDraft = data.filters.impact;
		targetDraft = data.filters.target;
		actorDraft = data.filters.actor;
		roleDraft = data.filters.role;
		rangeDraft = data.filters.range;
		fromDraft = toLocalInputValue(data.filters.from);
		toDraft = toLocalInputValue(data.filters.to);
	});

	$effect(() => {
		if (categoryDraft !== data.filters.category) {
			void applyFilters({ category: categoryDraft });
		}
	});

	$effect(() => {
		if (impactDraft !== data.filters.impact) {
			void applyFilters({ impact: impactDraft });
		}
	});

	$effect(() => {
		if (targetDraft !== data.filters.target) {
			void applyFilters({ target: targetDraft });
		}
	});

	$effect(() => {
		if (actorDraft !== data.filters.actor) {
			void applyFilters({ actor: actorDraft });
		}
	});

	$effect(() => {
		if (roleDraft !== data.filters.role) {
			void applyFilters({ role: roleDraft });
		}
	});

	$effect(() => {
		if (rangeDraft !== data.filters.range && rangeDraft !== 'custom') {
			fromDraft = '';
			toDraft = '';
			void applyFilters({ range: rangeDraft, from: '', to: '' });
		}
	});

	$effect(() => {
		if (!exportOpen) return;
		const onDown = (e: PointerEvent) => {
			if (exportWrapEl && !exportWrapEl.contains(e.target as Node)) {
				exportOpen = false;
			}
		};
		window.addEventListener('pointerdown', onDown);
		return () => window.removeEventListener('pointerdown', onDown);
	});

	const activeFilterCount = $derived(
		(data.filters.category !== 'all' ? 1 : 0) +
			(data.filters.impact !== 'all' ? 1 : 0) +
			(data.filters.target !== 'all' ? 1 : 0) +
			(data.filters.actor !== 'all' ? 1 : 0) +
			(data.filters.role !== 'all' ? 1 : 0) +
			(data.filters.range !== 'all' ? 1 : 0)
	);

	const hasAnyFilter = $derived(activeFilterCount > 0 || data.filters.q.length > 0);
	const showFilters = $derived(filtersOpen);

	const activeChips = $derived.by(() => {
		const chips: { key: string; label: string; clear: () => void }[] = [];
		if (data.filters.category !== 'all') {
			chips.push({
				key: 'category',
				label: `category: ${data.filters.category}`,
				clear: () => void applyFilters({ category: 'all' })
			});
		}
		if (data.filters.impact !== 'all') {
			const lbl = IMPACT_ITEMS.find((i) => i.value === data.filters.impact)?.label ?? data.filters.impact;
			chips.push({
				key: 'impact',
				label: `action: ${lbl}`,
				clear: () => void applyFilters({ impact: 'all' })
			});
		}
		if (data.filters.target !== 'all') {
			const lbl = TARGET_ITEMS.find((i) => i.value === data.filters.target)?.label ?? data.filters.target;
			chips.push({
				key: 'target',
				label: `target: ${lbl}`,
				clear: () => void applyFilters({ target: 'all' })
			});
		}
		if (data.filters.actor !== 'all') {
			const lbl = ACTOR_ITEMS.find((i) => i.value === data.filters.actor)?.label ?? data.filters.actor;
			chips.push({
				key: 'actor',
				label: `actor: ${lbl}`,
				clear: () => void applyFilters({ actor: 'all' })
			});
		}
		if (data.filters.role !== 'all') {
			chips.push({
				key: 'role',
				label: `role: ${data.filters.role}`,
				clear: () => void applyFilters({ role: 'all' })
			});
		}
		if (data.filters.range !== 'all') {
			chips.push({
				key: 'range',
				label:
					data.filters.range === 'custom'
						? `time: ${fromDraft || '…'} → ${toDraft || '…'}`
						: `time: ${data.filters.range}`,
				clear: () => {
					fromDraft = '';
					toDraft = '';
					void applyFilters({ range: 'all', from: '', to: '' });
				}
			});
		}
		return chips;
	});

	function buildQueryParams(
		overrides: Partial<{
			q: string;
			category: string;
			impact: string;
			target: string;
			actor: string;
			role: string;
			range: string;
			from: string;
			to: string;
			page: number | null;
		}> = {}
	): URLSearchParams {
		const params = new URLSearchParams();
		const q = (overrides.q !== undefined ? overrides.q : searchDraft).trim();
		const category = overrides.category ?? data.filters.category;
		const impact = overrides.impact ?? data.filters.impact;
		const target = overrides.target ?? data.filters.target;
		const actor = overrides.actor ?? data.filters.actor;
		const role = overrides.role ?? data.filters.role;
		const from = overrides.from !== undefined ? overrides.from : data.filters.from;
		const to = overrides.to !== undefined ? overrides.to : data.filters.to;
		const range =
			from || to
				? 'custom'
				: (overrides.range ?? (data.filters.range === 'custom' ? 'all' : data.filters.range));
		const page = overrides.page !== undefined ? overrides.page : null;

		if (q) params.set('q', q);
		if (category && category !== 'all') params.set('category', category);
		if (impact && impact !== 'all') params.set('impact', impact);
		if (target && target !== 'all') params.set('target', target);
		if (actor && actor !== 'all') params.set('actor', actor);
		if (role && role !== 'all') params.set('role', role);
		if (from) params.set('from', from);
		if (to) params.set('to', to);
		if (!from && !to && range && range !== 'all') params.set('range', range);
		if (page && page > 1) params.set('page', String(page));
		return params;
	}

	function buildUrl(overrides: Parameters<typeof buildQueryParams>[0] = {}): string {
		const qs = buildQueryParams(overrides).toString();
		return qs ? `/admin/log?${qs}` : '/admin/log';
	}

	function exportHref(format: 'json' | 'csv'): string {
		const params = buildQueryParams({ page: null });
		params.set('format', format);
		return `/api/admin/log/export?${params.toString()}`;
	}

	async function applyFilters(
		overrides: Parameters<typeof buildQueryParams>[0] = {},
		preserveSearchCursor = false
	) {
		const input = searchWrapEl?.querySelector('input');
		const hadFocus = preserveSearchCursor && document.activeElement === input;
		const selStart = input?.selectionStart ?? null;
		const selEnd = input?.selectionEnd ?? null;

		await goto(buildUrl({ ...overrides, page: overrides.page ?? null }));

		if (hadFocus) {
			await tick();
			const nextInput = searchWrapEl?.querySelector('input');
			if (nextInput) {
				nextInput.focus();
				if (selStart !== null && selEnd !== null) {
					try {
						nextInput.setSelectionRange(selStart, selEnd);
					} catch {
						// input type may not support selection range
					}
				}
			}
		}
	}

	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	function onSearchInput() {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => {
			if (searchDraft.trim() !== data.filters.q) {
				void applyFilters({ q: searchDraft }, true);
			}
		}, 240);
	}

	function applyDateInputs() {
		void applyFilters({
			from: toUtcIso(fromDraft),
			to: toUtcIso(toDraft)
		});
	}

	function clearAll() {
		searchDraft = '';
		fromDraft = '';
		toDraft = '';
		filtersOpen = false;
		void goto('/admin/log');
	}

	function metaFor(event: LogEvent): EventMeta | undefined {
		return (data.meta as Record<number, EventMeta> | undefined)?.[event.id];
	}

	function actionVariant(action: string, raw: unknown): 'accent' | 'danger' | 'outline' {
		const obj =
			raw && typeof raw === 'object' && !Array.isArray(raw)
				? (raw as Record<string, unknown>)
				: null;
		if (
			action.includes('remove') ||
			action.includes('delete') ||
			action.includes('reject') ||
			action.includes('lockdown') ||
			action.includes('revoke') ||
			action.includes('freeze') ||
			(action === 'admin.maintenance' && obj?.enabled === false)
		) {
			return 'danger';
		}
		if (action === 'admin.banner') {
			return obj?.text ? 'accent' : 'outline';
		}
		if (
			action.includes('add') ||
			action.includes('create') ||
			action.includes('approve') ||
			action.includes('resolve') ||
			action.includes('register') ||
			action.includes('maintenance')
		) {
			return 'accent';
		}
		return 'outline';
	}

	function roleChanges(event: LogEvent): string[] | null {
		if (!event.action.startsWith('team.') || !event.details) return null;
		const changes = event.details.split(' ');
		return changes.every((change) => /^[+−]\S+$/.test(change)) ? changes : null;
	}

	function cleanTargetLabel(event: LogEvent): string | null {
		if (!event.target) return null;
		return event.target.replace(/^team member /, '');
	}

	interface Segment {
		text: string;
		tone?: 'muted' | 'strong' | 'accent' | 'success' | 'danger' | 'quote';
		href?: string;
	}

	interface SummaryPart {
		segments: Segment[];
		badges?: { label: string; variant: 'accent' | 'outline' | 'danger' }[];
	}

	function joinList(items: string[]): string {
		if (items.length === 0) return '';
		if (items.length === 1) return items[0];
		if (items.length === 2) return `${items[0]} and ${items[1]}`;
		return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
	}

	function summarizeEvent(event: LogEvent, raw: unknown): SummaryPart {
		const target = cleanTargetLabel(event);
		const obj =
			raw && typeof raw === 'object' && !Array.isArray(raw)
				? (raw as Record<string, unknown>)
				: null;

		if (event.action === 'team.add') {
			return {
				segments: target
					? [
							{ text: 'added', tone: 'muted' },
							{ text: target, tone: 'strong' },
							{ text: 'to the team', tone: 'muted' }
						]
					: [{ text: 'added a team member', tone: 'muted' }]
			};
		}
		if (event.action === 'team.remove') {
			return {
				segments: target
					? [
							{ text: 'removed', tone: 'danger' },
							{ text: target, tone: 'strong' },
							{ text: 'from the team', tone: 'muted' }
						]
					: [{ text: 'removed a team member', tone: 'danger' }]
			};
		}
		if (event.action === 'team.roles') {
			const changes = roleChanges(event) ?? [];
			const added = changes.filter((c) => c.startsWith('+')).map((c) => c.slice(1));
			const removed = changes.filter((c) => c.startsWith('−')).map((c) => c.slice(1));
			const whoTarget = target ?? 'a team member';
			if (added.length > 0 && removed.length === 0) {
				const noun = added.length === 1 ? 'role' : 'roles';
				return {
					segments: [
						{ text: 'granted', tone: 'muted' },
						{ text: joinList(added), tone: 'success' },
						{ text: `${noun} to`, tone: 'muted' },
						{ text: whoTarget, tone: 'strong' }
					]
				};
			}
			if (removed.length > 0 && added.length === 0) {
				const noun = removed.length === 1 ? 'role' : 'roles';
				return {
					segments: [
						{ text: 'removed', tone: 'muted' },
						{ text: joinList(removed), tone: 'danger' },
						{ text: `${noun} from`, tone: 'muted' },
						{ text: whoTarget, tone: 'strong' }
					]
				};
			}
			if (added.length > 0 && removed.length > 0) {
				return {
					segments: [
						{ text: 'granted', tone: 'muted' },
						{ text: joinList(added), tone: 'success' },
						{ text: 'and removed', tone: 'muted' },
						{ text: joinList(removed), tone: 'danger' },
						{ text: 'for', tone: 'muted' },
						{ text: whoTarget, tone: 'strong' }
					]
				};
			}
			return {
				segments: [
					{ text: 'updated roles for', tone: 'muted' },
					{ text: whoTarget, tone: 'strong' }
				]
			};
		}
		if (event.action === 'admin.banner') {
			const text = typeof obj?.text === 'string' && obj.text.trim() ? obj.text.trim() : null;
			return text
				? {
						segments: [
							{ text: 'updated', tone: 'accent' },
							{ text: 'site banner', tone: 'strong' },
							{ text: 'to', tone: 'muted' },
							{ text: `"${text}"`, tone: 'quote' }
						]
					}
				: {
						segments: [
							{ text: 'cleared', tone: 'danger' },
							{ text: 'site banner', tone: 'strong' }
						]
					};
		}
		if (event.action === 'admin.maintenance') {
			if (obj?.enabled === false) {
				return {
					segments: [
						{ text: 'disabled', tone: 'danger' },
						{ text: 'maintenance mode', tone: 'strong' }
					]
				};
			}
			const reason = typeof obj?.reason === 'string' && obj.reason ? obj.reason : null;
			const segs: Segment[] = [
				{ text: obj?.scheduledFor ? 'scheduled' : 'enabled', tone: 'success' },
				{ text: 'maintenance mode', tone: 'strong' }
			];
			if (reason) segs.push({ text: `"${reason}"`, tone: 'quote' });
			return { segments: segs };
		}
		if (event.action === 'admin.lockdown') {
			const off = obj?.enabled === false;
			const reason = typeof obj?.reason === 'string' && obj.reason ? obj.reason : null;
			const segs: Segment[] = [
				{ text: off ? 'lifted' : 'enabled', tone: off ? 'success' : 'danger' },
				{ text: 'security lockdown', tone: 'strong' }
			];
			if (reason) segs.push({ text: `"${reason}"`, tone: 'quote' });
			return { segments: segs };
		}
		if (event.action === 'admin.freeze_shop' || event.action === 'admin.freeze-shop') {
			const off = obj?.frozen === false;
			return {
				segments: [
					{ text: off ? 'unfroze' : 'froze', tone: off ? 'success' : 'danger' },
					{ text: 'shop orders', tone: 'strong' }
				]
			};
		}
		if (event.action === 'admin.freeze_ships' || event.action === 'admin.freeze-ships') {
			const off = obj?.frozen === false;
			return {
				segments: [
					{ text: off ? 'unfroze' : 'froze', tone: off ? 'success' : 'danger' },
					{ text: 'project ships', tone: 'strong' }
				]
			};
		}
		if (event.action === 'admin.revoke_sessions' || event.action === 'admin.revoke-sessions') {
			return {
				segments: [
					{ text: 'revoked', tone: 'danger' },
					{ text: 'all active sessions', tone: 'strong' }
				]
			};
		}
		if (event.action === 'admin.release_claims') {
			const count = typeof obj?.count === 'number' ? obj.count : null;
			return {
				segments: [
					{ text: 'released', tone: 'accent' },
					{
						text:
							count !== null
								? `${count} stale review ${count === 1 ? 'claim' : 'claims'}`
								: 'stale review claims',
						tone: 'strong'
					}
				]
			};
		}
		if (event.action === 'admin.sync_emojis') {
			const count = typeof obj?.count === 'number' ? obj.count : null;
			return {
				segments: [
					{ text: 'synced', tone: 'success' },
					{
						text: count !== null ? `${count} Slack emojis` : 'Slack emojis',
						tone: 'strong'
					}
				]
			};
		}
		if (event.action === 'admin.passkey_register') {
			const name = typeof obj?.name === 'string' && obj.name ? obj.name : null;
			const segs: Segment[] = [{ text: 'registered passkey', tone: 'muted' }];
			if (name) segs.push({ text: `"${name}"`, tone: 'strong' });
			return { segments: segs };
		}
		if (event.action === 'admin.passkey_delete' || event.action === 'admin.passkey_remove') {
			const name = typeof obj?.name === 'string' && obj.name ? obj.name : null;
			const segs: Segment[] = [{ text: 'removed passkey', tone: 'danger' }];
			if (name) segs.push({ text: `"${name}"`, tone: 'strong' });
			return { segments: segs };
		}
		if (event.action === 'project.create') {
			const kind = typeof obj?.kind === 'string' ? obj.kind : null;
			return {
				segments: [{ text: 'created', tone: 'success' }],
				badges: kind ? [{ label: kind, variant: 'outline' }] : undefined
			};
		}
		if (event.action === 'project.delete') {
			return {
				segments: [
					{ text: 'deleted', tone: 'danger' },
					...(target ? [{ text: target, tone: 'strong' as const }] : [])
				]
			};
		}
		if (event.action === 'pitch.delete') {
			const name = typeof obj?.projectName === 'string' ? obj.projectName : target;
			return {
				segments: [
					{ text: 'deleted', tone: 'danger' },
					{ text: 'pitch', tone: 'muted' },
					...(name ? [{ text: `"${name}"`, tone: 'strong' as const }] : [])
				]
			};
		}
		if (event.action === 'project.update') {
			const keys = obj ? Object.keys(obj).filter((k) => k !== 'id') : [];
			return {
				segments:
					keys.length > 0
						? [
								{ text: 'updated', tone: 'accent' },
								{ text: joinList(keys.slice(0, 3)), tone: 'strong' },
								{ text: 'on', tone: 'muted' }
							]
						: [{ text: 'updated', tone: 'muted' }]
			};
		}
		if (event.action === 'shop.item_create') {
			const after = (obj?.after as Record<string, unknown> | undefined) ?? null;
			const name = typeof after?.name === 'string' ? after.name : target;
			const kind = typeof after?.kind === 'string' ? after.kind : null;
			const itemId = metaFor(event)?.targetId;
			return {
				segments: [
					{ text: 'created', tone: 'success' },
					{ text: 'shop item', tone: 'muted' },
					...(name ? [{ text: `"${name}"`, tone: 'strong' as const }] : []),
					...(itemId
						? [{ text: `#${itemId}`, tone: 'accent' as const, href: `/fulfillment/items/${itemId}` }]
						: [])
				],
				badges: kind ? [{ label: kind, variant: 'outline' }] : undefined
			};
		}
		if (event.action === 'shop.item_delete') {
			const before = (obj?.before as Record<string, unknown> | undefined) ?? null;
			const name = typeof before?.name === 'string' ? before.name : target;
			const itemId = metaFor(event)?.targetId;
			return {
				segments: [
					{ text: 'deleted', tone: 'danger' },
					{ text: 'shop item', tone: 'muted' },
					...(name ? [{ text: `"${name}"`, tone: 'strong' as const }] : []),
					...(itemId ? [{ text: `#${itemId}`, tone: 'muted' as const }] : [])
				]
			};
		}
		if (event.action === 'shop.item_on' || event.action === 'shop.item_off') {
			const isOn = event.action === 'shop.item_on';
			const itemId = metaFor(event)?.targetId;
			return {
				segments: [
					{ text: isOn ? 'turned on' : 'turned off', tone: isOn ? 'success' : 'danger' },
					...(itemId
						? [
								{ text: 'shop item', tone: 'muted' as const },
								{
									text: `#${itemId}`,
									tone: 'accent' as const,
									href: `/fulfillment/items/${itemId}`
								}
							]
						: target
							? [{ text: target, tone: 'strong' as const }]
							: [])
				]
			};
		}
		if (event.action === 'shop.item_update') {
			const before = (obj?.before as Record<string, unknown> | undefined) ?? {};
			const after = (obj?.after as Record<string, unknown> | undefined) ?? {};
			const itemName =
				typeof after.name === 'string'
					? after.name
					: typeof before.name === 'string'
						? before.name
						: target;
			const itemId = metaFor(event)?.targetId ?? '';
			const itemHref = itemId ? `/fulfillment/items/${itemId}` : undefined;

			const fieldDiffs: { verb?: 'success' | 'danger' | 'accent'; label: string; detail?: string }[] =
				[];

			if (before.isActive !== after.isActive) {
				fieldDiffs.push({
					verb: after.isActive ? 'success' : 'danger',
					label: after.isActive ? 'turned on' : 'turned off'
				});
			}
			if (before.name !== after.name && typeof after.name === 'string') {
				fieldDiffs.push({
					label: 'name',
					detail: `"${String(before.name ?? '')}" → "${after.name}"`
				});
			}
			if (before.kind !== after.kind && typeof after.kind === 'string') {
				fieldDiffs.push({
					label: 'kind',
					detail: `${String(before.kind ?? '')} → ${after.kind}`
				});
			}
			if ((before.minItemQty ?? 1) !== (after.minItemQty ?? 1)) {
				fieldDiffs.push({
					label: 'min per order',
					detail: `${String(before.minItemQty ?? 1)} → ${String(after.minItemQty ?? 1)}`
				});
			}
			if ((before.maxItemQty ?? null) !== (after.maxItemQty ?? null)) {
				fieldDiffs.push({
					label: 'max per order',
					detail: `${String(before.maxItemQty ?? 'unlimited')} → ${String(after.maxItemQty ?? 'unlimited')}`
				});
			}
			const bp = (before.prices as Record<string, unknown> | undefined) ?? {};
			const ap = (after.prices as Record<string, unknown> | undefined) ?? {};
			const priceChanges: string[] = [];
			for (const region of new Set([...Object.keys(bp), ...Object.keys(ap)])) {
				if (bp[region] !== ap[region]) {
					priceChanges.push(`${region}: ${bp[region] ?? 'off'} → ${ap[region] ?? 'off'}`);
				}
			}
			if (priceChanges.length > 0 && priceChanges.length <= 3) {
				for (const pc of priceChanges) fieldDiffs.push({ label: pc });
			} else if (priceChanges.length > 3) {
				fieldDiffs.push({ label: `${priceChanges.length} regional prices` });
			}

			type Opt = { id?: string; kind?: string; name?: string; extraRolls?: string };
			const bOpts = Array.isArray(before.options) ? (before.options as Opt[]) : [];
			const aOpts = Array.isArray(after.options) ? (after.options as Opt[]) : [];
			const bById = new Map(bOpts.map((o, idx) => [o.id || `${o.kind}:${o.name}:${idx}`, o]));
			const aById = new Map(aOpts.map((o, idx) => [o.id || `${o.kind}:${o.name}:${idx}`, o]));
			const optLabel = (o: Opt) => (o.kind === 'addon' ? 'add-on' : 'variant');
			const optExtra = (o: Opt) => {
				const n = Number(o.extraRolls ?? 0);
				return n > 0 ? `+${n} ${n === 1 ? 'roll' : 'rolls'}` : o.kind === 'variant' ? 'base price' : 'free';
			};

			const optChanges: {
				action: 'added' | 'removed' | 'updated';
				kind: string;
				name: string;
				detail?: string;
			}[] = [];
			for (const [key, o] of bById) {
				const next = aById.get(key);
				if (!next) {
					optChanges.push({
						action: 'removed',
						kind: optLabel(o),
						name: o.name ?? 'unnamed'
					});
				} else if (next.name !== o.name || next.extraRolls !== o.extraRolls || next.kind !== o.kind) {
					const parts: string[] = [];
					if (next.name !== o.name) parts.push(`"${o.name ?? ''}" → "${next.name ?? ''}"`);
					if (next.extraRolls !== o.extraRolls) {
						parts.push(`+${o.extraRolls ?? '0'} → +${next.extraRolls ?? '0'} rolls`);
					}
					optChanges.push({
						action: 'updated',
						kind: optLabel(next),
						name: next.name ?? o.name ?? '',
						detail: parts.join(', ')
					});
				}
			}
			for (const [key, o] of aById) {
				if (!bById.has(key)) {
					optChanges.push({
						action: 'added',
						kind: optLabel(o),
						name: o.name ?? 'unnamed',
						detail: optExtra(o)
					});
				}
			}

			if (before.imageUrl !== after.imageUrl) fieldDiffs.push({ label: 'picture' });
			if (before.description !== after.description) fieldDiffs.push({ label: 'description' });

			const itemSegs: Segment[] = [
				...(itemName ? [{ text: `"${itemName}"`, tone: 'strong' as const }] : []),
				...(itemId ? [{ text: `#${itemId}`, tone: 'accent' as const, href: itemHref }] : [])
			];

			if (fieldDiffs.length === 1 && fieldDiffs[0].verb && optChanges.length === 0) {
				const f = fieldDiffs[0];
				return {
					segments: [
						{ text: f.label, tone: f.verb },
						{ text: 'shop item', tone: 'muted' },
						...itemSegs
					]
				};
			}

			if (fieldDiffs.length === 0 && optChanges.length === 1) {
				const s = optChanges[0];
				const verbTone = s.action === 'removed' ? 'danger' : s.action === 'added' ? 'success' : 'accent';
				const prep = s.action === 'removed' ? 'from' : s.action === 'added' ? 'to' : 'on';
				return {
					segments: [
						{ text: s.action, tone: verbTone },
						{ text: s.kind, tone: 'muted' },
						{ text: `"${s.name}"`, tone: 'strong' },
						...(s.detail ? [{ text: s.detail, tone: 'quote' as const }] : []),
						{ text: `${prep} shop item`, tone: 'muted' },
						...itemSegs
					]
				};
			}

			if (fieldDiffs.length === 1 && optChanges.length === 0) {
				const f = fieldDiffs[0];
				return {
					segments: [
						{ text: 'updated', tone: 'accent' },
						{ text: f.label, tone: 'strong' },
						...(f.detail ? [{ text: f.detail, tone: 'quote' as const }] : []),
						{ text: 'on shop item', tone: 'muted' },
						...itemSegs
					]
				};
			}

			const summarySegs: Segment[] = [
				{ text: 'updated', tone: 'accent' },
				{ text: 'shop item', tone: 'muted' },
				...itemSegs
			];
			for (const f of fieldDiffs) {
				summarySegs.push({
					text: f.detail ? `${f.label}: ${f.detail}` : f.label,
					tone: f.verb ?? 'quote'
				});
			}
			for (const oc of optChanges) {
				summarySegs.push({
					text: `${oc.action} ${oc.kind} "${oc.name}"${oc.detail ? ` (${oc.detail})` : ''}`,
					tone: oc.action === 'removed' ? 'danger' : oc.action === 'added' ? 'success' : 'quote'
				});
			}
			return { segments: summarySegs };
		}
		if (event.action === 'ship.create') {
			const shipType = typeof obj?.shipType === 'string' ? obj.shipType : null;
			return {
				segments: [{ text: 'submitted ship on', tone: 'success' }],
				badges: shipType ? [{ label: shipType, variant: 'outline' }] : undefined
			};
		}
		if (event.action === 'quick_check.pass') {
			return {
				segments: [
					{ text: 'passed quick check on', tone: 'success' },
					...(target ? [{ text: target, tone: 'strong' as const }] : [])
				]
			};
		}
		if (event.action === 'quick_check.send_back') {
			const reason = typeof obj?.reason === 'string' ? obj.reason : null;
			return {
				segments: [
					{ text: 'sent back', tone: 'danger' },
					...(target ? [{ text: target, tone: 'strong' as const }] : []),
					...(reason ? [{ text: `"${reason}"`, tone: 'quote' as const }] : [])
				]
			};
		}
		if (event.action === 'shop.order') {
			const item = typeof obj?.item === 'string' ? obj.item : target;
			const qty = typeof obj?.quantity === 'number' && obj.quantity > 1 ? ` ×${obj.quantity}` : '';
			const rolls = typeof obj?.totalRolls === 'number' ? `${obj.totalRolls} rolls` : null;
			const orderId = metaFor(event)?.targetId;
			return {
				segments: [
					{ text: 'ordered', tone: 'accent' },
					...(item ? [{ text: `${item}${qty}`, tone: 'strong' as const }] : []),
					...(orderId
						? [{ text: `#${orderId}`, tone: 'accent' as const, href: `/fulfillment/orders/${orderId}` }]
						: []),
					...(rolls ? [{ text: rolls, tone: 'quote' as const }] : [])
				]
			};
		}
		if (event.action === 'shop.cancel_own') {
			const item = typeof obj?.item === 'string' ? obj.item : target;
			const refund = typeof obj?.refund === 'number' ? `+${obj.refund} rolls refunded` : null;
			const orderId = metaFor(event)?.targetId;
			return {
				segments: [
					{ text: 'cancelled', tone: 'danger' },
					{ text: 'own order', tone: 'muted' },
					...(item ? [{ text: item, tone: 'strong' as const }] : []),
					...(orderId
						? [{ text: `#${orderId}`, tone: 'accent' as const, href: `/fulfillment/orders/${orderId}` }]
						: []),
					...(refund ? [{ text: refund, tone: 'quote' as const }] : [])
				]
			};
		}
		if (event.action === 'shop.fulfill') {
			const item = typeof obj?.item === 'string' ? obj.item : target;
			const orderId = metaFor(event)?.targetId;
			const hasLink = typeof obj?.trackingUrl === 'string' && obj.trackingUrl.length > 0;
			return {
				segments: [
					{ text: 'fulfilled', tone: 'success' },
					...(item ? [{ text: item, tone: 'strong' as const }] : []),
					...(orderId
						? [{ text: `#${orderId}`, tone: 'accent' as const, href: `/fulfillment/orders/${orderId}` }]
						: [])
				],
				badges: hasLink ? [{ label: 'link attached', variant: 'outline' }] : undefined
			};
		}
		if (event.action === 'shop.reject' || event.action === 'shop.cancel') {
			const verb = event.action === 'shop.reject' ? 'rejected' : 'cancelled';
			const item = typeof obj?.item === 'string' ? obj.item : target;
			const orderId = metaFor(event)?.targetId;
			const refund = typeof obj?.refund === 'number' ? `+${obj.refund} rolls refunded` : null;
			const reason = typeof obj?.reason === 'string' ? obj.reason : null;
			return {
				segments: [
					{ text: verb, tone: 'danger' },
					...(item ? [{ text: item, tone: 'strong' as const }] : []),
					...(orderId
						? [{ text: `#${orderId}`, tone: 'accent' as const, href: `/fulfillment/orders/${orderId}` }]
						: []),
					...(refund ? [{ text: refund, tone: 'quote' as const }] : []),
					...(reason ? [{ text: `"${reason}"`, tone: 'quote' as const }] : [])
				]
			};
		}
		if (event.action === 'shop.note') {
			const orderId = metaFor(event)?.targetId;
			return {
				segments: [
					{ text: obj?.cleared ? 'cleared staff note on' : 'updated staff note on', tone: 'muted' },
					...(orderId
						? [
								{
									text: `order #${orderId}`,
									tone: 'strong' as const,
									href: `/fulfillment/orders/${orderId}`
								}
							]
						: target
							? [{ text: target, tone: 'strong' as const }]
							: [])
				]
			};
		}

		// Generic fallback: show target + compact key=val summary without raw JSON braces
		const segs: Segment[] = target ? [{ text: target, tone: 'strong' }] : [];
		if (obj) {
			const pairs = Object.entries(obj)
				.filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0))
				.slice(0, 3)
				.map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
			if (pairs.length > 0) {
				segs.push({ text: pairs.join(' · '), tone: 'quote' });
			}
		}
		return { segments: segs };
	}

	function relativeWhen(iso: string): string {
		const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
		if (diffSec < 60) return 'just now';
		const mins = Math.floor(diffSec / 60);
		if (mins < 60) return `${mins}m ago`;
		const hrs = Math.floor(mins / 60);
		if (hrs < 24) return `${hrs}h ago`;
		const days = Math.floor(hrs / 24);
		if (days < 14) return `${days}d ago`;
		return '';
	}

	function hasBeforeAfter(raw: unknown): raw is { before: unknown; after: unknown } {
		return Boolean(raw && typeof raw === 'object' && 'before' in raw && 'after' in raw);
	}

	function formatJson(raw: unknown): string {
		try {
			return JSON.stringify(raw ?? {}, null, 2);
		} catch {
			return String(raw);
		}
	}

	async function copyJson(id: number, raw: unknown) {
		try {
			await navigator.clipboard.writeText(formatJson(raw));
			copiedId = id;
			setTimeout(() => {
				if (copiedId === id) copiedId = null;
			}, 1600);
		} catch {
			// clipboard unavailable
		}
	}

	const pageButtons = $derived.by(() => {
		const total = data.totalPages;
		const cur = data.page;
		if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
		const pages: (number | '...')[] = [1];
		if (cur > 3) pages.push('...');
		for (let p = Math.max(2, cur - 1); p <= Math.min(total - 1, cur + 1); p++) {
			pages.push(p);
		}
		if (cur < total - 2) pages.push('...');
		pages.push(total);
		return pages;
	});
</script>

<svelte:head>
	<title>log · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<div class="top-nav">
			<Button variant="outline" size="sm" onclick={() => void goto('/admin')}>
				<span class="btn-with-icon">
					<Icon name="arrow-left" size={14} />
					<span>back to admin</span>
				</span>
			</Button>
		</div>

		<div class="title-row">
			<h1>log</h1>
			<Badge>{data.totalCount} {data.totalCount === 1 ? 'entry' : 'entries'}</Badge>
		</div>
		<p class="lede">every change on the site, by staff and makers. newest first, times in utc.</p>

		<div class="toolbar">
			<div class="search-combo">
				<div class="filter-btn-wrap" bind:this={filterBtnWrapEl}>
					<Button
						variant={showFilters || activeFilterCount > 0 ? 'primary' : 'outline'}
						size="md"
						wobble="interact"
						onclick={() => (filtersOpen = !filtersOpen)}
					>
						<span class="btn-with-icon">
							<Icon name="sliders" size={15} />
							<span>filters</span>
							{#if activeFilterCount > 0}
								<span class="filter-count">{activeFilterCount}</span>
							{/if}
						</span>
					</Button>
				</div>

				<form
					class="search-form"
					onsubmit={(e) => {
						e.preventDefault();
						clearTimeout(searchTimer);
						void applyFilters({ q: searchDraft }, true);
					}}
				>
					<div bind:this={searchWrapEl}>
						<Input
							type="search"
							placeholder="search audit logs..."
							bind:value={searchDraft}
							oninput={onSearchInput}
							aria-label="search audit log"
						/>
					</div>
				</form>
			</div>

			{#if data.totalCount > 0}
				<div class="export-wrap" bind:this={exportWrapEl}>
					<Button
						variant="outline"
						size="md"
						wobble="interact"
						onclick={() => (exportOpen = !exportOpen)}
					>
						<span class="btn-with-icon">
							<Icon name="download" size={15} />
							<span>export</span>
							<Icon name="chevron-down" size={14} />
						</span>
					</Button>

					{#if exportOpen}
						<div class="export-menu" transition:slide={{ duration: 120, easing: cubicOut }}>
							<a
								class="export-item"
								href={exportHref('json')}
								download
								onclick={() => (exportOpen = false)}
							>
								<span class="btn-with-icon">
									<Icon name="file" size={14} />
									<span>export {hasAnyFilter ? 'filtered ' : ''}as JSON</span>
								</span>
								<span class="export-ext">.json</span>
							</a>
							<a
								class="export-item"
								href={exportHref('csv')}
								download
								onclick={() => (exportOpen = false)}
							>
								<span class="btn-with-icon">
									<Icon name="file" size={14} />
									<span>export {hasAnyFilter ? 'filtered ' : ''}as CSV</span>
								</span>
								<span class="export-ext">.csv</span>
							</a>
						</div>
					{/if}
				</div>
			{/if}
		</div>

		{#if activeChips.length > 0}
			<div class="active-strip">
				{#each activeChips as chip (chip.key)}
					<button type="button" class="active-chip" onclick={chip.clear}>
						<span>{chip.label}</span>
						<span aria-hidden="true">×</span>
					</button>
				{/each}
				<button type="button" class="clear-link" onclick={clearAll}>reset all</button>
			</div>
		{/if}

		{#if showFilters && filterRect}
			<div
				{@attach portalToBody}
				class="filters-flyout ui-theme"
				style="top: {filterRect.top}px; left: {filterRect.left}px; width: {filterRect.width}px; max-height: calc(100vh - {filterRect.top + 16}px);"
				transition:fly={{ y: -6, duration: 150, easing: cubicOut }}
				role="dialog"
				aria-label="filter audit logs"
			>
				<div class="flyout-head">
					<span class="filter-title">filter events</span>
					<div class="flyout-head-actions">
						{#if hasAnyFilter}
							<button type="button" class="clear-link" onclick={clearAll}>
								reset all
							</button>
						{/if}
						<button
							type="button"
							class="flyout-close"
							onclick={() => (filtersOpen = false)}
							aria-label="close filters"
						>
							×
						</button>
					</div>
				</div>

				<div class="flyout-body">
					<div class="filter-block">
						<span class="filter-label">category</span>
						<div class="chip-grid">
							{#each CATEGORY_ITEMS as opt (opt.value)}
								<button
									type="button"
									class="facet-pill"
									class:active={categoryDraft === opt.value}
									onclick={() => (categoryDraft = opt.value)}
								>
									{#if opt.icon}
										<Icon name={opt.icon} size={13} />
									{/if}
									<span>{opt.label}</span>
								</button>
							{/each}
						</div>
					</div>

					<div class="filter-block">
						<span class="filter-label">action type</span>
						<Tabs
							bind:value={impactDraft}
							items={IMPACT_ITEMS}
							size="sm"
							fullWidth
							label="filter by action type"
						/>
					</div>

					<div class="filter-block">
						<span class="filter-label">actor</span>
						<Tabs
							bind:value={actorDraft}
							items={ACTOR_ITEMS}
							size="sm"
							fullWidth
							label="filter by actor"
						/>
					</div>

					<div class="filter-block">
						<span class="filter-label">staff role</span>
						<div class="chip-grid">
							{#each ROLE_ITEMS as opt (opt.value)}
								<button
									type="button"
									class="facet-pill"
									class:active={roleDraft === opt.value}
									onclick={() => (roleDraft = opt.value)}
								>
									{opt.label}
								</button>
							{/each}
						</div>
					</div>

					<div class="filter-block">
						<span class="filter-label">target</span>
						<Tabs
							bind:value={targetDraft}
							items={TARGET_ITEMS}
							size="sm"
							fullWidth
							label="filter by target"
						/>
					</div>

					<div class="filter-block">
						<span class="filter-label">date &amp; time</span>
						<Tabs
							bind:value={rangeDraft}
							items={RANGE_ITEMS}
							size="sm"
							fullWidth
							label="filter by time range"
						/>
						{#if rangeDraft === 'custom'}
							<div class="custom-range" transition:slide={{ duration: 140, easing: cubicOut }}>
								<label class="date-field">
									<span>from</span>
									<input
										type="datetime-local"
										bind:value={fromDraft}
										onchange={applyDateInputs}
									/>
								</label>
								<label class="date-field">
									<span>to</span>
									<input
										type="datetime-local"
										bind:value={toDraft}
										onchange={applyDateInputs}
									/>
								</label>
							</div>
						{/if}
					</div>
				</div>
			</div>
		{/if}
	</div>

	<hr class="perf" />

	<section class="part">
		{#if data.events.length === 0}
			<EmptyState
				icon="clock"
				title={hasAnyFilter
					? 'no matching events.'
					: data.paged
						? 'nothing on this page.'
						: 'nothing yet.'}
				description={hasAnyFilter ? 'try clearing or widening your filters.' : ''}
			/>
			{#if hasAnyFilter}
				<div class="empty-actions">
					<Button variant="outline" size="sm" onclick={clearAll}>clear filters</Button>
				</div>
			{/if}
		{:else}
			<div class="log-card">
				<div class="log-card-head">
					<span class="log-card-title btn-with-icon">
						<Icon name="clock" size={14} />
						<span>recent events</span>
					</span>
					<span class="results-count">
						page {data.page} of {data.totalPages} · {data.totalCount} total
					</span>
				</div>

				<ol class="events">
					{#each data.events as event (event.id)}
						{@const meta = metaFor(event)}
						{@const summary = summarizeEvent(event, meta?.rawDetails)}
						{@const rel = relativeWhen(event.at)}
						{@const isOpen = expandedId === event.id}
						{@const severity = actionVariant(event.action, meta?.rawDetails)}
						<li class="event-row" class:expanded={isOpen}>
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<div
								class="row-trigger"
								onclick={() => (expandedId = isOpen ? null : event.id)}
							>
								<div class="avatar-col">
									{#if meta?.avatar}
										<img class="actor-av" src={meta.avatar} alt="" />
									{:else}
										<span class="actor-dot" class:is-bot={meta?.actorType === 'bot'}>
											{#if meta?.actorType === 'bot'}
												<Icon name="terminal" size={16} />
											{:else}
												{event.who.slice(0, 1).toUpperCase()}
											{/if}
										</span>
									{/if}
								</div>

								<div class="main-col">
									<div class="line-top">
										<button
											type="button"
											class="actor-link"
											title="filter by {event.who}"
											onclick={(e) => {
												e.stopPropagation();
												searchDraft = meta?.actorId ?? event.who;
												void applyFilters({ q: searchDraft });
											}}
										>
											<EmojiText text={event.who} />
										</button>
										<span class="sep">–</span>
										<button
											type="button"
											class="action-link is-{severity}"
											title="filter by {event.action}"
											onclick={(e) => {
												e.stopPropagation();
												searchDraft = event.action;
												void applyFilters({ q: event.action });
											}}
										>
											<Icon name={actionIcon(event.action)} size={13} />
											<span>{event.action}</span>
										</button>
									</div>

									<p class="line-desc">
										{#each summary.segments as seg, i (i)}
											{#if seg.href}
												<a
													class="proj-link seg-{seg.tone ?? 'muted'}"
													href={seg.href}
													onclick={(e) => e.stopPropagation()}
												>
													{seg.text}
												</a>
											{:else}
												<span class="seg seg-{seg.tone ?? 'muted'}">
													{#if seg.tone === 'strong' || seg.tone === 'quote'}
														<EmojiText text={seg.text} />
													{:else}
														{seg.text}
													{/if}
												</span>
											{/if}
										{/each}
										{#if event.project}
											<a
												class="proj-link"
												href="/admin/projects/{event.project.id}"
												onclick={(e) => e.stopPropagation()}
											>
												<EmojiText text={event.project.text} />
											</a>
										{/if}
										{#if summary.badges}
											<span class="inline-badges">
												{#each summary.badges as b, i (i)}
													<Badge size="sm" variant={b.variant}>{b.label}</Badge>
												{/each}
											</span>
										{/if}
									</p>

									<p class="line-meta" title={event.at}>
										<span class="role-tag">
											{meta?.actorType === 'user'
												? 'maker'
												: meta?.actorType === 'bot'
													? 'system'
													: (meta?.actorRole ?? 'staff')}
										</span>
										<span class="meta-bar">|</span>
										<span>{rel ? `${rel} · ${event.when} utc` : `${event.when} utc`}</span>
									</p>
								</div>

								<div class="chev-col" aria-hidden="true">
									<Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={16} />
								</div>
							</div>

							{#if isOpen}
								<div class="inspector" transition:slide={{ duration: 150, easing: cubicOut }}>
									<div class="inspector-meta">
										<span><strong>id</strong> <code>#{event.id}</code></span>
										<span><strong>utc</strong> <code>{event.at}</code></span>
										{#if meta}
											<span>
												<strong>actor</strong>
												<code>{meta.actorType}:{meta.actorId}</code>
											</span>
											<span>
												<strong>target</strong>
												<code>{meta.targetType}:{meta.targetId}</code>
											</span>
										{/if}
									</div>

									{#if meta && hasBeforeAfter(meta.rawDetails)}
										<div class="diff-grid">
											<div class="diff-box">
												<span class="diff-label">before</span>
												<pre>{formatJson(meta.rawDetails.before)}</pre>
											</div>
											<div class="diff-box">
												<span class="diff-label">after</span>
												<pre>{formatJson(meta.rawDetails.after)}</pre>
											</div>
										</div>
									{:else if meta && meta.rawDetails !== null && meta.rawDetails !== undefined && JSON.stringify(meta.rawDetails) !== '{}'}
										<div class="json-block">
											<pre>{formatJson(meta.rawDetails)}</pre>
										</div>
									{:else if event.details}
										<div class="json-block">
											<pre>{event.details}</pre>
										</div>
									{/if}

									<div class="inspector-actions">
										<Button
											variant="outline"
											size="sm"
											onclick={() => void copyJson(event.id, meta?.rawDetails ?? event.details)}
										>
											<span class="btn-with-icon">
												<Icon name={copiedId === event.id ? 'check' : 'copy'} size={13} />
												<span>{copiedId === event.id ? 'copied!' : 'copy json'}</span>
											</span>
										</Button>
									</div>
								</div>
							{/if}
						</li>
					{/each}
				</ol>
			</div>
		{/if}

		{#if data.totalPages > 1}
			<nav class="pagination" aria-label="audit log pages">
				<Button
					variant="outline"
					size="sm"
					disabled={data.page <= 1}
					onclick={() => void goto(buildUrl({ page: data.page - 1 }))}
				>
					← prev
				</Button>

				<div class="page-nums">
					{#each pageButtons as p, i (i)}
						{#if p === '...'}
							<span class="page-dots">…</span>
						{:else}
							<button
								type="button"
								class="page-num"
								class:active={p === data.page}
								onclick={() => void goto(buildUrl({ page: p }))}
							>
								{p}
							</button>
						{/if}
					{/each}
				</div>

				<Button
					variant="outline"
					size="sm"
					disabled={data.page >= data.totalPages}
					onclick={() => void goto(buildUrl({ page: data.page + 1 }))}
				>
					next →
				</Button>
			</nav>
		{/if}
	</section>
</div>

<style>
	.top-nav {
		margin-bottom: 12px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.lede {
		color: var(--ui-muted);
	}

	.toolbar {
		margin-top: 18px;
		display: flex;
		flex-wrap: wrap;
		align-items: stretch;
		justify-content: space-between;
		gap: 10px;
	}

	.search-combo {
		flex: 1 1 340px;
		display: flex;
		align-items: stretch;
		gap: 8px;
		min-width: 0;
	}

	.search-combo :global(button) {
		min-height: 44px;
	}

	.search-form {
		flex: 1;
		min-width: 0;
	}

	.export-wrap {
		position: relative;
		display: flex;
	}

	.export-wrap :global(button) {
		min-height: 44px;
	}

	.export-menu {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		z-index: 40;
		min-width: 230px;
		padding: 6px;
		background: var(--ui-surface);
		border: 2px solid var(--ui-border);
		border-radius: var(--ui-radius, 10px);
		box-shadow: 0 8px 20px rgba(43, 15, 84, 0.14);
		display: grid;
		gap: 2px;
	}

	.export-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 8px 10px;
		border-radius: 7px;
		color: var(--ui-ink);
		text-decoration: none;
		font-size: 0.86rem;
		font-weight: 600;
	}

	.export-item:hover {
		background: var(--ui-surface-hover);
	}

	.export-ext {
		font-size: 0.76rem;
		color: var(--ui-muted);
		font-family: monospace;
	}

	.filter-count {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: 999px;
		background: var(--ui-ink);
		color: var(--ui-surface);
		font-size: 0.72rem;
		font-weight: 700;
	}

	.active-strip {
		margin-top: 10px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.active-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 10px;
		border: 1.5px solid var(--ui-border);
		border-radius: 999px;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font: inherit;
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
	}

	.filter-btn-wrap {
		display: flex;
	}

	.filters-flyout {
		position: fixed;
		z-index: 9999;
		overflow-y: auto;
		padding: 14px 16px;
		font-family: var(--ui-font, 'Pixellari', ui-sans-serif, system-ui, sans-serif);
		background: var(--ui-surface);
		color: var(--ui-ink);
		border: 2px solid var(--ui-border);
		border-radius: var(--ui-radius, 12px);
		box-shadow: 0 12px 28px rgba(43, 15, 84, 0.18);
	}

	.flyout-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding-bottom: 10px;
		margin-bottom: 10px;
		border-bottom: 1.5px solid var(--ui-border-soft);
	}

	.flyout-head-actions {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.flyout-close {
		border: 0;
		background: transparent;
		color: var(--ui-muted);
		font-size: 1.2rem;
		line-height: 1;
		padding: 2px 4px;
		cursor: pointer;
	}

	.flyout-close:hover {
		color: var(--ui-ink);
	}

	.filter-title {
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		color: var(--ui-ink);
	}

	.flyout-body {
		display: grid;
		gap: 12px;
	}

	.filter-block {
		display: grid;
		gap: 5px;
		min-width: 0;
	}

	.filter-label {
		font-size: 0.76rem;
		font-weight: 700;
		color: var(--ui-muted);
	}

	.chip-grid {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
	}

	.facet-pill {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		border: 1.5px solid var(--ui-border-soft);
		background: var(--ui-surface-muted);
		color: var(--ui-ink);
		border-radius: 8px;
		padding: 4px 10px;
		font: inherit;
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
		transition: background 100ms ease, border-color 100ms ease;
	}

	.facet-pill:hover {
		border-color: var(--ui-border);
		background: var(--ui-surface-hover);
	}

	.facet-pill.active {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		border-color: var(--ui-border);
	}

	.custom-range {
		margin-top: 6px;
		display: grid;
		gap: 6px;
	}

	.date-field {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 10px;
		border: 1.5px solid var(--ui-border);
		border-radius: 10px;
		background: var(--ui-surface);
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.date-field input {
		border: 0;
		outline: none;
		background: transparent;
		color: var(--ui-ink);
		font: inherit;
		font-size: 0.84rem;
	}

	.clear-link {
		border: 0;
		background: transparent;
		padding: 0;
		color: var(--ui-muted);
		font: inherit;
		font-size: 0.82rem;
		text-decoration: underline;
		cursor: pointer;
	}

	.log-card {
		border: 2px solid var(--ui-border);
		border-radius: var(--ui-radius, 12px);
		background: var(--ui-surface);
		overflow: hidden;
	}

	.log-card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 11px 16px;
		background: var(--ui-surface-muted);
		border-bottom: 1.5px solid var(--ui-border);
	}

	.log-card-title {
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
		color: var(--ui-ink);
	}

	.results-count {
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.empty-actions {
		margin-top: 12px;
		display: flex;
		justify-content: center;
	}

	.events {
		display: grid;
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.event-row + .event-row {
		border-top: 1.5px solid var(--ui-border-soft);
	}

	.event-row.expanded {
		background: color-mix(in srgb, var(--ui-surface-muted) 45%, var(--ui-surface));
	}

	.row-trigger {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: start;
		gap: 14px;
		padding: 14px 16px;
		cursor: pointer;
		transition: background 120ms ease;
	}

	.row-trigger:hover {
		background: var(--ui-surface-hover);
	}

	.avatar-col {
		padding-top: 2px;
	}

	.actor-av {
		width: 34px;
		height: 34px;
		border-radius: 999px;
		object-fit: cover;
		border: 1.5px solid var(--ui-border);
		display: block;
	}

	.actor-dot {
		width: 34px;
		height: 34px;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1.5px solid var(--ui-border);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
	}

	.actor-dot.is-bot {
		background: var(--ui-ink);
		color: var(--ui-surface);
	}

	.main-col {
		min-width: 0;
		display: grid;
		gap: 3px;
	}

	.line-top {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 6px;
		font-size: 0.92rem;
	}

	.actor-link,
	.action-link {
		border: 0;
		padding: 0;
		background: transparent;
		font: inherit;
		font-family: var(--ui-font-heading);
		cursor: pointer;
		text-align: left;
	}

	.actor-link {
		color: var(--ui-ink);
	}

	.actor-link:hover,
	.action-link:hover {
		text-decoration: underline;
	}

	.sep {
		color: var(--ui-muted);
	}

	.action-link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--ui-muted);
	}

	.action-link.is-accent {
		color: var(--ui-success);
	}

	.action-link.is-danger {
		color: var(--ui-danger);
	}

	.line-desc {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 5px;
		font-size: 0.94rem;
		overflow-wrap: anywhere;
	}

	.seg-muted {
		color: var(--ui-muted);
	}

	.seg-strong {
		color: var(--ui-ink);
		font-weight: 700;
	}

	.seg-accent {
		color: var(--ui-accent, #7c5cff);
		font-weight: 700;
	}

	.seg-success {
		color: var(--ui-success);
		font-weight: 700;
	}

	.seg-danger {
		color: var(--ui-danger);
		font-weight: 700;
	}

	.seg-quote {
		color: var(--ui-ink);
		background: var(--ui-surface-muted);
		padding: 0 6px;
		border-radius: 5px;
		font-size: 0.86rem;
	}

	.proj-link {
		color: var(--ui-ink);
		font-weight: 700;
		text-decoration: underline;
	}

	.proj-link.seg-accent {
		color: var(--ui-accent, #7c5cff);
	}

	.inline-badges {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
	}

	.line-meta {
		margin: 2px 0 0;
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.role-tag {
		font-weight: 700;
		color: var(--ui-ink);
		opacity: 0.75;
	}

	.meta-bar {
		opacity: 0.45;
	}

	.chev-col {
		color: var(--ui-muted);
		display: flex;
		align-items: center;
		padding-top: 6px;
	}

	.inspector {
		padding: 0 14px 14px;
		display: grid;
		gap: 10px;
	}

	.inspector-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 18px;
		padding: 8px 10px;
		border-radius: 8px;
		background: var(--ui-surface-muted);
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.inspector-meta strong {
		color: var(--ui-ink);
		margin-right: 4px;
	}

	.diff-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 10px;
	}

	.diff-box,
	.json-block {
		border: 1.5px solid var(--ui-border-soft);
		border-radius: 8px;
		background: var(--ui-surface);
		padding: 8px 10px;
		overflow-x: auto;
	}

	.diff-label {
		display: block;
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--ui-muted);
		margin-bottom: 4px;
		text-transform: uppercase;
	}

	pre {
		margin: 0;
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--ui-ink);
		white-space: pre-wrap;
		word-break: break-word;
	}

	.inspector-actions {
		display: flex;
		justify-content: flex-end;
	}

	.pagination {
		margin-top: 22px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.page-nums {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
	}

	.page-num {
		min-width: 32px;
		height: 32px;
		padding: 0 8px;
		border: 1.5px solid var(--ui-border-soft);
		border-radius: 8px;
		background: var(--ui-surface);
		color: var(--ui-ink);
		font: inherit;
		font-size: 0.84rem;
		font-weight: 600;
		cursor: pointer;
	}

	.page-num:hover {
		border-color: var(--ui-border);
		background: var(--ui-surface-hover);
	}

	.page-num.active {
		background: var(--ui-accent, #ffbfea);
		border-color: var(--ui-border);
		font-weight: 700;
	}

	.page-dots {
		padding: 0 4px;
		color: var(--ui-muted);
	}
</style>
