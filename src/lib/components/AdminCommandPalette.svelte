<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { loadA11yPrefs, saveA11yPrefs } from '#lib/accessibility.ts';
	import { adminSearchModal } from '#lib/adminSearchModal.svelte.ts';
	import type {
		IdKindFilter,
		IdSearchResult,
		ProjectSearchResult,
		SearchScope,
		UserSearchResult
	} from '#lib/server/adminSearch.ts';
	import type { BigAdminAction, SiteControlState } from '#lib/server/siteControls.ts';
	import { authenticateAdminPasskey } from '#lib/webauthn.ts';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import CommandPalette, { type CommandItem } from '#ui/CommandPalette.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import Input from '#ui/Input.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';

	let query = $state('');
	let projects = $state<ProjectSearchResult[]>([]);
	let users = $state<UserSearchResult[]>([]);
	let idResults = $state<IdSearchResult[]>([]);
	let searchSeq = 0;

	let controls = $state<SiteControlState & { viewAsMaker: boolean }>({
		maintenance: false,
		maintenanceStartAt: null,
		maintenanceUntil: null,
		maintenanceReason: null,
		lockdown: false,
		freezeShop: false,
		freezeShips: false,
		banner: null,
		viewAsMaker: false
	});

	// Big Action confirmation modal state
	let pendingAction = $state<BigAdminAction | null>(null);
	let actionDialogOpen = $state(false);
	let actionBusy = $state(false);
	let actionError = $state('');
	let needsPasskeySetup = $state(false);

	// /maintenance options
	let maintTiming = $state('now'); // 'now' | 'schedule'
	let maintStartLocal = $state('');
	let maintDuration = $state('0'); // '0' = indefinite, else minutes
	let maintReason = $state('');

	// /banner options
	let bannerText = $state('');

	const timingTabs: TabItem[] = [
		{ value: 'now', label: 'start now' },
		{ value: 'schedule', label: 'schedule' }
	];

	const durationTabs: TabItem[] = [
		{ value: '0', label: 'indefinite' },
		{ value: '15', label: '15m' },
		{ value: '30', label: '30m' },
		{ value: '60', label: '1h' },
		{ value: '120', label: '2h' },
		{ value: '360', label: '6h' },
		{ value: '1440', label: '24h' }
	];

	async function refreshControlState() {
		try {
			const res = await fetch('/api/admin/command');
			if (res.ok) {
				controls = (await res.json()) as SiteControlState & { viewAsMaker: boolean };
			}
		} catch {
			// ignore
		}
	}

	$effect(() => {
		if (adminSearchModal.open) {
			void refreshControlState();
		}
	});

	const parsedQuery = $derived.by<{
		mode: SearchScope | 'pages' | 'commands';
		idKind: IdKindFilter;
		term: string;
	}>(() => {
		const trimmed = query.trim();
		if (trimmed.startsWith('@#')) {
			return { mode: 'ids', idKind: 'user', term: trimmed.slice(2).trim() };
		}
		if (trimmed.startsWith('-#')) {
			return { mode: 'ids', idKind: 'project', term: trimmed.slice(2).trim() };
		}
		if (trimmed.startsWith('@')) {
			return { mode: 'users', idKind: 'all', term: trimmed.slice(1).trim() };
		}
		if (trimmed.startsWith('-')) {
			return { mode: 'projects', idKind: 'all', term: trimmed.slice(1).trim() };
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
			return { mode: 'ids', idKind: 'all', term: rest };
		}
		if (trimmed.startsWith('\\')) {
			return { mode: 'pages', idKind: 'all', term: trimmed.slice(1).trim() };
		}
		if (trimmed.startsWith('/')) {
			return { mode: 'commands', idKind: 'all', term: trimmed.slice(1).trim() };
		}
		return { mode: 'all', idKind: 'all', term: trimmed };
	});

	$effect(() => {
		if (!adminSearchModal.open) return;
		const { mode, idKind, term } = parsedQuery;
		if (mode === 'pages' || mode === 'commands' || !term) {
			projects = [];
			users = [];
			idResults = [];
			return;
		}

		const seq = ++searchSeq;
		const controller = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const params = new URLSearchParams({ q: term });
				if (mode !== 'all') params.set('type', mode);
				if (mode === 'ids' && idKind !== 'all') params.set('kind', idKind);
				const res = await fetch(`/api/admin/search?${params.toString()}`, {
					signal: controller.signal
				});
				if (!res.ok || seq !== searchSeq) return;
				const body = (await res.json()) as {
					projects?: ProjectSearchResult[];
					users?: UserSearchResult[];
					ids?: IdSearchResult[];
				};
				if (seq !== searchSeq) return;
				projects = body.projects ?? [];
				users = body.users ?? [];
				idResults = body.ids ?? [];
			} catch {
				// aborted or network error
			}
		}, 140);

		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	const pageItems: CommandItem[] = [
		{
			id: 'page:/admin',
			label: 'admin overview',
			group: 'pages',
			icon: 'shield-sharp',
			keywords: '\\ \\admin dashboard stats overview admin'
		},
		{
			id: 'page:/review',
			label: 'review queue',
			group: 'pages',
			icon: 'check-double',
			keywords: '\\ \\review ships quick check pending review'
		},
		{
			id: 'page:/fulfillment',
			label: 'shop orders',
			group: 'pages',
			icon: 'shopping-cart',
			keywords: '\\ \\fulfillment orders grants payout'
		},
		{
			id: 'page:/fulfillment/items',
			label: 'shop items',
			group: 'pages',
			icon: 'sliders-horizontal',
			keywords: '\\ \\fulfillment/items catalog inventory shop'
		},
		{
			id: 'page:/admin/team',
			label: 'team & roles',
			group: 'pages',
			icon: 'users-sharp',
			keywords: '\\ \\admin/team permissions staff members team'
		},
		{
			id: 'page:/admin/log',
			label: 'audit log',
			group: 'pages',
			icon: 'list-box',
			keywords: '\\ \\admin/log history events log'
		},
		{
			id: 'page:/admin/search',
			label: 'full search page',
			group: 'pages',
			icon: 'search',
			keywords: '\\ \\admin/search search projects users makers'
		}
	];

	const commandItems = $derived<CommandItem[]>([
		// Big Actions (Passkey 2FA)
		{
			id: 'big:maintenance',
			label: '/maintenance',
			group: 'big actions (passkey)',
			icon: 'warning-diamond',
			shortcut: controls.maintenance ? 'on' : 'off',
			keywords: '/ /maintenance downtime offline 503'
		},
		{
			id: 'big:lockdown',
			label: '/lockdown',
			group: 'big actions (passkey)',
			icon: 'lock',
			shortcut: controls.lockdown ? 'on' : 'off',
			keywords: '/ /lockdown security emergency freeze'
		},
		{
			id: 'big:freeze_shop',
			label: '/freeze-shop',
			group: 'big actions (passkey)',
			icon: 'shopping-cart',
			shortcut: controls.freezeShop ? 'frozen' : 'open',
			keywords: '/ /freeze-shop pause orders'
		},
		{
			id: 'big:freeze_ships',
			label: '/freeze-ships',
			group: 'big actions (passkey)',
			icon: 'ship',
			shortcut: controls.freezeShips ? 'frozen' : 'open',
			keywords: '/ /freeze-ships pause submissions'
		},
		{
			id: 'big:revoke_sessions',
			label: '/revoke-sessions',
			group: 'big actions (passkey)',
			icon: 'logout',
			shortcut: 'all others',
			keywords: '/ /revoke-sessions logout sessions'
		},
		{
			id: 'big:banner',
			label: '/banner',
			group: 'big actions (passkey)',
			icon: 'message',
			shortcut: controls.banner ? 'active' : 'none',
			keywords: '/ /banner announcement notice'
		},
		// Quick Admin Ops
		{
			id: 'op:view_as_maker',
			label: '/view-as-maker',
			group: 'admin ops',
			icon: 'eye',
			shortcut: controls.viewAsMaker ? 'on' : 'off',
			keywords: '/ /view-as-maker preview maker'
		},
		{
			id: 'op:release_claims',
			label: '/release-claims',
			group: 'admin ops',
			icon: 'check-double',
			shortcut: 'review locks',
			keywords: '/ /release-claims unlock review'
		},
		{
			id: 'op:sync_emojis',
			label: '/sync-emojis',
			group: 'admin ops',
			icon: 'sparkles',
			shortcut: 'cachet',
			keywords: '/ /sync-emojis slack cache'
		},
		// Utility
		{
			id: 'cmd:theme-dark',
			label: '/theme dark',
			group: 'utility',
			icon: 'moon',
			keywords: '/ /theme dark mode'
		},
		{
			id: 'cmd:theme-light',
			label: '/theme light',
			group: 'utility',
			icon: 'sun',
			keywords: '/ /theme light mode'
		},
		{
			id: 'cmd:theme-system',
			label: '/theme system',
			group: 'utility',
			icon: 'laptop',
			keywords: '/ /theme system auto'
		},
		{
			id: 'cmd:sidebar-compact',
			label: '/sidebar compact',
			group: 'utility',
			icon: 'layout-glyph',
			keywords: '/ /sidebar compact shrink'
		},
		{
			id: 'cmd:sidebar-full',
			label: '/sidebar full',
			group: 'utility',
			icon: 'layout-glyph',
			keywords: '/ /sidebar full normal'
		},
		{
			id: 'cmd:refresh',
			label: '/refresh',
			group: 'utility',
			icon: 'reload',
			keywords: '/ /refresh reload data'
		}
	]);

	function iconForIdKind(kind: IdSearchResult['kind']) {
		if (kind === 'project') return 'folder-sharp' as const;
		if (kind === 'order') return 'shopping-cart' as const;
		if (kind === 'ship') return 'check-double' as const;
		if (kind === 'user') return 'user-sharp' as const;
		return 'coins' as const;
	}

	const items = $derived.by<CommandItem[]>(() => {
		const raw = query.trim();
		const { mode, term } = parsedQuery;

		const idItems: CommandItem[] =
			mode === 'ids'
				? idResults.map((r) => ({
						id: `href:${r.href}`,
						label: r.title,
						group: 'id matches',
						icon: iconForIdKind(r.kind),
						shortcut: r.subtitle,
						keywords: `${raw} ${r.subtitle}`
					}))
				: [];

		const projectItems: CommandItem[] =
			mode === 'all' || mode === 'projects'
				? projects.map((p) => ({
						id: `project:${p.id}`,
						label: p.name,
						group: 'projects',
						icon: p.deleted ? 'trash' : 'folder-sharp',
						shortcut: `by ${p.makerName} · #${p.id}`,
						keywords: `${raw} ${p.makerName} ${p.kind}`
					}))
				: [];

		const userItems: CommandItem[] =
			mode === 'all' || mode === 'users'
				? users.map((u) => ({
						id: `user:${u.slackId || u.name}`,
						label: u.name,
						group: 'users',
						icon: 'user-sharp',
						shortcut: u.slackUsername ? `@${u.slackUsername}` : `#${u.id}`,
						keywords: `${raw} ${u.slackId ?? ''} ${u.githubUsername ?? ''}`
					}))
				: [];

		const visiblePages: CommandItem[] =
			mode === 'all' || mode === 'pages'
				? pageItems.map((p) =>
						mode === 'pages'
							? {
									...p,
									keywords:
										!term ||
										p.label.toLowerCase().includes(term.toLowerCase()) ||
										(p.keywords ?? '').toLowerCase().includes(term.toLowerCase())
											? `${raw} ${p.keywords ?? ''}`
											: p.keywords
								}
							: p
					)
				: [];

		const visibleCommands: CommandItem[] =
			mode === 'commands'
				? commandItems.map((c) => ({
						...c,
						keywords:
							!term ||
							c.label.toLowerCase().includes(term.toLowerCase()) ||
							(c.keywords ?? '').toLowerCase().includes(term.toLowerCase())
								? `${raw} ${c.keywords ?? ''}`
								: c.keywords
					}))
				: [];

		return [...idItems, ...projectItems, ...userItems, ...visiblePages, ...visibleCommands];
	});

	async function runQuickOp(op: string) {
		try {
			await fetch('/api/admin/command', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: op })
			});
			await invalidateAll();
		} catch {
			// ignore
		}
	}

	function openBigActionDialog(action: BigAdminAction) {
		pendingAction = action;
		actionError = '';
		needsPasskeySetup = false;
		if (action === 'maintenance') {
			maintTiming = 'now';
			const d = new Date(Date.now() + 15 * 60_000);
			const pad = (n: number) => String(n).padStart(2, '0');
			maintStartLocal = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
			maintDuration = '0';
			maintReason = controls.maintenanceReason ?? '';
		}
		if (action === 'banner') {
			bannerText = controls.banner ?? '';
		}
		actionDialogOpen = true;
	}

	async function confirmBigAction(e: SubmitEvent) {
		e.preventDefault();
		if (!pendingAction) return;
		actionBusy = true;
		actionError = '';
		needsPasskeySetup = false;

		const auth = await authenticateAdminPasskey();
		if (!auth.ok) {
			actionBusy = false;
			actionError = auth.error;
			needsPasskeySetup = Boolean(auth.noPasskeys);
			return;
		}

		const payload =
			pendingAction === 'maintenance'
				? {
						enabled: !controls.maintenance,
						startAt:
							!controls.maintenance && maintTiming === 'schedule' && maintStartLocal
								? new Date(maintStartLocal).toISOString()
								: null,
						durationMinutes: maintDuration === '0' ? null : Number(maintDuration),
						reason: maintReason.trim() || null
					}
				: pendingAction === 'banner'
					? { text: bannerText.trim() || null }
					: undefined;

		try {
			const res = await fetch('/api/admin/command', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					action: pendingAction,
					assertion: auth.assertion,
					payload
				})
			});
			const body = (await res.json()) as {
				ok?: boolean;
				error?: string;
				state?: SiteControlState;
			};
			if (!res.ok || !body.ok) {
				actionError = body.error ?? 'could not complete action.';
				return;
			}
			if (body.state) {
				controls = { ...controls, ...body.state };
			}
			actionDialogOpen = false;
			pendingAction = null;
			await invalidateAll();
		} catch {
			actionError = 'network error running command.';
		} finally {
			actionBusy = false;
		}
	}

	const dialogTitle = $derived.by(() => {
		switch (pendingAction) {
			case 'maintenance':
				return controls.maintenance ? 'disable maintenance mode' : 'enable maintenance mode';
			case 'lockdown':
				return controls.lockdown ? 'lift security lockdown' : 'enable security lockdown';
			case 'freeze_shop':
				return controls.freezeShop ? 'unfreeze shop' : 'freeze shop';
			case 'freeze_ships':
				return controls.freezeShips ? 'unfreeze ship submissions' : 'freeze ship submissions';
			case 'revoke_sessions':
				return 'revoke all other sessions';
			case 'banner':
				return 'sitewide announcement banner';
			default:
				return 'confirm admin action';
		}
	});

	const dialogDesc = $derived.by(() => {
		switch (pendingAction) {
			case 'maintenance':
				return controls.maintenance
					? 'restores normal site access for all makers.'
					: 'shows a 503 maintenance page to non-admins. admins keep full access.';
			case 'lockdown':
				return controls.lockdown
					? 'lifts the emergency lockdown and restores normal site access.'
					: 'shows the maintenance page to non-admins and blocks non-admin mutations.';
			case 'freeze_shop':
				return 'pauses or resumes new shop orders and grant requests.';
			case 'freeze_ships':
				return 'pauses or resumes new project ship submissions.';
			case 'revoke_sessions':
				return 'logs out every other active browser session immediately.';
			case 'banner':
				return 'displays a banner across the site. leave blank to clear.';
			default:
				return '';
		}
	});

	function handleSelect(item: CommandItem) {
		adminSearchModal.open = false;
		const { term } = parsedQuery;
		query = '';

		if (item.id.startsWith('big:')) {
			openBigActionDialog(item.id.slice('big:'.length) as BigAdminAction);
			return;
		}
		if (item.id.startsWith('op:')) {
			void runQuickOp(item.id.slice('op:'.length));
			return;
		}
		if (item.id.startsWith('cmd:')) {
			const cmd = item.id.slice('cmd:'.length);
			if (cmd === 'refresh') {
				void invalidateAll();
				return;
			}
			const prefs = loadA11yPrefs();
			if (cmd === 'theme-dark') saveA11yPrefs({ ...prefs, theme: 'dark' });
			else if (cmd === 'theme-light') saveA11yPrefs({ ...prefs, theme: 'light' });
			else if (cmd === 'theme-system') saveA11yPrefs({ ...prefs, theme: 'system' });
			else if (cmd === 'sidebar-compact') saveA11yPrefs({ ...prefs, compactSidebar: true });
			else if (cmd === 'sidebar-full') saveA11yPrefs({ ...prefs, compactSidebar: false });
			return;
		}
		if (item.id.startsWith('href:')) {
			void goto(item.id.slice('href:'.length));
			return;
		}
		if (item.id.startsWith('project:')) {
			const id = item.id.slice('project:'.length);
			void goto(`/admin/projects/${id}`);
			return;
		}
		if (item.id.startsWith('user:')) {
			const target = item.id.slice('user:'.length);
			void goto(`/admin/search?q=${encodeURIComponent(target)}&type=users`);
			return;
		}
		if (item.id === 'page:/admin/search' && term) {
			void goto(`/admin/search?q=${encodeURIComponent(term)}`);
			return;
		}
		if (item.id.startsWith('page:')) {
			void goto(item.id.slice('page:'.length));
		}
	}
</script>

<div class="ui-theme">
	<CommandPalette
		bind:open={adminSearchModal.open}
		bind:query
		{items}
		enableShortcut
		placeholder="search all, @users, -projects, #id, \\pages, /commands..."
		emptyText={parsedQuery.term
			? 'no matching projects, users, ids, pages, or commands.'
			: 'type to search, or prefix with @, -, #, \\, or /...'}
		onSelect={handleSelect}
	/>

	<Dialog
		bind:open={actionDialogOpen}
		title={dialogTitle}
		description={dialogDesc}
		size="md"
	wobble="interact"
>
	<form id="big-action-form" class="dialog-body" onsubmit={confirmBigAction}>
		{#if pendingAction === 'maintenance' && !controls.maintenance}
			<div class="field-group">
				<span class="field-label">when</span>
				<Tabs bind:value={maintTiming} items={timingTabs} size="sm" wobble="interact" />
			</div>

			{#if maintTiming === 'schedule'}
				<label class="field-group">
					<span class="field-label">start time</span>
					<input type="datetime-local" class="dt-input" bind:value={maintStartLocal} required />
				</label>
			{/if}

			<div class="field-group">
				<span class="field-label">duration</span>
				<div class="tabs-scroll">
					<Tabs bind:value={maintDuration} items={durationTabs} size="sm" wobble="interact" />
				</div>
			</div>

			<Input
				label="reason (optional)"
				placeholder="database upgrade, back shortly..."
				bind:value={maintReason}
			/>
		{:else if pendingAction === 'banner'}
			<Input
				label="banner message"
				placeholder="leave blank to clear the banner"
				bind:value={bannerText}
			/>
		{/if}

		{#if actionError}
			<Alert variant="danger">
				{actionError}
				{#if needsPasskeySetup}
					{' '}
					<a
						href="/settings"
						onclick={() => {
							actionDialogOpen = false;
						}}
					>
						register a passkey in settings →
					</a>
				{/if}
			</Alert>
		{/if}
	</form>

	{#snippet footer()}
		<Button type="button" variant="outline" size="sm" onclick={() => (actionDialogOpen = false)}>
			cancel
		</Button>
		<Button type="submit" form="big-action-form" variant="primary" size="sm" disabled={actionBusy}>
			{actionBusy ? 'verifying passkey...' : 'confirm with passkey'}
		</Button>
	{/snippet}
		</Dialog>
</div>

<style>
	.dialog-body {
		display: grid;
		gap: 14px;
	}

	.field-group {
		display: grid;
		gap: 6px;
	}

	.field-label {
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--ui-ink);
	}

	.tabs-scroll {
		overflow-x: auto;
	}

	.dt-input {
		width: 100%;
		padding: 8px 12px;
		border-radius: var(--ui-radius, 10px);
		border: 2px solid var(--ui-border);
		background: var(--ui-surface);
		color: var(--ui-ink);
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.9rem;
	}
</style>
