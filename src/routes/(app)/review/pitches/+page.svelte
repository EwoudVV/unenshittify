<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import SlackMessageText from '#lib/components/SlackMessageText.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import { waitedText } from '#lib/review.ts';
	import { formatDate } from '#lib/ships.ts';
	import Alert from '#ui/Alert.svelte';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Separator from '#ui/Separator.svelte';
	import Skeleton from '#ui/Skeleton.svelte';
	import Table, { type TableColumn, type TableRow } from '#ui/Table.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let search = $state('');
	let statusTab = $state<'pending' | 'approved' | 'rejected' | 'all'>('pending');
	let replyText = $state('');
	let sendingReply = $state(false);
	let updatingDecision = $state(false);
	let loadingThread = $state(false);
	let refreshingThread = $state(false);

	let rejectOpen = $state(false);
	let rejectReason = $state('');
	let rejectError = $state('');
	let submittingReject = $state(false);

	let expandedCards = $state<Record<string, boolean>>({});
	let showAllBom = $state(false);

	const LONG_TEXT_CHARS = 420;
	const LONG_TEXT_LINES = 6;
	const INITIAL_BOM_ROWS = 8;

	function isLongText(text: string): boolean {
		return text.length > LONG_TEXT_CHARS || text.split(/\r?\n/).length > LONG_TEXT_LINES;
	}

	function toggleCard(key: string) {
		expandedCards[key] = !expandedCards[key];
	}

	$effect(() => {
		void data.selectedId;
		expandedCards = {};
		showAllBom = false;
	});

	async function refreshThread() {
		refreshingThread = true;
		try {
			await invalidateAll();
		} finally {
			refreshingThread = false;
		}
	}

	const statusTabs = $derived<TabItem[]>([
		{ value: 'pending', label: 'pending' },
		{ value: 'approved', label: 'approved' },
		{ value: 'rejected', label: 'rejected' },
		{ value: 'all', label: 'all' }
	]);

	const filteredPitches = $derived.by(() => {
		const q = search.trim().toLowerCase();
		return data.pitches.filter((p) => {
			if (statusTab !== 'all' && p.status !== statusTab) return false;
			if (!q) return true;
			return (
				String(p.id).includes(q.replace(/^#/, '')) ||
				p.slackDisplayName.toLowerCase().includes(q) ||
				p.slackUserId.toLowerCase().includes(q) ||
				(p.projectName ?? '').toLowerCase().includes(q) ||
				(p.kind ?? '').toLowerCase().includes(q) ||
				(p.replacesWhat ?? '').toLowerCase().includes(q) ||
				(p.scopeSummary ?? '').toLowerCase().includes(q) ||
				(p.estimateAndPlan ?? '').toLowerCase().includes(q) ||
				(p.extraLinks ?? '').toLowerCase().includes(q) ||
				p.originalText.toLowerCase().includes(q) ||
				(p.rejectionReason ?? '').toLowerCase().includes(q)
			);
		});
	});

	const hasStructured = (p: (typeof data.pitches)[number]) =>
		Boolean(p.projectName || p.replacesWhat || p.scopeSummary || p.estimateAndPlan);

	interface BomRow {
		item: string;
		cost: string;
		numericCost: number | null;
	}

	interface ParsedPlan {
		hours: string | null;
		demo: string | null;
		bom: BomRow[];
		bomTotal: number | null;
		notes: string;
	}

	function parsePlan(raw: string | null): ParsedPlan {
		if (!raw?.trim()) {
			return { hours: null, demo: null, bom: [], bomTotal: null, notes: '' };
		}
		const lines = raw.split(/\r?\n/);
		let hours: string | null = null;
		let demo: string | null = null;
		const bom: BomRow[] = [];
		const noteLines: string[] = [];
		let mode: 'none' | 'bom' | 'skip_milestones' = 'none';

		for (const rawLine of lines) {
			const line = rawLine.trim();
			if (!line) continue;

			const hoursMatch = line.match(/^(?:estimated\s+)?hours\s*:\s*(.+)$/i);
			if (hoursMatch) {
				hours = hoursMatch[1].trim();
				mode = 'none';
				continue;
			}
			const demoMatch = line.match(/^demo(?:\s+plan)?\s*:\s*(.+)$/i);
			if (demoMatch) {
				demo = demoMatch[1].trim();
				mode = 'none';
				continue;
			}
			if (/^milestones\s*:/i.test(line)) {
				mode = 'skip_milestones';
				continue;
			}
			const bomHeader = line.match(/^(?:rough\s+)?bom\s*:\s*(.*)$/i);
			if (bomHeader) {
				mode = 'bom';
				const rest = bomHeader[1].trim();
				if (rest && rest.includes('|')) {
					const row = parseBomLine(rest);
					if (row) bom.push(row);
				}
				continue;
			}

			if (mode === 'bom' || (line.includes('|') && line.split('|').length >= 2)) {
				const row = parseBomLine(line);
				if (row) {
					bom.push(row);
					mode = 'bom';
					continue;
				}
			}

			if (mode === 'skip_milestones') continue;

			noteLines.push(line);
		}

		const costValues = bom.map((r) => r.numericCost).filter((n): n is number => n !== null);
		const bomTotal = costValues.length > 0 ? costValues.reduce((sum, n) => sum + n, 0) : null;

		return {
			hours,
			demo,
			bom,
			bomTotal,
			notes: noteLines.join('\n')
		};
	}

	function parseBomLine(line: string): BomRow | null {
		const cleaned = line.replace(/^[-*•|]\s*/, '').replace(/\|\s*$/, '');
		const cols = cleaned.split('|').map((c) => c.trim());
		if (cols.length < 2) return null;
		const item = cols[0];
		if (/^item$/i.test(item)) return null;
		if (/^[-:\s]+$/.test(item)) return null;

		// Supports both `Item | $Cost` and legacy `Item | Qty | $Cost`
		const cost = cols.length >= 3 ? cols[2] || '—' : cols[1] || '—';
		const numMatch = cost.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
		const numericCost = numMatch ? Number.parseFloat(numMatch[1]) : null;
		return { item, cost, numericCost };
	}

	function extractLinks(text: string): { urls: string[]; rest: string } {
		const urls: string[] = [];
		const rest = text
			.replace(/https?:\/\/[^\s<>)]+/g, (match) => {
				const clean = match.replace(/[.,;!?]+$/, '');
				if (!urls.includes(clean)) urls.push(clean);
				return '';
			})
			.replace(/[ \t]{2,}/g, ' ')
			.replace(/\n{3,}/g, '\n\n')
			.trim();
		return { urls, rest };
	}

	function shortLinkLabel(url: string): string {
		try {
			const parsed = new URL(url);
			const path = parsed.pathname.replace(/\/+$/, '');
			const compact = `${parsed.hostname.replace(/^www\./, '')}${path}`;
			return compact.length > 44 ? `${compact.slice(0, 41)}...` : compact;
		} catch {
			return url;
		}
	}

	const bomColumns: TableColumn[] = [
		{ key: 'item', label: 'item', sortable: true },
		{ key: 'cost', label: 'est. cost', align: 'right', numeric: true, sortable: true }
	];

	function formatUsd(amount: number): string {
		return `$${amount.toFixed(2).replace(/\.00$/, '')}`;
	}

	function buildBomRows(bom: BomRow[]): TableRow[] {
		return bom.map((row) => ({
			item: row.item,
			cost: row.cost
		}));
	}

	const selectedPitch = $derived(
		data.pitches.find((p) => p.id === data.selectedId) ?? filteredPitches[0] ?? null
	);

	type ThreadMsg = Awaited<typeof data.thread>['messages'][number];
	let threadMessages = $state<ThreadMsg[]>([]);
	let threadMentions = $state<Record<string, string>>({});
	let threadStreaming = $state(false);
	const activeMentions = $derived({ ...data.mentions, ...threadMentions });

	$effect(() => {
		let cancelled = false;
		const src = data.thread;
		threadMessages = [];
		threadMentions = {};
		if (!src) {
			threadStreaming = false;
			return;
		}
		threadStreaming = true;
		void Promise.resolve(src)
			.then((resolved) => {
				if (cancelled) return;
				threadMessages = resolved?.messages ?? [];
				threadMentions = resolved?.mentions ?? {};
				threadStreaming = false;
			})
			.catch(() => {
				if (!cancelled) threadStreaming = false;
			});
		return () => {
			cancelled = true;
		};
	});

	const rootMessageText = $derived.by(() => {
		if (!selectedPitch) return '';
		const root = threadMessages.find((m) => m.ts === selectedPitch.threadTs) ?? threadMessages[0];
		return root?.text ?? selectedPitch.originalText;
	});

	const rootFiles = $derived.by(() => {
		if (!selectedPitch) return [];
		const root = threadMessages.find((m) => m.ts === selectedPitch.threadTs) ?? threadMessages[0];
		return root?.files ?? [];
	});

	const replyMessages = $derived.by(() => {
		if (!selectedPitch || threadMessages.length === 0) return [];
		const hasExactRoot = threadMessages.some((m) => m.ts === selectedPitch.threadTs);
		if (hasExactRoot) {
			return threadMessages.filter((m) => m.ts !== selectedPitch.threadTs);
		}
		return threadMessages.slice(1);
	});

	const formAnswer = $derived(
		(form ?? null) as { form?: string; problem?: string; ok?: boolean } | null
	);

	function statusBadgeVariant(status: string): 'accent' | 'success' | 'danger' | 'neutral' {
		if (status === 'approved') return 'success';
		if (status === 'rejected') return 'danger';
		return 'accent';
	}

	function formatFileSize(bytes: number | null): string {
		if (!bytes || bytes <= 0) return '';
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}

	function openRejectModal() {
		rejectReason = '';
		rejectError = '';
		rejectOpen = true;
	}

	async function selectPitch(id: number) {
		if (id === data.selectedId) return;
		loadingThread = true;
		try {
			await goto(`/review/pitches?pitch=${id}`);
		} finally {
			loadingThread = false;
		}
	}

	function formatTime(iso: string): string {
		try {
			return new Date(iso).toLocaleString('en-US', {
				month: 'short',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return formatDate(iso);
		}
	}
</script>

<svelte:head>
	<title>pitches · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="pitch-rolls ui-theme">
	<!-- Small paper roll: search, stats & pitch queue -->
	<aside class="sheet sheet-small" aria-label="Pitches queue">
		<Wobble tear={28} jitter={2} radius={6} seed={53} />

		<div class="sheet-body">
			<div class="queue-header">
				<div class="queue-title-row">
					<h1>pitches</h1>
					<Badge variant={data.counts.pending > 0 ? 'accent' : 'neutral'} size="sm">
						{data.counts.pending} pending
					</Badge>
				</div>

				<div class="summary-strip">
					<div class="mini-stat">
						<span class="mini-val">{data.counts.pending}</span>
						<span class="mini-lbl">pending</span>
					</div>
					<div class="mini-stat">
						<span class="mini-val">{data.counts.approved}</span>
						<span class="mini-lbl">approved</span>
					</div>
					<div class="mini-stat">
						<span class="mini-val">{data.counts.rejected}</span>
						<span class="mini-lbl">rejected</span>
					</div>
				</div>
			</div>

			<hr class="perf" />

			<div class="queue-pane">
				<div class="queue-controls">
					<Input placeholder="search #id, maker, or pitch..." bind:value={search} />
					<Tabs items={statusTabs} bind:value={statusTab} size="sm" wobble="interact" />
				</div>

				{#if filteredPitches.length === 0}
					<div class="empty-wrap">
						<EmptyState
							icon="inbox"
							title={search ? 'no matching pitches' : `no ${statusTab} pitches`}
							description={search ? 'try a different search.' : 'everything is caught up.'}
						/>
					</div>
				{:else}
					<ol class="pitch-list">
						{#each filteredPitches as pitch (pitch.id)}
							{@const isSelected = selectedPitch?.id === pitch.id}
							<li>
								<button
									type="button"
									class="pitch-row"
									class:is-selected={isSelected}
									onclick={() => void selectPitch(pitch.id)}
								>
									{#if pitch.projectName}
										<div class="pitch-row-head">
											<span class="pitch-project-title">
												<EmojiText text={pitch.projectName} />
											</span>
											<Badge variant={statusBadgeVariant(pitch.status)} size="sm">
												{pitch.status}
											</Badge>
										</div>
										<div class="pitch-row-sub">
											<div class="pitch-author">
												<Avatar
													src={pitch.slackAvatarUrl ?? undefined}
													name={pitch.slackDisplayName}
													size="sm"
												/>
												<div class="pitch-author-text">
													<span class="pitch-name">{pitch.slackDisplayName}</span>
													<span class="pitch-time">
														#{pitch.id} · {waitedText(pitch.createdAt)} ago
													</span>
												</div>
											</div>
											{#if pitch.kind}
												<Badge variant="outline" size="sm">{pitch.kind}</Badge>
											{/if}
										</div>
										<p class="pitch-preview">
											<EmojiText text={pitch.replacesWhat ?? pitch.scopeSummary ?? pitch.originalText} />
										</p>
									{:else}
										<div class="pitch-row-top">
											<div class="pitch-author">
												<Avatar
													src={pitch.slackAvatarUrl ?? undefined}
													name={pitch.slackDisplayName}
													size="sm"
												/>
												<div class="pitch-author-text">
													<span class="pitch-name">{pitch.slackDisplayName}</span>
													<span class="pitch-time">
														#{pitch.id} · {waitedText(pitch.createdAt)} ago
													</span>
												</div>
											</div>
											<Badge variant={statusBadgeVariant(pitch.status)} size="sm">
												{pitch.status}
											</Badge>
										</div>
										<p class="pitch-preview">
											<EmojiText text={pitch.originalText} />
										</p>
									{/if}
								</button>
							</li>
						{/each}
					</ol>
				{/if}
			</div>
		</div>

		<Wobble tear={28} jitter={2} radius={6} seed={53} strokeOnly />
	</aside>

	<!-- Big paper roll: selected pitch Slack thread, decision controls & reply composer -->
	<main class="sheet sheet-big" aria-label="Pitch conversation">
		<Wobble tear={28} jitter={2} radius={6} seed={83} />

		<div class="sheet-body">
			{#if !selectedPitch}
				<div class="empty-wrap empty-thread">
					<EmptyState
						icon="lightbulb"
						title="pick a pitch"
						description="select a Tier 4 pitch on the left paper roll to read its full slack thread and make a decision."
					/>
				</div>
			{:else}
				<div class="thread-shell" class:is-loading={loadingThread}>
					<header class="thread-head">
						<div class="thread-user">
							<Avatar
								src={selectedPitch.slackAvatarUrl ?? undefined}
								name={selectedPitch.slackDisplayName}
								size="md"
							/>
							<div>
								<div class="thread-title-line">
									<h2>{selectedPitch.slackDisplayName}</h2>
									<Badge variant="neutral" size="sm">#{selectedPitch.id}</Badge>
									<Badge variant={statusBadgeVariant(selectedPitch.status)} size="sm">
										{selectedPitch.status}
									</Badge>
								</div>
								<p class="thread-meta">
									<span>pitched {formatTime(selectedPitch.createdAt)}</span>
									<span>·</span>
									<code>{selectedPitch.slackUserId}</code>
								</p>
							</div>
						</div>

						<div class="thread-actions">
							<Button
								type="button"
								variant="outline"
								size="sm"
								loading={refreshingThread}
								onclick={() => void refreshThread()}
								title="Sync latest Slack thread messages"
							>
								<Icon name="repeat" size={13} />
								<span>sync</span>
							</Button>

							{#if data.slackThreadUrl}
								<a
									class="slack-link-btn"
									href={data.slackThreadUrl}
									target="_blank"
									rel="noreferrer"
								>
									<Icon name="external-link" size={13} />
									<span>open in slack</span>
								</a>
							{/if}

							{#if data.viewerSlackId && selectedPitch.slackUserId === data.viewerSlackId}
								<Badge variant="outline" size="sm">your pitch · another reviewer decides</Badge>
							{:else}
							{#if selectedPitch.status !== 'approved'}
								<form
									method="POST"
									action="?/approve"
									use:enhance={() => {
										updatingDecision = true;
										return async ({ update }) => {
											await update({ reset: false });
											updatingDecision = false;
										};
									}}
								>
									<input type="hidden" name="pitchId" value={selectedPitch.id} />
									<Button
										type="submit"
										variant="primary"
										size="sm"
										wobble="interact"
										loading={updatingDecision}
									>
										<Icon name="check" size={14} />
										<span>approve</span>
									</Button>
								</form>
							{/if}

							{#if selectedPitch.status !== 'rejected'}
								<Button
									type="button"
									variant="danger"
									size="sm"
									wobble="interact"
									disabled={updatingDecision}
									onclick={openRejectModal}
								>
									<Icon name="close" size={14} />
									<span>reject</span>
								</Button>
							{/if}

							{#if selectedPitch.status !== 'pending'}
								<form
									method="POST"
									action="?/reopen"
									use:enhance={() => {
										updatingDecision = true;
										return async ({ update }) => {
											await update({ reset: false });
											updatingDecision = false;
										};
									}}
								>
									<input type="hidden" name="pitchId" value={selectedPitch.id} />
									<Button
										type="submit"
										variant="outline"
										size="sm"
										wobble="interact"
										loading={updatingDecision}
									>
										<Icon name="undo" size={14} />
										<span>move to pending</span>
									</Button>
								</form>
							{/if}
							{/if}
						</div>
					</header>

					{#if hasStructured(selectedPitch)}
						{@const plan = parsePlan(selectedPitch.estimateAndPlan)}
						{@const parsedLinks = selectedPitch.extraLinks ? extractLinks(selectedPitch.extraLinks) : null}
						{@const visibleBom = showAllBom ? plan.bom : plan.bom.slice(0, INITIAL_BOM_ROWS)}
						<div class="pitch-layout">
							<Separator variant="perforated" decorative />

							<div class="pitch-headline">
								<h3 class="pitch-project-name">
									<EmojiText text={selectedPitch.projectName ?? `Pitch #${selectedPitch.id}`} />
								</h3>
								{#if selectedPitch.kind}
									<Badge variant="outline" size="sm">
										<span class="badge-ico">
											<Icon name={selectedPitch.kind === 'hardware' ? 'cpu' : 'code'} size={12} />
											<span>{selectedPitch.kind}</span>
										</span>
									</Badge>
								{/if}
							</div>

							{#if selectedPitch.status === 'rejected' && selectedPitch.rejectionReason}
								<Alert variant="danger" title="Rejection reason">
									{selectedPitch.rejectionReason}
								</Alert>
							{:else if selectedPitch.status === 'approved'}
								<Alert variant="success">
									Approved
									{#if selectedPitch.decidedByName}
										by <strong>{selectedPitch.decidedByName}</strong>
									{/if}
									{#if selectedPitch.decidedAt}
										· {formatTime(selectedPitch.decidedAt)}
									{/if}
								</Alert>
							{/if}

							{#if selectedPitch.scopeSummary}
								{@const longScope = isLongText(selectedPitch.scopeSummary)}
								{@const openScope = Boolean(expandedCards.scope)}
								<Card paper variant="default" padding="md" seed={101 + selectedPitch.id}>
									{#snippet header()}
										<h4 class="card-head-title">
											<Icon name="target" size={16} />
											<span>what they're building &amp; why it's tier 4</span>
										</h4>
									{/snippet}
									<div class="pitch-copy" class:is-clamped={longScope && !openScope}>
										<SlackMessageText text={selectedPitch.scopeSummary} mentions={activeMentions} />
									</div>
									{#if longScope}
										<button
											type="button"
											class="expand-toggle"
											onclick={() => toggleCard('scope')}
										>
											{openScope ? 'show less' : 'show full text'}
										</button>
									{/if}
								</Card>
							{/if}

							{#if selectedPitch.replacesWhat}
								{@const longReplaces = isLongText(selectedPitch.replacesWhat)}
								{@const openReplaces = Boolean(expandedCards.replaces)}
								<Card paper variant="muted" padding="md" seed={202 + selectedPitch.id}>
									{#snippet header()}
										<h4 class="card-head-title">
											<Icon name="zap" size={16} />
											<span>what it replaces &amp; how it got worse</span>
										</h4>
									{/snippet}
									<div class="pitch-copy" class:is-clamped={longReplaces && !openReplaces}>
										<SlackMessageText text={selectedPitch.replacesWhat} mentions={activeMentions} />
									</div>
									{#if longReplaces}
										<button
											type="button"
											class="expand-toggle"
											onclick={() => toggleCard('replaces')}
										>
											{openReplaces ? 'show less' : 'show full text'}
										</button>
									{/if}
								</Card>
							{/if}

							{#if plan.hours}
								<Card paper variant="outline" padding="sm" seed={271 + selectedPitch.id}>
									{#snippet header()}
										<h4 class="card-head-title">
											<Icon name="clock" size={16} />
											<span>estimated hours</span>
										</h4>
									{/snippet}
									<div class="pitch-copy">
										<SlackMessageText text={plan.hours} mentions={activeMentions} />
									</div>
								</Card>
							{/if}

							{#if plan.demo}
								{@const longDemo = isLongText(plan.demo)}
								{@const openDemo = Boolean(expandedCards.demo)}
								<Card paper variant="outline" padding="md" seed={303 + selectedPitch.id}>
									{#snippet header()}
										<h4 class="card-head-title">
											<Icon name="code" size={16} />
											<span>demo plan</span>
										</h4>
									{/snippet}
									<div class="pitch-copy" class:is-clamped={longDemo && !openDemo}>
										<SlackMessageText text={plan.demo} mentions={activeMentions} />
									</div>
									{#if longDemo}
										<button
											type="button"
											class="expand-toggle"
											onclick={() => toggleCard('demo')}
										>
											{openDemo ? 'show less' : 'show full text'}
										</button>
									{/if}
								</Card>
							{/if}

							{#if plan.bom.length > 0}
								<Card paper variant="default" padding="md" seed={419 + selectedPitch.id}>
									{#snippet header()}
										<div class="card-head-row">
											<h4 class="card-head-title">
												<Icon name="list-box" size={16} />
												<span>rough bom</span>
											</h4>
											<span class="card-head-meta">
												{plan.bom.length} items{plan.bomTotal !== null
													? ` · est. ${formatUsd(plan.bomTotal)}`
													: ''}
											</span>
										</div>
									{/snippet}
									<Table
										columns={bomColumns}
										rows={buildBomRows(visibleBom)}
										caption={plan.bomTotal !== null
											? `Total rough estimate: ${formatUsd(plan.bomTotal)} (excludes shipping/tax)`
											: 'Rough BOM estimate'}
										compact
										striped
										label="Rough BOM"
									/>
									{#if plan.bom.length > INITIAL_BOM_ROWS}
										<button
											type="button"
											class="expand-toggle"
											onclick={() => (showAllBom = !showAllBom)}
										>
											{showAllBom
												? 'show fewer rows'
												: `show all ${plan.bom.length} bom items`}
										</button>
									{/if}
								</Card>
							{/if}

							{#if plan.notes}
								{@const longNotes = isLongText(plan.notes)}
								{@const openNotes = Boolean(expandedCards.notes)}
								<Card paper variant="outline" padding="md" seed={309 + selectedPitch.id}>
									{#snippet header()}
										<h4 class="card-head-title">
											<Icon name="clock" size={16} />
											<span>hours &amp; plan</span>
										</h4>
									{/snippet}
									<div class="pitch-copy" class:is-clamped={longNotes && !openNotes}>
										<SlackMessageText text={plan.notes} mentions={activeMentions} />
									</div>
									{#if longNotes}
										<button
											type="button"
											class="expand-toggle"
											onclick={() => toggleCard('notes')}
										>
											{openNotes ? 'show less' : 'show full text'}
										</button>
									{/if}
								</Card>
							{/if}

							{#if parsedLinks && (parsedLinks.urls.length > 0 || parsedLinks.rest)}
								{@const longExtra = parsedLinks.rest ? isLongText(parsedLinks.rest) : false}
								{@const openExtra = Boolean(expandedCards.extra)}
								<Card paper variant="outline" padding="md" seed={607 + selectedPitch.id}>
									{#snippet header()}
										<h4 class="card-head-title">
											<Icon name="link" size={16} />
											<span>extra links &amp; notes</span>
										</h4>
									{/snippet}
									<div class="pitch-links-block">
										{#if parsedLinks.urls.length > 0}
											<div class="pitch-links-row">
												{#each parsedLinks.urls as href (href)}
													<a class="slack-link-btn" {href} target="_blank" rel="noreferrer">
														<Icon name="external-link" size={13} />
														<span>{shortLinkLabel(href)}</span>
													</a>
												{/each}
											</div>
										{/if}
										{#if parsedLinks.rest}
											<div class="pitch-copy" class:is-clamped={longExtra && !openExtra}>
												<SlackMessageText text={parsedLinks.rest} mentions={activeMentions} />
											</div>
											{#if longExtra}
												<button
													type="button"
													class="expand-toggle"
													onclick={() => toggleCard('extra')}
												>
													{openExtra ? 'show less' : 'show full text'}
												</button>
											{/if}
										{/if}
									</div>
								</Card>
							{/if}
							{#if selectedPitch.projectId && data.tierChangesByProject[selectedPitch.projectId]?.length}
								<Card paper variant="muted" padding="md" seed={701 + selectedPitch.id}>
									{#snippet header()}
										<h4 class="card-head-title">
											<Icon name="clock" size={16} />
											<span>tier 4 history</span>
										</h4>
									{/snippet}
									<div class="tier-history-list">
										{#each data.tierChangesByProject[selectedPitch.projectId] as ev (ev.id)}
											<div class="tier-history-row">
												<Badge variant={ev.toTier === 'tier4' ? 'success' : 'neutral'} size="sm">
													{ev.fromTier ? ev.fromTier.replace('tier', 'tier ') : 'none'} →
													{ev.toTier ? ev.toTier.replace('tier', 'tier ') : 'none'}
												</Badge>
												<span class="card-head-meta">{formatTime(ev.createdAt)}</span>
											</div>
										{/each}
									</div>
								</Card>
							{/if}
						</div>
					{:else}
						<div class="thread-pitch">
							<SlackMessageText text={rootMessageText} mentions={activeMentions} />
						</div>

						{#if selectedPitch.status === 'approved'}
							<div class="decision-banner is-approved">
								<Icon name="check" size={14} />
								<span>
									approved
									{#if selectedPitch.decidedByName}
										by <strong>{selectedPitch.decidedByName}</strong>
									{/if}
									{#if selectedPitch.decidedAt}
										· {formatTime(selectedPitch.decidedAt)}
									{/if}
								</span>
							</div>
						{:else if selectedPitch.status === 'rejected'}
							<div class="decision-banner is-rejected">
								<div class="decision-banner-head">
									<Icon name="close" size={14} />
									<span>
										rejected
										{#if selectedPitch.decidedByName}
											by <strong>{selectedPitch.decidedByName}</strong>
										{/if}
										{#if selectedPitch.decidedAt}
											· {formatTime(selectedPitch.decidedAt)}
										{/if}
									</span>
								</div>
								{#if selectedPitch.rejectionReason}
									<p class="decision-reason"><strong>reason:</strong> {selectedPitch.rejectionReason}</p>
								{/if}
							</div>
						{/if}
					{/if}

					{#if rootFiles.length > 0}
						<div class="msg-attachments">
							{#each rootFiles as file (file.id)}
								{#if file.isImage && file.previewUrl}
									<a
										class="attachment-img-link"
										href={file.downloadUrl ?? file.previewUrl}
										target="_blank"
										rel="noreferrer"
										title={file.name}
									>
										<img class="attachment-img" src={file.previewUrl} alt={file.name} loading="lazy" />
									</a>
								{:else if file.downloadUrl || file.permalink}
									<a
										class="attachment-chip"
										href={file.downloadUrl ?? file.permalink ?? '#'}
										target="_blank"
										rel="noreferrer"
									>
										<Icon name="file" size={14} />
										<span class="attachment-name">{file.name}</span>
										{#if file.size}
											<span class="attachment-size">{formatFileSize(file.size)}</span>
										{/if}
									</a>
								{/if}
							{/each}
						</div>
					{/if}

					<Separator variant="perforated" label="slack thread" />

					{#if formAnswer?.problem && formAnswer.form !== 'reject'}
						<Alert variant="danger">{formAnswer.problem}</Alert>
					{/if}

					{#if threadStreaming}
						<div class="thread-skeleton">
							<Skeleton variant="line" lines={2} loading={true} />
							<Skeleton variant="line" lines={3} loading={true} />
						</div>
					{:else if replyMessages.length === 0}
						<p class="no-replies">no replies in this thread yet.</p>
					{:else}
						<ol class="thread-messages">
							{#each replyMessages as msg, idx (msg.ts || idx)}
								<li class="msg-row" class:is-bot={msg.isBot}>
									<Avatar
										src={msg.avatarUrl ?? undefined}
										name={msg.displayName || 'user'}
										size="sm"
									/>
									<div class="msg-body">
										<div class="msg-head">
											<span class="msg-author">{msg.displayName}</span>
											{#if msg.isBot}
												<Badge variant="neutral" size="sm">bot</Badge>
											{/if}
											<span class="msg-time">{formatTime(msg.createdAt)}</span>
										</div>
										<div class="msg-text">
											<SlackMessageText text={msg.text} mentions={activeMentions} />
										</div>
										{#if msg.files && msg.files.length > 0}
											<div class="msg-attachments">
												{#each msg.files as file (file.id)}
													{#if file.isImage && file.previewUrl}
														<a
															class="attachment-img-link"
															href={file.downloadUrl ?? file.previewUrl}
															target="_blank"
															rel="noreferrer"
															title={file.name}
														>
															<img
																class="attachment-img"
																src={file.previewUrl}
																alt={file.name}
																loading="lazy"
															/>
														</a>
													{:else if file.downloadUrl || file.permalink}
														<a
															class="attachment-chip"
															href={file.downloadUrl ?? file.permalink ?? '#'}
															target="_blank"
															rel="noreferrer"
														>
															<Icon name="file" size={14} />
															<span class="attachment-name">{file.name}</span>
															{#if file.size}
																<span class="attachment-size">{formatFileSize(file.size)}</span>
															{/if}
														</a>
													{/if}
												{/each}
											</div>
										{/if}
									</div>
								</li>
							{/each}
						</ol>
					{/if}

					<Separator variant="perforated" label="reply" />

					<form
						method="POST"
						action="?/reply"
						class="reply-composer"
						use:enhance={() => {
							sendingReply = true;
							return async ({ result, update }) => {
								sendingReply = false;
								if (result.type === 'success') {
									replyText = '';
									await invalidateAll();
								} else {
									await update({ reset: false });
								}
							};
						}}
					>
						<input type="hidden" name="pitchId" value={selectedPitch.id} />
						<Textarea
							name="message"
							rows={3}
							maxlength={2000}
							placeholder="reply to {selectedPitch.slackDisplayName} in the slack thread..."
							bind:value={replyText}
						/>
						<div class="reply-footer">
							<span class="reply-hint">posts directly to the slack thread</span>
							<Button
								type="submit"
								variant="primary"
								size="sm"
								wobble="interact"
								loading={sendingReply}
							>
								<Icon name="mail" size={14} />
								<span>{sendingReply ? 'sending...' : 'send reply'}</span>
							</Button>
						</div>
					</form>
				</div>
			{/if}
		</div>

		<Wobble tear={28} jitter={2} radius={6} seed={83} strokeOnly />
	</main>
</div>

<Dialog
	bind:open={rejectOpen}
	title="reject pitch"
	description={selectedPitch
		? `this reason will be posted to ${selectedPitch.slackDisplayName}'s thread in slack.`
		: 'this reason will be posted to the maker in slack.'}
	size="md"
	torn
>
	{#if selectedPitch}
		<form
			id="reject-pitch-form"
			method="POST"
			action="?/reject"
			class="reject-form"
			use:enhance={({ cancel }) => {
				if (!rejectReason.trim()) {
					rejectError = 'please enter a reason for rejecting this pitch.';
					cancel();
					return;
				}
				rejectError = '';
				submittingReject = true;
				return async ({ result, update }) => {
					submittingReject = false;
					if (result.type === 'success') {
						rejectOpen = false;
						rejectReason = '';
						await invalidateAll();
					} else if (result.type === 'failure') {
						const problem = (result.data as { problem?: string } | undefined)?.problem;
						rejectError = problem ?? 'could not reject pitch.';
						await update({ reset: false });
					}
				};
			}}
		>
			<input type="hidden" name="pitchId" value={selectedPitch.id} />
			{#if rejectError}
				<Alert variant="danger">{rejectError}</Alert>
			{/if}
			<Textarea
				name="reason"
				rows={4}
				maxlength={2000}
				required
				placeholder="explain why this pitch is being rejected..."
				bind:value={rejectReason}
			/>
		</form>
	{/if}

	{#snippet footer()}
		<Button type="button" variant="outline" size="sm" onclick={() => (rejectOpen = false)}>
			cancel
		</Button>
		<Button
			type="submit"
			form="reject-pitch-form"
			variant="danger"
			size="sm"
			loading={submittingReject}
		>
			<Icon name="close" size={14} />
			<span>{submittingReject ? 'rejecting...' : 'reject pitch'}</span>
		</Button>
	{/snippet}
</Dialog>

<style>
	.pitch-rolls {
		display: grid;
		gap: 24px;
		align-items: start;
	}

	@media (min-width: 920px) {
		.pitch-rolls {
			grid-template-columns: minmax(340px, 390px) minmax(0, 1fr);
		}
	}

	.sheet {
		position: relative;
		z-index: 2;
		isolation: isolate;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		--line: 4px;
		width: 100%;
		padding: 34px 0 44px;
		min-width: 0;
	}

	.sheet-small .sheet-body {
		padding: 12px 20px 18px;
		display: grid;
		gap: 16px;
	}

	.sheet-big .sheet-body {
		padding: 14px 22px 20px;
		display: grid;
		gap: 18px;
	}

	@media (min-width: 640px) {
		.sheet-big {
			padding-bottom: 52px;
		}

		.sheet-big .sheet-body {
			padding: 16px 36px 24px;
		}
	}

	hr.perf {
		height: 10px;
		border: 0;
		margin: 0 -10px;
		background-color: #f1e6dc;
		-webkit-mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
		mask: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23000'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px round no-repeat;
	}

	:global([data-ui-mode='dark']) hr.perf {
		background-color: var(--ui-border-soft, #33312e);
	}

	.queue-header {
		display: grid;
		gap: 12px;
	}

	.queue-title-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	h1 {
		font-size: 2rem;
		line-height: 1.05;
		margin: 0;
	}

	.summary-strip {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}

	.mini-stat {
		display: grid;
		gap: 2px;
		padding: 8px 10px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(in srgb, var(--ui-surface) 60%, transparent);
		text-align: center;
	}

	.mini-val {
		font-family: var(--ui-font-heading);
		font-size: 1.2rem;
		line-height: 1.15;
	}

	.mini-lbl {
		font-size: 0.76rem;
		color: var(--ui-muted);
	}

	.queue-pane {
		display: grid;
		gap: 12px;
		min-width: 0;
	}

	.queue-controls {
		display: grid;
		gap: 10px;
	}

	.pitch-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 8px;
		max-height: 560px;
		overflow-y: auto;
		padding-right: 2px;
	}

	.empty-wrap {
		padding: 12px 0;
	}

	.empty-thread {
		padding: 40px 0;
	}

	.pitch-row {
		width: 100%;
		text-align: left;
		display: grid;
		gap: 8px;
		padding: 11px 12px;
		border: var(--ui-border-width, 2px) solid color-mix(in srgb, var(--ui-border) 30%, transparent);
		border-radius: var(--ui-radius-sm, 8px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		font: inherit;
		cursor: pointer;
		transition:
			border-color 0.14s ease,
			background-color 0.14s ease,
			transform 0.12s ease;
	}

	.pitch-row:hover {
		border-color: var(--ui-border);
		transform: translateY(-1px);
	}

	.pitch-row.is-selected {
		border-color: var(--ui-accent, #7c5cff);
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 10%, var(--ui-surface, #ffffff));
	}

	.pitch-row-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.pitch-author {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.pitch-author-text {
		display: grid;
		min-width: 0;
	}

	.pitch-name {
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.pitch-time {
		font-size: 0.76rem;
		color: var(--ui-muted);
	}

	.pitch-preview {
		margin: 0;
		font-size: 0.88rem;
		color: var(--ui-muted);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		overflow-wrap: anywhere;
	}

	.pitch-row-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.pitch-row-sub {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.pitch-project-title {
		font-family: var(--ui-font-heading);
		font-size: 0.98rem;
		color: var(--ui-ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
	}

	/* Built with native #ui components: Card, Table, Timeline, Separator, Alert */
	.pitch-layout {
		display: grid;
		gap: 16px;
	}

	.pitch-headline {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.badge-ico {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}

	.pitch-project-name {
		margin: 0;
		font-size: 1.65rem;
		line-height: 1.1;
		color: var(--ui-ink);
	}

	.card-head-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.card-head-title {
		margin: 0;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-family: var(--ui-font-heading, inherit);
		font-size: 1.02rem;
		font-weight: var(--ui-heading-weight, normal);
		line-height: 1.25;
		color: var(--ui-ink);
	}

	.card-head-meta {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.pitch-copy {
		position: relative;
		font-size: 0.94rem;
		line-height: 1.55;
		white-space: pre-line;
		overflow-wrap: anywhere;
		color: var(--ui-ink);
	}

	.pitch-copy.is-clamped {
		max-height: 10.5rem;
		overflow: hidden;
		-webkit-mask-image: linear-gradient(to bottom, #000 62%, transparent 100%);
		mask-image: linear-gradient(to bottom, #000 62%, transparent 100%);
	}

	.expand-toggle {
		margin-top: 8px;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ui-muted);
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.76rem;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.expand-toggle:hover {
		color: var(--ui-ink);
	}

	.pitch-links-block {
		display: grid;
		gap: 8px;
	}

	.pitch-links-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.tier-history-list {
		display: grid;
		gap: 8px;
	}

	.tier-history-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.thread-shell {
		display: grid;
		gap: 16px;
		transition: opacity 0.14s ease;
	}

	.thread-shell.is-loading {
		opacity: 0.65;
	}

	.thread-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.thread-pitch {
		font-size: 1.02rem;
		line-height: 1.5;
		white-space: pre-line;
		overflow-wrap: anywhere;
		color: var(--ui-ink);
	}

	.no-replies {
		margin: 0;
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.thread-skeleton {
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 8px 0;
	}

	.msg-attachments {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 6px;
	}

	.attachment-img-link {
		display: inline-block;
		border: 1px solid color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: 8px;
		overflow: hidden;
		background: var(--ui-surface, #ffffff);
	}

	.attachment-img {
		display: block;
		max-width: 280px;
		max-height: 200px;
		object-fit: cover;
	}

	.attachment-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 10px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 45%, transparent);
		border-radius: 7px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		font-size: 0.82rem;
		text-decoration: none;
	}

	.attachment-chip:hover {
		border-color: var(--ui-border);
	}

	.attachment-name {
		font-family: var(--ui-font-heading);
		max-width: 200px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.attachment-size {
		font-size: 0.75rem;
		color: var(--ui-muted);
	}

	.thread-user {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.thread-title-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.thread-title-line h2 {
		font-size: 1.15rem;
		line-height: 1.2;
	}

	.thread-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-top: 3px;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.thread-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.slack-link-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 5px 10px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 45%, transparent);
		border-radius: 6px;
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
		font-size: 0.82rem;
		text-decoration: none;
	}

	.slack-link-btn:hover {
		border-color: var(--ui-border);
		background: var(--ui-surface-muted);
	}

	.thread-messages {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 12px;
		max-height: 500px;
		overflow-y: auto;
	}

	.msg-row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 8px;
		background: color-mix(in srgb, var(--ui-surface-muted) 42%, transparent);
	}

	.msg-body {
		flex: 1 1 auto;
		min-width: 0;
		display: grid;
		gap: 4px;
	}

	.msg-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.msg-author {
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
	}

	.msg-time {
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.msg-text {
		font-size: 0.92rem;
		line-height: 1.45;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.decision-banner {
		display: grid;
		gap: 6px;
		padding: 10px 12px;
		border-radius: 7px;
		font-size: 0.86rem;
	}

	.decision-banner.is-approved {
		display: flex;
		align-items: center;
		gap: 8px;
		background: color-mix(in srgb, var(--ui-success, #22c55e) 12%, transparent);
		color: var(--ui-success, #22c55e);
	}

	.decision-banner.is-rejected {
		background: color-mix(in srgb, var(--ui-danger, #ef4444) 12%, transparent);
		color: var(--ui-danger, #ef4444);
	}

	.decision-banner-head {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.decision-reason {
		margin: 0;
		color: var(--ui-ink);
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.reply-composer {
		display: grid;
		gap: 10px;
	}

	.reply-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.reply-hint {
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.reject-form {
		display: grid;
		gap: 12px;
	}
</style>
