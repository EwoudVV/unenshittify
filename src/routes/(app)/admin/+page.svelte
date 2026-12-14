<script lang="ts">
	import { goto } from '$app/navigation';
	import { openAdminSearch } from '#lib/adminSearchModal.svelte.ts';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { formatDate, shipStatusBadge, shipStatusLabel } from '#lib/ships.ts';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Icon from '#ui/Icon.svelte';
	import Progress from '#ui/Progress.svelte';
	import Separator from '#ui/Separator.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import Timeline, { type TimelineItem } from '#ui/Timeline.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';
	import DonutChart, { type DonutSegment } from './DonutChart.svelte';

	let { data }: PageProps = $props();

	let activeTab = $state('summary');

	const sectionTabs = $derived<TabItem[]>([
		{ value: 'summary', label: 'summary' },
		{ value: 'makers', label: 'makers' },
		{ value: 'projects', label: 'projects' },
		...(data.log ? [{ value: 'activity', label: 'activity' }] : [])
	]);

	const totalApproved = $derived(data.stats.approvedShips + data.stats.approvedCutShips);
	const totalReviewed = $derived(
		totalApproved + data.stats.sentBackShips + data.stats.rejectedShips
	);

	const reviewSegments = $derived<DonutSegment[]>([
		{ label: 'approved', value: totalApproved, color: 'var(--ui-success, #1b873f)' },
		{ label: 'sent back', value: data.stats.sentBackShips, color: '#e59a1a' },
		{ label: 'rejected', value: data.stats.rejectedShips, color: 'var(--ui-danger, #c62828)' },
		{ label: 'pending', value: data.stats.pendingShips, color: 'var(--ui-accent, #ffbfea)' }
	]);

	const projectSegments = $derived<DonutSegment[]>([
		{ label: 'software', value: data.stats.softwareProjects, color: 'var(--ui-accent, #ffbfea)' },
		{ label: 'hardware', value: data.stats.hardwareProjects, color: 'var(--ui-success, #1b873f)' },
		{ label: 'hidden', value: data.stats.hiddenProjects, color: 'var(--ui-danger, #c62828)' }
	]);

	const attentionItems = $derived([
		...(data.quickCheck
			? [
					{
						href: '/review',
						count: data.stats.pendingShips,
						label: 'ships awaiting review',
						icon: 'check-double' as const
					}
				]
			: []),
		...(data.fulfillment
			? [
					{
						href: '/fulfillment',
						count: data.stats.pendingOrders,
						label: 'orders to fulfil',
						icon: 'shopping-cart' as const
					}
				]
			: []),
		...(data.quickCheck
			? [
					{
						href: '/review',
						count: data.stats.openTickets,
						label: 'open help tickets',
						icon: 'message' as const
					},
					{
						href: '/review',
						count: data.stats.secondLookShips,
						label: 'second-look flags',
						icon: 'flag' as const
					}
				]
			: [])
	]);

	const timelineItems = $derived<TimelineItem[]>(
		data.recentLogs.map((ev) => ({
			id: String(ev.id),
			title: ev.action,
			description: `${ev.targetType} #${ev.targetId}${ev.projectId ? ` · project #${ev.projectId}` : ''}`,
			date: formatDate(ev.createdAt),
			status: ev.action.includes('reject') || ev.action.includes('hide') ? 'danger' : 'active'
		}))
	);
</script>

<svelte:head>
	<title>admin · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="title-search-row">
			<div class="headline">
				<h1>admin</h1>
				<p class="lede">welcome back, {data.userName}.</p>
			</div>

			<div class="header-right">
				<button
					type="button"
					class="search-bar-trigger"
					onclick={openAdminSearch}
					aria-label="search admin (Ctrl K)"
				>
					<span class="search-left">
						<Icon name="search" size={15} />
						<span class="search-placeholder">search projects, makers, or jump...</span>
					</span>
					<kbd class="kbd">Ctrl K</kbd>
				</button>

				<div class="tabs-row">
					<Tabs bind:value={activeTab} items={sectionTabs} size="sm" wobble="interact" />
				</div>
			</div>
		</div>
	</div>

	<hr class="perf" />

	{#if activeTab === 'summary'}
		<!-- Needs attention + Site totals side-by-side -->
		<section class="part">
			<div class="top-overview">
				{#if attentionItems.length > 0}
					<div class="overview-col">
						<h2>needs attention</h2>
						<div class="attn-grid">
							{#each attentionItems as item, idx (item.label)}
								<a class="attn-link" href={item.href}>
									<Card
										paper
										variant="default"
										padding="sm"
										seed={400 + idx}
										wobble="interact"
									>
										<div class="stat-card-row">
											<span class="icon-chip" aria-hidden="true">
												<Icon name={item.icon} size={17} />
											</span>
											<div class="stat-copy">
												<div class="stat-num-row">
													<strong class="stat-num">{item.count.toLocaleString()}</strong>
													<span class="attn-arrow" aria-hidden="true">→</span>
												</div>
												<span class="stat-lbl">{item.label}</span>
											</div>
										</div>
									</Card>
								</a>
							{/each}
						</div>
					</div>

					<div class="v-sep" aria-hidden="true">
						<Separator orientation="vertical" variant="perforated" decorative />
					</div>
				{/if}

				<div class="overview-col">
					<h2>site totals</h2>
					<div class="totals-grid">
						{#each [
							{ label: 'makers', value: data.stats.users, icon: 'users-sharp' as const, seed: 421 },
							{ label: 'rsvps', value: data.stats.rsvps, icon: 'mail-open' as const, seed: 422 },
							{ label: 'projects', value: data.stats.projects, icon: 'folder-sharp' as const, seed: 423 },
							{ label: 'rolls paid', value: data.stats.rollsPaid, icon: 'coins' as const, seed: 424 }
						] as tot (tot.label)}
							<Card paper variant="default" padding="sm" seed={tot.seed}>
								<div class="stat-card-row">
									<span class="icon-chip muted" aria-hidden="true">
										<Icon name={tot.icon} size={17} />
									</span>
									<div class="stat-copy">
										<strong class="stat-num">{tot.value.toLocaleString()}</strong>
										<span class="stat-lbl">{tot.label}</span>
									</div>
								</div>
							</Card>
						{/each}
					</div>
				</div>
			</div>
		</section>

		<hr class="perf" />

		<!-- Smooth Donut Charts + RSVP Goal -->
		<section class="part">
			<div class="donuts-2">
				<div class="donut-block">
					<div class="block-title">
						<h2>reviewer activity</h2>
						<span class="sub">{totalReviewed} reviewed · {data.stats.reviewedToday} today</span>
					</div>
					<DonutChart
						segments={reviewSegments}
						total={data.stats.ships}
						centerLabel="ships"
						size={132}
						thickness={20}
					/>
				</div>

				<div class="v-sep" aria-hidden="true">
					<Separator orientation="vertical" variant="perforated" decorative />
				</div>

				<div class="donut-block">
					<div class="block-title">
						<h2>projects</h2>
						<span class="sub">
							{data.stats.softwareProjects} software · {data.stats.hardwareProjects} hardware · {data.stats.yswsUsers} ysws makers
						</span>
					</div>
					<DonutChart
						segments={projectSegments}
						total={data.stats.projects}
						centerLabel="projects"
						size={132}
						thickness={20}
					/>
				</div>
			</div>

			<div class="goal-wrap">
				<Progress
					label={`rsvp goal (${data.stats.rsvps} / 250)`}
					value={Math.min(250, data.stats.rsvps)}
					max={250}
					thickness="sm"
					tone="accent"
				/>
			</div>
		</section>

		<hr class="perf" />

		<!-- Latest projects -->
		<section class="part">
			<div class="section-head">
				<h2>latest projects</h2>
				<a href="/admin/search?type=projects">browse all →</a>
			</div>

			{#if data.recentProjects.length === 0}
				<p class="sub">no projects yet.</p>
			{:else}
				<ol class="open-list">
					{#each data.recentProjects.slice(0, 6) as project (project.id)}
						<li>
							<div class="ol-main">
								{#if data.quickCheck}
									<a href="/admin/projects/{project.id}">
										<strong><EmojiText text={project.name} emojis={data.emojis} /></strong>
									</a>
								{:else}
									<strong><EmojiText text={project.name} emojis={data.emojis} /></strong>
								{/if}
								<span class="sub">by {project.makerName}</span>
							</div>
							<div class="ol-meta">
								<Badge size="sm" variant="outline">{project.kind}</Badge>
								{#if project.tier}
									<Badge size="sm" variant="outline">tier {project.tier}</Badge>
								{/if}
								{#if project.latestShipStatus}
									<Badge size="sm" variant={shipStatusBadge(project.latestShipStatus)}>
										{shipStatusLabel(project.latestShipStatus)}
									</Badge>
								{:else}
									<Badge size="sm" variant="neutral">draft</Badge>
								{/if}
								<span class="sub">{formatDate(project.updatedAt)}</span>
							</div>
						</li>
					{/each}
				</ol>
			{/if}
		</section>
	{:else}
		<section class="part">
			{#if activeTab === 'makers'}
				<Card paper seed={41} padding="md" title="recent makers">
					<div class="table-wrap">
						<table class="data-table">
							<thead>
								<tr>
									<th>maker</th>
									<th>roles</th>
									<th>verified</th>
									<th class="num">projects</th>
									<th>joined</th>
								</tr>
							</thead>
							<tbody>
								{#each data.recentUsers as maker (maker.id)}
									<tr>
										<td>
											<strong>{maker.name}</strong>
											{#if maker.slackUsername}
												<span class="sub">@{maker.slackUsername}</span>
											{/if}
										</td>
										<td>
											<div class="badges">
												{#if maker.roles.length > 0}
													{#each maker.roles as role (role)}
														<Badge size="sm" variant={role === 'admin' ? 'accent' : 'outline'}>
															{role}
														</Badge>
													{/each}
												{:else}
													<span class="sub">maker</span>
												{/if}
											</div>
										</td>
										<td>
											<Badge size="sm" variant={maker.yswsEligible ? 'accent' : 'outline'}>
												{maker.verificationStatus ?? 'unknown'}
											</Badge>
										</td>
										<td class="num">{maker.projectCount}</td>
										<td>{formatDate(maker.createdAt)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					{#snippet footer()}
						<Button
							onclick={() => void goto('/admin/search?type=users')}
							variant="outline"
							size="sm"
							wobble="interact"
						>
							open full maker search →
						</Button>
					{/snippet}
				</Card>
			{:else if activeTab === 'projects'}
				<Card paper seed={42} padding="md" title="recent projects">
					<div class="table-wrap">
						<table class="data-table">
							<thead>
								<tr>
									<th>project</th>
									<th>owner</th>
									<th>kind</th>
									<th>latest ship</th>
									<th>updated</th>
								</tr>
							</thead>
							<tbody>
								{#each data.recentProjects as project (project.id)}
									<tr>
										<td>
											{#if data.quickCheck}
												<a href="/admin/projects/{project.id}">
													<strong><EmojiText text={project.name} emojis={data.emojis} /></strong>
												</a>
											{:else}
												<strong><EmojiText text={project.name} emojis={data.emojis} /></strong>
											{/if}
										</td>
										<td>{project.makerName}</td>
										<td>
											<Badge size="sm" variant="outline">{project.kind}</Badge>
											{#if project.tier}
												<Badge size="sm" variant="outline">t{project.tier}</Badge>
											{/if}
										</td>
										<td>
											{#if project.latestShipStatus}
												<Badge size="sm" variant={shipStatusBadge(project.latestShipStatus)}>
													{shipStatusLabel(project.latestShipStatus)}
												</Badge>
											{:else}
												<span class="sub">draft</span>
											{/if}
										</td>
										<td>{formatDate(project.updatedAt)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					{#snippet footer()}
						<Button
							onclick={() => void goto('/admin/search?type=projects')}
							variant="outline"
							size="sm"
							wobble="interact"
						>
							open full project search →
						</Button>
					{/snippet}
				</Card>
			{:else if activeTab === 'activity'}
				<Card paper seed={43} padding="md" title="recent audit log">
					{#if timelineItems.length === 0}
						<p class="sub">no audit events recorded yet.</p>
					{:else}
						<Timeline compact items={timelineItems} />
					{/if}
					{#snippet footer()}
						<Button
							onclick={() => void goto('/admin/log')}
							variant="outline"
							size="sm"
							wobble="interact"
						>
							open full audit log →
						</Button>
					{/snippet}
				</Card>
			{/if}
		</section>
	{/if}
</div>

<style>
	.header-part {
		display: grid;
		gap: 18px;
		padding-bottom: 22px !important;
	}

	.title-search-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 16px 24px;
	}

	.header-right {
		display: grid;
		gap: 10px;
		justify-items: end;
		width: min(440px, 100%);
	}

	.headline h1 {
		margin: 0;
	}

	.lede {
		margin: 6px 0 0;
		color: var(--ui-muted);
	}

	.search-bar-trigger {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		width: 100%;
		padding: 9px 14px;
		border-radius: var(--ui-radius, 10px);
		border: 2px solid var(--ui-border);
		background: var(--ui-surface);
		color: var(--ui-muted);
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.9rem;
		cursor: pointer;
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.search-bar-trigger:hover {
		background: var(--ui-surface-hover);
		color: var(--ui-ink);
	}

	.search-left {
		display: inline-flex;
		align-items: center;
		gap: 9px;
		min-width: 0;
	}

	.search-placeholder {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.kbd {
		font-family: var(--ui-font-mono);
		font-size: 0.72rem;
		padding: 2px 6px;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border);
		background: var(--ui-surface-muted);
		color: var(--ui-ink);
		flex-shrink: 0;
	}

	.tabs-row {
		display: flex;
		align-items: center;
	}

	.top-overview {
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) auto minmax(0, 1fr);
		gap: 20px;
		align-items: stretch;
	}

	.v-sep {
		display: flex;
		align-items: stretch;
		opacity: 0.7;
	}

	.overview-col {
		display: grid;
		gap: 12px;
	}

	.overview-col h2,
	.block-title h2,
	.section-head h2 {
		margin: 0;
		font-size: 1.4rem;
	}

	.attn-grid,
	.totals-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}

	.attn-link {
		display: block;
		text-decoration: none;
		color: inherit;
		border-radius: var(--ui-radius, 10px);
		transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.attn-link:hover {
		background: none;
		transform: translateY(-2px);
	}

	.attn-link:hover :global(.ui-card) {
		--fill: var(--ui-surface-hover);
	}

	.stat-card-row {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}

	.icon-chip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: 9px;
		border: 1.5px solid var(--ui-border);
		background: var(--ui-surface-muted);
		color: var(--ui-ink);
	}

	.icon-chip.muted {
		background: var(--ui-surface-muted);
		color: var(--ui-muted);
	}

	.stat-copy {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}

	.stat-num-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.stat-num {
		display: block;
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: 1.5rem;
		line-height: 1.05;
		font-variant-numeric: tabular-nums;
	}

	.attn-arrow {
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: 0.95rem;
		color: var(--ui-muted);
		opacity: 0;
		transform: translateX(-3px);
		transition:
			opacity 0.15s ease,
			transform 0.15s ease;
	}

	.attn-link:hover .attn-arrow {
		opacity: 1;
		transform: translateX(0);
	}

	.stat-lbl {
		display: block;
		font-size: 0.8rem;
		color: var(--ui-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.donuts-2 {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		gap: 22px;
		align-items: stretch;
	}

	.donut-block {
		display: grid;
		gap: 14px;
		align-content: start;
	}

	.block-title {
		display: grid;
		gap: 2px;
	}

	.goal-wrap {
		margin-top: 22px;
	}

	.section-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 12px;
	}

	.open-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
	}

	.open-list li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
		padding: 10px 2px;
		border-bottom: 1px dashed var(--ui-border-soft);
	}

	.open-list li:last-child {
		border-bottom: none;
	}

	.ol-main,
	.ol-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 8px;
	}

	.table-wrap {
		overflow-x: auto;
	}

	.data-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.88rem;
	}

	.data-table th,
	.data-table td {
		padding: 8px;
		text-align: left;
		border-bottom: 1px solid var(--ui-border-soft);
	}

	.data-table th {
		color: var(--ui-muted);
		font-size: 0.78rem;
		background: var(--ui-surface-muted);
	}

	.num {
		text-align: right !important;
		font-variant-numeric: tabular-nums;
	}

	.sub {
		color: var(--ui-muted);
		font-size: 0.82rem;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}

	@media (max-width: 820px) {
		.top-overview,
		.donuts-2 {
			grid-template-columns: 1fr;
		}

		.v-sep {
			display: none;
		}
	}

	@media (max-width: 480px) {
		.attn-grid,
		.totals-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
