<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import Markdown from '#lib/components/Markdown.svelte';
	import { formatAmount, formatDate, SHIP_STATUS, shipStatusBadge, shipStatusLabel } from '#lib/ships.ts';
	import { formatDuration } from '#lib/time.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import DropdownMenu, { type DropdownMenuItem } from '#ui/DropdownMenu.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const project = $derived(data.project);
	const latestStatus = $derived(data.ships[0]?.status ?? null);

	let coverInputEl = $state<HTMLInputElement | undefined>(undefined);
	let uploadingCover = $state(false);
	let todoExpanded = $state(false);
	let journalFormOpen = $state(false);
	let savingJournal = $state(false);
	let journalSectionEl = $state<HTMLElement | undefined>(undefined);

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
		{
			id: 'edit',
			label: 'edit project',
			icon: 'pencil',
			href: `/projects/${project.id}/edit`
		},
		{
			id: 'back',
			label: 'all projects',
			icon: 'arrow-left',
			href: '/projects'
		}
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

		for (const entry of data.journalEntries) {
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

	const hasLeftCard = $derived(Boolean(project.replacesWhat || project.whatGotWorse));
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
		<button
			type="button"
			class="top-cover"
			class:is-uploading={uploadingCover}
			onclick={() => coverInputEl?.click()}
			aria-label={project.coverImage ? 'change cover image' : 'upload cover image'}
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

			<div class="cover-seam">
				<DitherEdge
					side="bottom"
					bgColor="transparent"
					color="var(--ui-bg, #fff5ed)"
					cellSize={5}
					rows={22}
					layers={5}
					seed={77 + project.id}
				/>
			</div>
		</button>
	</form>

	<div class="part header-part">
		{#if form?.coverError}
			<Alert variant="danger">{form.coverError}</Alert>
		{/if}
		<div class="title-row">
			<h1><EmojiText text={project.name} emojis={data.emojis} /></h1>
			<div class="title-actions">
				{#if data.demoUrl}
					<a class="repo-btn" href={data.demoUrl} target="_blank" rel="noopener nofollow">
						<Icon name="external-link" size={16} />
						<span>open demo</span>
					</a>
				{:else if project.kind === 'software'}
					<a class="repo-btn is-missing" href="/projects/{project.id}/edit">
						<Icon name="external-link" size={16} />
						<span>add demo</span>
					</a>
				{/if}
				{#if project.repoUrl}
					<a
						class="repo-btn"
						href={project.repoUrl}
						target="_blank"
						rel="noopener nofollow"
					>
						<Icon name={repoIcon(project.repoUrl)} size={16} />
						<span>open repository</span>
					</a>
				{:else}
					<a class="repo-btn is-missing" href="/projects/{project.id}/edit">
						<Icon name="code" size={16} />
						<span>add repo</span>
					</a>
				{/if}

				<DropdownMenu
					items={menuItems}
					placement="bottom-end"
					size="sm"
					label="project actions"
					onSelect={(item) => {
						if (item.href) void goto(item.href);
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
			{#if project.tier}
				<Badge variant="outline" size="sm">tier {project.tier}</Badge>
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

		{#if project.description}
			<p class="project-desc"><EmojiText text={project.description} emojis={data.emojis} /></p>
		{/if}

		<div class="main-cards-grid" class:is-single={!hasLeftCard}>
			{#if hasLeftCard}
				<div
					class="replaces-card"
					class:is-split={Boolean(project.replacesWhat && project.whatGotWorse)}
				>
					{#if project.replacesWhat}
						<div class="replaces-section">
							<span class="replaces-head">
								<Icon name="repeat" size={16} />
								<span>replaces</span>
							</span>
							<p class="replaces-v">
								<EmojiText text={project.replacesWhat} emojis={data.emojis} />
							</p>
						</div>
					{/if}

					{#if project.replacesWhat && project.whatGotWorse}
						<svg
							class="replaces-divider-svg"
							viewBox="0 0 200 8"
							preserveAspectRatio="none"
							aria-hidden="true"
						>
							<path d="M0 4 C45 2.4 115 5.6 200 4" />
						</svg>
					{/if}

					{#if project.whatGotWorse}
						<div class="replaces-section">
							<div class="section-head-row">
								<span class="replaces-head">
									<Icon name="warning-diamond" size={16} />
									<span>what got worse</span>
								</span>
								{#if project.gotWorseLink}
									<a
										class="source-btn"
										href={project.gotWorseLink}
										target="_blank"
										rel="noopener nofollow"
									>
										<Icon name="link" size={14} />
										<span>source</span>
									</a>
								{/if}
							</div>
							<p class="replaces-v is-body">
								<EmojiText text={project.whatGotWorse} emojis={data.emojis} />
							</p>
						</div>
					{/if}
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
										{#if item === 'a cover image'}
											<button
												type="button"
												class="todo-item-link"
												onclick={() => coverInputEl?.click()}
											>
												<span>add {item}</span>
												<Icon name="image-new" size={14} />
											</button>
										{:else if item === 'a journal entry'}
											<button
												type="button"
												class="todo-item-link"
												onclick={openInlineJournalForm}
											>
												<span>add {item}</span>
												<Icon name="plus" size={14} />
											</button>
										{:else}
											<a class="todo-item-link" href="/projects/{project.id}/edit">
												<span>add {item}</span>
												<Icon name="arrow-right" size={14} />
											</a>
										{/if}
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

	<section class="part journal-part" bind:this={journalSectionEl}>
		<div class="journal-header">
			<h2>activity</h2>
			<Button
				variant={journalFormOpen ? 'outline' : 'primary'}
				size="sm"
				wobble="interact"
				onclick={() => (journalFormOpen = !journalFormOpen)}
			>
				<span class="btn-with-icon">
					<Icon name={journalFormOpen ? 'close' : 'plus'} size={15} />
					<span>{journalFormOpen ? 'close' : 'new entry'}</span>
				</span>
			</Button>
		</div>

		{#if journalFormOpen}
			<div class="inline-composer">
				<Card
					torn
					tornEdges={['top', 'right', 'bottom', 'left']}
					paper
					padding="md"
					seed={project.id + 55}
				>
					<form
						method="POST"
						action="?/addJournalEntry"
						class="journal-form"
						use:enhance={() => {
							savingJournal = true;
							return async ({ result, update }) => {
								savingJournal = false;
								await update();
								if (result.type === 'success') {
									journalFormOpen = false;
								}
							};
						}}
					>
						{#if form?.journalError}
							<Alert variant="danger">{form.journalError}</Alert>
						{/if}

						<label class="j-field">
							<span class="j-label">title</span>
							<Input
								name="title"
								placeholder="wired up the rotary encoder"
								value={form?.journalValues?.title ?? ''}
								required
							/>
						</label>

						<div class="j-row">
							<label class="j-field">
								<span class="j-label">hours logged</span>
								<Input
									name="timeLogged"
									type="number"
									step="0.1"
									min="0.1"
									max="200"
									placeholder="1.5"
									value={form?.journalValues?.timeLogged ?? '1'}
									required
								/>
							</label>

							<label class="j-field">
								<span class="j-label">lapse / media link (optional)</span>
								<Input
									name="lapseUrl"
									type="url"
									placeholder="https://..."
									value={form?.journalValues?.lapseUrl ?? ''}
								/>
							</label>
						</div>

						<label class="j-field">
							<span class="j-label">what did you work on?</span>
							<Textarea
								name="content"
								rows={3}
								placeholder="notes, decisions, or anything you fixed..."
								value={form?.journalValues?.content ?? ''}
								required
							/>
						</label>

						<div class="j-actions">
							<Button variant="outline" size="sm" onclick={() => (journalFormOpen = false)}>
								cancel
							</Button>
							<Button type="submit" variant="primary" size="sm" loading={savingJournal}>
								save entry
							</Button>
						</div>
					</form>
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
						<li class="jt-item">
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
									<div class="entry-head">
										<div class="entry-title-row">
											<h3 class="entry-title">
												<EmojiText text={ev.entry.title} emojis={data.emojis} />
											</h3>
											<div class="entry-meta">
												<Badge variant="outline" size="sm">
													{formatAmount(ev.entry.timeLogged)} h
												</Badge>
												{#if ev.entry.lapseUrl}
													<a
														class="source-btn"
														href={ev.entry.lapseUrl}
														target="_blank"
														rel="noopener nofollow"
													>
														<Icon name="link" size={13} />
														<span>lapse</span>
													</a>
												{/if}
											</div>
										</div>
										<span class="entry-date">{formatDateTime(ev.timestamp)}</span>
									</div>

									<div class="jt-card">
										<Card
											torn
											tornEdges={['top', 'right', 'bottom', 'left']}
											paper
											padding="md"
											seed={ev.entry.id + 100}
										>
											<Markdown source={ev.entry.content} emojis={data.emojis} />
										</Card>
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
</div>

<style>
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

	.top-cover:hover .cover-visual,
	.top-cover:focus-visible .cover-visual,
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
		bottom: -1px;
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

	.journal-form {
		display: grid;
		gap: 14px;
	}

	.j-row {
		display: grid;
		grid-template-columns: 140px minmax(0, 1fr);
		gap: 12px;
	}

	.j-field {
		display: grid;
		gap: 6px;
	}

	.j-label {
		font-family: var(--ui-font-heading);
		font-size: 0.86rem;
		color: var(--ui-muted);
	}

	.j-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 4px;
	}

	@media (max-width: 720px) {
		.main-cards-grid {
			grid-template-columns: 1fr;
		}

		.j-row {
			grid-template-columns: 1fr;
		}
	}
</style>
