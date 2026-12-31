<script lang="ts">
	import { deserialize, enhance, type SubmitFunction } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import type { Attachment } from 'svelte/attachments';
	import Alert from '#ui/Alert.svelte';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Checkbox from '#ui/Checkbox.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ROLES = [
		{ value: 'support', hint: 'helps in #unenshittify-help and does the quick check' },
		{ value: 'reviewer', hint: 'quick check and real reviews' },
		{ value: 'pitch_reviewer', hint: 'approves or rejects Tier 4 pitches in #unenshittify-pitches' },
		{ value: 'fraud', hint: 'quick check, and hides fraud or test projects' },
		{ value: 'fulfillment', hint: 'sends parts money and shop orders, can see addresses' },
		{ value: 'log', hint: 'sees everything staff did' },
		{ value: 'team', hint: 'adds people and changes roles, but only hands out roles they have' },
		{ value: 'admin', hint: 'everything, and the only ones who can hand out admin' }
	] as const;

	interface Candidate {
		id: number;
		name: string;
		slackId: string;
		slackUsername: string | null;
		avatar: string | null;
	}

	const canGrant = (role: string) => (data.grantable as readonly string[]).includes(role);

	// Optimistic checkbox state per member slackId -> role
	let ticks = $state<Record<string, Record<string, { on: boolean; saved: boolean }>>>({});
	let rowStatus = $state<Record<string, { state: 'saving' | 'saved' | 'error'; msg?: string }>>({});
	const savedTimers = new Map<string, ReturnType<typeof setTimeout>>();

	function tickedRaw(key: string, role: string, roles: readonly string[]): boolean {
		const mine = ticks[key]?.[role];
		const saved = roles.includes(role);
		return mine && mine.saved === saved ? mine.on : saved;
	}

	function isAdminChecked(key: string, roles: readonly string[]): boolean {
		return tickedRaw(key, 'admin', roles);
	}

	function displayChecked(key: string, role: string, roles: readonly string[]): boolean {
		if (role !== 'admin' && isAdminChecked(key, roles)) return true;
		return tickedRaw(key, role, roles);
	}

	function forgetOldTicks() {
		const now = new Map<string, readonly string[]>();
		for (const member of data.members) now.set(member.slackId, member.roles);
		for (const [key, mine] of Object.entries(ticks)) {
			const roles = now.get(key);
			if (!roles) {
				delete ticks[key];
				continue;
			}
			for (const role in mine) {
				if (mine[role].saved !== roles.includes(role)) delete mine[role];
			}
		}
	}

	async function toggleRole(
		slackId: string,
		role: string,
		roles: readonly string[],
		checked: boolean
	) {
		ticks[slackId] = {
			...ticks[slackId],
			[role]: { on: checked, saved: roles.includes(role) }
		};

		const fd = new FormData();
		fd.append('slackId', slackId);
		for (const r of ROLES) {
			if (!canGrant(r.value)) continue;
			const on = r.value === role ? checked : tickedRaw(slackId, r.value, roles);
			if (on) fd.append('roles', r.value);
		}

		const prevTimer = savedTimers.get(slackId);
		if (prevTimer) {
			clearTimeout(prevTimer);
			savedTimers.delete(slackId);
		}
		rowStatus[slackId] = { state: 'saving' };
		try {
			const res = await fetch('?/roles', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'failure') {
				const errs = (parsed.data as { errors?: { roles?: string; slackId?: string } } | undefined)
					?.errors;
				rowStatus[slackId] = {
					state: 'error',
					msg: errs?.roles ?? errs?.slackId ?? 'could not save'
				};
				// revert optimistic tick on failure
				delete ticks[slackId]?.[role];
				return;
			}
			await invalidateAll();
			forgetOldTicks();
			rowStatus[slackId] = { state: 'saved' };
			savedTimers.set(
				slackId,
				setTimeout(() => {
					if (rowStatus[slackId]?.state === 'saved') {
						delete rowStatus[slackId];
					}
					savedTimers.delete(slackId);
				}, 2000)
			);
		} catch {
			rowStatus[slackId] = { state: 'error', msg: 'network error' };
			delete ticks[slackId]?.[role];
		}
	}

	const cellA11y =
		(descId: string, ariaLabel: string): Attachment<HTMLElement> =>
		(node) => {
			const input = node.querySelector('input[type="checkbox"]');
			input?.setAttribute('aria-describedby', descId);
			input?.setAttribute('aria-label', ariaLabel);
		};

	let sending = $state('');

	function sendAs(key: string, reset = false): SubmitFunction {
		return () => {
			sending = key;
			return async ({ update }) => {
				await update({ reset });
				forgetOldTicks();
				if (key === 'addMember') {
					candidateQuery = '';
					selectedCandidates = [];
					candidates = [];
					dropdownOpen = false;
				}
				sending = '';
			};
		};
	}

	let removedName = $state('');
	function removeAs(key: string, name: string): SubmitFunction {
		const send = sendAs(key);
		return (input) => {
			removedName = name;
			return send(input);
		};
	}

	// Autocomplete multi-user search for adding team members
	let candidateQuery = $state('');
	let selectedCandidates = $state<Candidate[]>([]);
	let candidates = $state<Candidate[]>([]);
	let dropdownOpen = $state(false);
	let activeCandidateIdx = $state(0);
	let searchInputEl = $state<HTMLInputElement | undefined>(undefined);
	let chipBoxEl = $state<HTMLDivElement | undefined>(undefined);
	let menuRect = $state<{ top: number; left: number; width: number } | null>(null);
	let lookupSeq = 0;

	const portalToBody: Attachment<HTMLElement> = (node) => {
		const themeHost = chipBoxEl?.closest('.ui-theme');
		const mode = themeHost?.getAttribute('data-ui-mode');
		if (mode) node.setAttribute('data-ui-mode', mode);
		document.body.appendChild(node);
		return () => node.remove();
	};

	function syncMenuRect() {
		if (!chipBoxEl) {
			menuRect = null;
			return;
		}
		const r = chipBoxEl.getBoundingClientRect();
		const width = Math.min(r.width, window.innerWidth - 24);
		const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
		menuRect = { top: r.bottom + 6, left, width };
	}

	$effect(() => {
		if (!dropdownOpen || filteredCandidates.length === 0) {
			menuRect = null;
			return;
		}
		syncMenuRect();
		let raf = 0;
		const onMove = () => {
			if (raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				syncMenuRect();
			});
		};
		const onPointerDown = (e: PointerEvent) => {
			if (chipBoxEl && !chipBoxEl.contains(e.target as Node)) {
				const target = e.target as HTMLElement | null;
				if (!target?.closest('.suggestions')) dropdownOpen = false;
			}
		};
		window.addEventListener('scroll', onMove, { capture: true, passive: true });
		window.addEventListener('resize', onMove, { passive: true });
		window.addEventListener('pointerdown', onPointerDown);
		return () => {
			if (raf) cancelAnimationFrame(raf);
			window.removeEventListener('scroll', onMove, true);
			window.removeEventListener('resize', onMove);
			window.removeEventListener('pointerdown', onPointerDown);
		};
	});

	const rawTypedSlackId = $derived(
		/^U[A-Z0-9]{6,15}$/i.test(candidateQuery.trim()) ? candidateQuery.trim().toUpperCase() : ''
	);

	const effectiveSlackIds = $derived([
		...selectedCandidates.map((c) => c.slackId),
		...(rawTypedSlackId && !selectedCandidates.some((c) => c.slackId === rawTypedSlackId)
			? [rawTypedSlackId]
			: [])
	]);

	const filteredCandidates = $derived(
		candidates.filter((c) => !selectedCandidates.some((s) => s.slackId === c.slackId))
	);

	$effect(() => {
		const q = candidateQuery.trim();
		if (!q || /^U[A-Z0-9]{6,15}$/i.test(q)) {
			candidates = [];
			dropdownOpen = false;
			return;
		}

		const seq = ++lookupSeq;
		const controller = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const res = await fetch(`/api/admin/team/candidates?q=${encodeURIComponent(q)}`, {
					signal: controller.signal
				});
				if (!res.ok || seq !== lookupSeq) return;
				const body = (await res.json()) as { candidates?: Candidate[] };
				if (seq !== lookupSeq) return;
				candidates = body.candidates ?? [];
				activeCandidateIdx = 0;
				dropdownOpen = candidates.some(
					(c) => !selectedCandidates.some((s) => s.slackId === c.slackId)
				);
			} catch {
				// aborted
			}
		}, 140);

		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	function pickCandidate(c: Candidate) {
		if (!selectedCandidates.some((s) => s.slackId === c.slackId)) {
			selectedCandidates = [...selectedCandidates, c];
		}
		candidateQuery = '';
		dropdownOpen = false;
		candidates = [];
		searchInputEl?.focus();
	}

	function removeCandidate(slackId: string) {
		selectedCandidates = selectedCandidates.filter((c) => c.slackId !== slackId);
		searchInputEl?.focus();
	}

	function onCandidateKeyDown(e: KeyboardEvent) {
		if (e.key === 'Backspace' && candidateQuery === '' && selectedCandidates.length > 0) {
			selectedCandidates = selectedCandidates.slice(0, -1);
			return;
		}
		if (e.key === 'Enter' && rawTypedSlackId && (!dropdownOpen || filteredCandidates.length === 0)) {
			e.preventDefault();
			pickCandidate({
				id: 0,
				name: rawTypedSlackId,
				slackId: rawTypedSlackId,
				slackUsername: null,
				avatar: null
			});
			return;
		}
		if (!dropdownOpen || filteredCandidates.length === 0) return;
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			activeCandidateIdx = (activeCandidateIdx + 1) % filteredCandidates.length;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			activeCandidateIdx =
				(activeCandidateIdx - 1 + filteredCandidates.length) % filteredCandidates.length;
		} else if (e.key === 'Enter' && filteredCandidates[activeCandidateIdx]) {
			e.preventDefault();
			pickCandidate(filteredCandidates[activeCandidateIdx]);
		} else if (e.key === 'Escape') {
			dropdownOpen = false;
		}
	}

	const added = $derived(
		(form?.action === 'add' || form?.action === 'addMember') && !form.errors ? form.slackId : null
	);
	const removed = $derived(form?.action === 'remove' && !form.errors ? form.slackId : null);
	const addErrors = $derived(
		form?.action === 'add' || form?.action === 'addMember' ? (form.errors ?? {}) : {}
	);
</script>

<svelte:head>
	<title>team · unenshittify</title>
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
		<h1>team</h1>
		<p class="lede">who has which role. a change counts from their next page load.</p>

		<div class="key">
			<Card paper seed={523} padding="md" wobble="always">
				<dl>
					{#each ROLES as role (role.value)}
						<dt><Badge size="sm">{role.value}</Badge></dt>
						<dd id="role-{role.value}">{role.hint}</dd>
					{/each}
				</dl>
			</Card>
		</div>
	</div>

	<hr class="perf" />

	<!-- Roles Table directly on the sheet -->
	<section class="part">
		<div class="section-head">
			<h2>roles <Badge>{data.members.length}</Badge></h2>
		</div>

		{#if removed}
			<div class="notice">
				<Alert variant="accent">{removedName || removed} left the team.</Alert>
			</div>
		{/if}

		<p class="scroll-hint">swipe sideways to edit all roles →</p>
		<div class="table-scroll">
			<table class="roles-table">
				<thead>
					<tr>
						<th class="col-member">member</th>
						{#each ROLES as role (role.value)}
							<th class="col-role" title={role.hint}>{role.value}</th>
						{/each}
						<th class="col-remove"><span class="sr-only">remove</span></th>
					</tr>
				</thead>
				<tbody>
					{#each data.members as member (member.slackId)}
						{@const adminOn = isAdminChecked(member.slackId, member.roles)}
						{@const status = rowStatus[member.slackId]}
						<tr>
							<td class="col-member">
								<div class="member-cell">
									<Avatar
										src={member.avatar ?? ''}
										name={member.name ?? member.slackId}
										size="sm"
										shape="circle"
									/>
									<div class="member-info">
										<div class="member-name-row">
											<strong>{member.name ?? 'unknown'}</strong>
											{#if member.slackId === data.me}
												<Badge size="sm" variant="accent">you</Badge>
											{/if}
										</div>
										<div class="member-sub">
											{#if member.slackUsername}
												<span class="handle">@{member.slackUsername}</span>
											{/if}
											<code>{member.slackId}</code>
											{#if status?.state === 'saving'}
												<span class="st saving">saving...</span>
											{:else if status?.state === 'saved'}
												<span class="st saved">saved</span>
											{:else if status?.state === 'error'}
												<span class="st err">{status.msg}</span>
											{:else if member.locked}
												<span class="st">{member.locked}</span>
											{/if}
										</div>
									</div>
								</div>
							</td>

							{#each ROLES as role (role.value)}
								{@const on = displayChecked(member.slackId, role.value, member.roles)}
								{@const disabled =
									Boolean(member.locked) ||
									!canGrant(role.value) ||
									(role.value !== 'admin' && adminOn) ||
									(member.slackId === data.me &&
										role.value === 'admin' &&
										member.roles.includes('admin'))}
								<td class="col-role">
									<div
										class="cb-cell"
										{@attach cellA11y(
											`role-${role.value}`,
											`${role.value} for ${member.name ?? member.slackId}`
										)}
									>
										<Checkbox
											bind:checked={
												() => on,
												(v) => void toggleRole(member.slackId, role.value, member.roles, v)
											}
											{disabled}
										/>
									</div>
								</td>
							{/each}

							<td class="col-remove">
								{#if member.removable}
									<form
										method="POST"
										action="?/remove"
										use:enhance={removeAs(
											`remove ${member.slackId}`,
											member.name ?? member.slackId
										)}
									>
										<input type="hidden" name="slackId" value={member.slackId} />
										<Button
											type="submit"
											size="sm"
											variant="ghost"
											disabled={sending === `remove ${member.slackId}`}
										>
											{sending === `remove ${member.slackId}` ? '...' : 'remove'}
										</Button>
									</form>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<hr class="perf" />

	<!-- Add someone with username autocomplete -->
	<section class="part add-part">
		<h2>add someone</h2>
		<p class="sub">search by username or name, then tick their roles in the table above.</p>

		{#if added}
			<div class="notice">
				<Alert variant="success">added {added} to the team — tick their roles above.</Alert>
			</div>
		{/if}

		<form
			method="POST"
			action="?/addMember"
			class="add-form"
			use:enhance={sendAs('addMember', true)}
		>
			{#each effectiveSlackIds as sid (sid)}
				<input type="hidden" name="slackId" value={sid} />
			{/each}

			<div class="add-row">
				<div class="combo-wrap">
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						bind:this={chipBoxEl}
						class="chip-box"
						class:has-error={Boolean(addErrors.slackId)}
						onclick={() => searchInputEl?.focus()}
					>
						{#each selectedCandidates as c (c.slackId)}
							<span class="chip">
								{#if c.avatar}
									<img class="chip-avatar" src={c.avatar} alt="" />
								{/if}
								<span class="chip-label">
									{c.slackUsername ? `@${c.slackUsername}` : c.name}
								</span>
								<button
									type="button"
									class="chip-x"
									onclick={(e) => {
										e.stopPropagation();
										removeCandidate(c.slackId);
									}}
									aria-label="remove {c.name}"
								>
									×
								</button>
							</span>
						{/each}
						<input
							bind:this={searchInputEl}
							type="search"
							class="chip-input"
							placeholder={selectedCandidates.length === 0
								? 'search @username, name, or paste U0123ABCDE...'
								: 'add another...'}
							bind:value={candidateQuery}
							onkeydown={onCandidateKeyDown}
							autocomplete="off"
							aria-label="username, name, or slack id"
						/>
					</div>

					{#if dropdownOpen && filteredCandidates.length > 0 && menuRect}
						<ul
							{@attach portalToBody}
							class="suggestions ui-theme"
							role="listbox"
							aria-label="matching users"
							style="top: {menuRect.top}px; left: {menuRect.left}px; width: {menuRect.width}px;"
						>
							{#each filteredCandidates as c, i (c.slackId)}
								<li role="option" aria-selected={i === activeCandidateIdx}>
									<button
										type="button"
										class="sug-btn"
										class:active={i === activeCandidateIdx}
										onmouseenter={() => (activeCandidateIdx = i)}
										onclick={() => pickCandidate(c)}
									>
										<Avatar src={c.avatar ?? ''} name={c.name} size="sm" shape="circle" />
										<span class="sug-main">
											<strong>{c.name}</strong>
											{#if c.slackUsername}
												<span class="sug-sub">@{c.slackUsername}</span>
											{/if}
										</span>
										<code class="sug-id">{c.slackId}</code>
									</button>
								</li>
							{/each}
						</ul>
					{/if}

					{#if addErrors.slackId}
						<p class="field-err">{addErrors.slackId}</p>
					{/if}
				</div>

				<Button
					type="submit"
					variant="primary"
					size="sm"
					wobble="interact"
					disabled={effectiveSlackIds.length === 0 || sending === 'addMember'}
				>
					{#if sending === 'addMember'}
						adding...
					{:else if effectiveSlackIds.length > 1}
						add {effectiveSlackIds.length} to team
					{:else}
						add to team
					{/if}
				</Button>
			</div>
		</form>
	</section>
</div>

<style>
	.ui-theme,
	.part {
		min-width: 0;
	}

	.top-nav {
		margin-bottom: 12px;
	}

	h1 {
		font-size: clamp(1.65rem, 6vw, 2.75rem);
		line-height: 1.08;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.top-nav :global(button),
	.add-row :global(button),
	.col-remove :global(button),
	.sug-btn,
	.chip-x {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.24s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.top-nav :global(button),
		.add-row :global(button),
		.col-remove :global(button),
		.sug-btn,
		.chip-x {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.top-nav :global(button:active:not(:disabled)),
	.add-row :global(button:active:not(:disabled)),
	.col-remove :global(button:active:not(:disabled)),
	.chip-x:active {
		transform: scale(0.96, 0.93);
	}

	.sug-btn:active {
		transform: scale(0.985, 0.96);
	}

	.lede {
		color: var(--ui-muted);
	}

	.key {
		margin-top: 20px;
	}

	.key dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 8px 14px;
		align-items: baseline;
	}

	.key dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: 0.9rem;
		color: var(--ui-muted);
	}

	.section-head {
		margin-bottom: 14px;
	}

	.section-head h2,
	.add-part h2 {
		margin: 0;
		font-size: clamp(1.3rem, 4.5vw, 1.55rem);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.sub {
		margin: 4px 0 14px;
		font-size: 0.9rem;
		color: var(--ui-muted);
	}

	.notice {
		margin-bottom: 12px;
	}

	.scroll-hint {
		display: none;
		margin: 0 0 8px;
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.table-scroll {
		max-width: 100%;
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		overscroll-behavior-x: contain;
	}

	.roles-table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		font-size: 0.88rem;
	}

	.roles-table th,
	.roles-table td {
		padding: 12px 8px;
		border-bottom: 1px dashed var(--ui-border-soft);
		vertical-align: middle;
	}

	.roles-table thead th {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--ui-bg);
		padding-top: 4px;
		padding-bottom: 10px;
		font-size: 0.78rem;
		font-weight: 700;
		color: var(--ui-muted);
		text-align: left;
		border-bottom: 2px solid var(--ui-border);
		white-space: nowrap;
	}

	.roles-table th.col-member,
	.roles-table td.col-member {
		position: sticky;
		left: 0;
		z-index: 1;
		background: var(--ui-bg);
	}

	.roles-table thead th.col-member {
		z-index: 3;
	}

	.roles-table th.col-role,
	.roles-table td.col-role {
		text-align: center;
		width: 1%;
		padding-left: 10px;
		padding-right: 10px;
	}

	.roles-table tbody tr:last-child td {
		border-bottom: none;
	}

	.member-cell {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 185px;
	}

	.member-info {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.member-name-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.member-name-row strong {
		overflow-wrap: anywhere;
	}

	.member-sub {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		font-size: 0.76rem;
		color: var(--ui-muted);
		overflow-wrap: anywhere;
	}

	.st.saving {
		color: var(--ui-muted);
	}

	.st.saved {
		color: var(--ui-success);
		font-weight: 600;
	}

	.st.err {
		color: var(--ui-danger);
		font-weight: 600;
	}

	.cb-cell {
		display: inline-flex;
		justify-content: center;
	}

	.col-remove {
		text-align: right;
		white-space: nowrap;
	}

	.add-part {
		overflow: visible;
	}

	.add-form {
		display: grid;
		gap: 12px;
		max-width: 720px;
	}

	.add-row {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.combo-wrap {
		position: relative;
		flex: 1;
		min-width: 0;
	}

	.suggestions {
		position: fixed;
		z-index: 9999;
		list-style: none;
		margin: 0;
		padding: 6px;
		font-family: var(--ui-font, 'Pixellari', ui-sans-serif, system-ui, sans-serif);
		background: var(--ui-surface);
		border: 2px solid var(--ui-border);
		border-radius: var(--ui-radius, 10px);
		box-shadow: 0 8px 20px rgba(43, 15, 84, 0.14);
		max-height: 240px;
		overflow-y: auto;
		display: grid;
		gap: 2px;
	}

	.chip-box {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 6px 10px;
		background: var(--ui-surface);
		border: 2px solid var(--ui-border);
		border-radius: var(--ui-radius, 10px);
		cursor: text;
	}

	.chip-box:focus-within {
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent, #ffbfea) 40%, transparent);
	}

	.chip-box.has-error {
		border-color: var(--ui-danger);
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 8px 3px 5px;
		border-radius: 999px;
		border: 1.5px solid var(--ui-border);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-size: 0.84rem;
		font-weight: 600;
		line-height: 1.2;
	}

	.chip-avatar {
		width: 18px;
		height: 18px;
		border-radius: 999px;
		object-fit: cover;
		border: 1px solid var(--ui-border);
		flex-shrink: 0;
	}

	.chip-x {
		border: 0;
		background: transparent;
		color: inherit;
		font-size: 1rem;
		line-height: 1;
		cursor: pointer;
		padding: 0 2px;
	}

	.chip-input {
		flex: 1 1 140px;
		min-width: 0;
		height: 30px;
		border: 0;
		outline: none;
		background: transparent;
		color: var(--ui-ink);
		font: inherit;
		font-size: 0.94rem;
		padding: 2px;
	}

	.field-err {
		margin: 6px 0 0;
		font-size: 0.84rem;
		color: var(--ui-danger);
	}

	.sug-btn {
		width: 100%;
		min-height: 44px;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border: 0;
		border-radius: 7px;
		background: transparent;
		color: var(--ui-ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.sug-btn.active,
	.sug-btn:hover {
		background: var(--ui-surface-hover);
	}

	.sug-main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 6px;
	}

	.sug-sub,
	.sug-id {
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	@media (max-width: 820px) {
		.scroll-hint {
			display: block;
		}

		.roles-table th.col-member,
		.roles-table td.col-member {
			border-right: 1px solid var(--ui-border-soft);
			padding-right: 10px;
		}
	}

	@media (max-width: 640px) {
		.member-cell {
			min-width: 138px;
			max-width: 158px;
			gap: 8px;
		}

		.add-row {
			flex-direction: column;
			align-items: stretch;
		}

		.add-row :global(button),
		.top-nav :global(button) {
			min-height: 44px;
		}

		.add-row :global(button) {
			justify-content: center;
		}

		.chip-input {
			font-size: max(16px, 0.94rem);
		}
	}

	@media (pointer: coarse), (max-width: 640px) {
		.cb-cell {
			min-width: 44px;
			min-height: 44px;
			align-items: center;
		}

		.col-remove :global(button) {
			min-height: 44px;
		}

		.chip-x {
			min-width: 28px;
			min-height: 28px;
			display: inline-flex;
			align-items: center;
			justify-content: center;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.top-nav :global(button:active:not(:disabled)),
		.add-row :global(button:active:not(:disabled)),
		.col-remove :global(button:active:not(:disabled)),
		.chip-x:active,
		.sug-btn:active {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .top-nav :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .add-row :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .col-remove :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .chip-x:active,
	:global([data-ui-motion='reduced']) .sug-btn:active {
		transform: none;
	}
</style>
