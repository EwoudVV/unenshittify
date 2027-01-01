<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { MAX_BOM_ROWS, MAX_PITCH_DEMO, MAX_PITCH_NAME } from '#lib/pitchPlan.ts';
	import { takePitchDraft } from '#lib/pitchDraft.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import { observeSmoothHeight } from '#ui/motion.svelte.ts';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import { onMount, untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let rollOuterEl = $state<HTMLDivElement | undefined>(undefined);
	let rollInnerEl = $state<HTMLDivElement | undefined>(undefined);

	$effect(() => {
		if (!rollOuterEl || !rollInnerEl) return;
		return observeSmoothHeight(rollOuterEl, rollInnerEl, 280);
	});

	let projectName = $state('');
	let kind = $state<'software' | 'hardware'>('software');
	let replacesWhat = $state('');
	let scopeSummary = $state('');
	let hours = $state('');
	let demo = $state('');
	let extraLinks = $state('');

	interface BomDraftRow {
		id: number;
		item: string;
		price: string;
	}
	let bomSeq = $state(1);
	let bomRows = $state<BomDraftRow[]>([]);
	let newBomItem = $state('');
	let newBomPrice = $state('');
	let bomInputError = $state('');
	let newBomItemEl = $state<HTMLInputElement | undefined>(undefined);
	let submitting = $state(false);
	let editingPitchId = $state<number | null>(null);
	let editingStatus = $state<string | null>(null);
	const locked = $derived(Boolean(editingPitchId && data.editPitch?.locked));

	// what they already typed on /projects/new before picking tier 4 there
	onMount(() => {
		if (data.editPitch) return;
		const draft = takePitchDraft();
		if (!draft) return;
		projectName = draft.projectName;
		kind = draft.kind;
		replacesWhat = draft.replacesWhat;
		scopeSummary = draft.scopeSummary;
		extraLinks = draft.extraLinks;
	});

	$effect(() => {
		const ep = data.editPitch;
		if (!ep) {
			editingPitchId = null;
			editingStatus = null;
			return;
		}
		editingStatus = ep.status;
		// only fill the form when a different pitch opens. untracked, or clearing the form would
		// put the old text straight back in as a new pitch
		if (untrack(() => editingPitchId) === ep.id) return;
		editingPitchId = ep.id;
		projectName = ep.projectName;
		kind = ep.kind;
		replacesWhat = ep.replacesWhat;
		scopeSummary = ep.scopeSummary;
		hours = formatHoursWithSuffix(ep.hours);
		demo = ep.demo;
		extraLinks = ep.extraLinks;
		bomRows = ep.bom.map((r, idx) => ({ id: idx + 1, item: r.item, price: r.price }));
		bomSeq = ep.bom.length + 1;
		newBomItem = '';
		newBomPrice = '';
		bomInputError = '';
	});

	const kindTabs: TabItem[] = [
		{ value: 'software', label: 'software', icon: 'code' },
		{ value: 'hardware', label: 'hardware', icon: 'cpu' }
	];

	function parsePrice(raw: string): number {
		return Number.parseFloat(raw.replace(/[$,\s]/g, ''));
	}

	const bomTotal = $derived(
		bomRows.reduce((sum, r) => {
			const n = parsePrice(r.price);
			return sum + (Number.isFinite(n) && n >= 0 ? n : 0);
		}, 0)
	);

	const serializedBom = $derived(
		JSON.stringify(
			bomRows
				.map((r) => ({ item: r.item.trim(), price: parsePrice(r.price) }))
				.filter((r) => r.item && Number.isFinite(r.price) && r.price >= 0)
		)
	);

	const validBomCount = $derived(
		bomRows.filter((r) => {
			const n = parsePrice(r.price);
			return r.item.trim().length > 0 && Number.isFinite(n) && n >= 0;
		}).length
	);

	const hasPendingBomDraft = $derived(
		Boolean(newBomItem.trim() && Number.isFinite(parsePrice(newBomPrice)) && parsePrice(newBomPrice) >= 0)
	);

	const fieldErrors = $derived(
		(form as { fieldErrors?: Record<string, string> } | null)?.fieldErrors ?? {}
	);
	const problem = $derived((form as { problem?: string } | null)?.problem ?? '');
	const submitted = $derived(
		(form as { submitted?: { id: number; projectName: string; threadUrl: string } } | null)
			?.submitted ?? null
	);
	const updated = $derived(
		(
			form as {
				updated?: { id: number; projectName: string; resubmitted: boolean; threadUrl: string };
			} | null
		)?.updated ?? null
	);
	const deleted = $derived(Boolean((form as { deleted?: boolean } | null)?.deleted));

	function sanitizeHoursInput(raw: string): string {
		const cleaned = raw.replace(/[^0-9.]/g, '');
		const dot = cleaned.indexOf('.');
		if (dot === -1) return cleaned;
		return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
	}

	function formatHoursWithSuffix(raw: string): string {
		const num = sanitizeHoursInput(raw).replace(/\.$/, '');
		return num ? `${num}h` : '';
	}

	const normalizedHours = $derived(formatHoursWithSuffix(hours));

	const checklist = $derived([
		{ label: 'project name', done: projectName.trim().length > 0 },
		{ label: 'tier 4 scope (20+ chars)', done: scopeSummary.trim().length >= 20 },
		{ label: 'what it replaces (10+ chars)', done: replacesWhat.trim().length >= 10 },
		{ label: 'estimated hours', done: normalizedHours.length > 0 },
		kind === 'software'
			? { label: 'demo plan', done: demo.trim().length > 0 }
			: { label: 'rough bom', done: validBomCount > 0 || hasPendingBomDraft }
	]);

	function formatUsd(amount: number): string {
		return `$${amount.toFixed(2)}`;
	}

	function formatPriceInput(raw: string): string {
		const n = parsePrice(raw);
		return Number.isFinite(n) && n >= 0 ? n.toFixed(2) : raw;
	}

	function addBomRow() {
		const item = newBomItem.trim();
		const priceNum = parsePrice(newBomPrice);
		if (!item) {
			bomInputError = 'enter a part name.';
			newBomItemEl?.focus();
			return;
		}
		if (!newBomPrice.trim() || !Number.isFinite(priceNum) || priceNum < 0) {
			bomInputError = 'enter a valid price in dollars (e.g. 12.50).';
			return;
		}
		if (bomRows.length >= MAX_BOM_ROWS) {
			bomInputError = `maximum of ${MAX_BOM_ROWS} bom rows.`;
			return;
		}
		bomInputError = '';
		bomRows = [...bomRows, { id: bomSeq++, item, price: priceNum.toFixed(2) }];
		newBomItem = '';
		newBomPrice = '';
		newBomItemEl?.focus();
	}

	function handleDraftKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			addBomRow();
		}
	}

	function removeBomRow(id: number) {
		bomRows = bomRows.filter((r) => r.id !== id);
	}

	function resetForm() {
		editingPitchId = null;
		editingStatus = null;
		projectName = '';
		kind = 'software';
		replacesWhat = '';
		scopeSummary = '';
		hours = '';
		demo = '';
		extraLinks = '';
		bomRows = [];
		newBomItem = '';
		newBomPrice = '';
		bomInputError = '';
	}

	function cancelEdit() {
		resetForm();
		void goto('/projects/pitch');
	}

	function statusBadgeVariant(status: string): 'accent' | 'success' | 'danger' | 'neutral' {
		if (status === 'approved') return 'success';
		if (status === 'rejected') return 'danger';
		return 'accent';
	}
</script>

<svelte:head>
	<title>{editingPitchId ? `edit pitch #${editingPitchId}` : 'tier 4 pitch'} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div bind:this={rollOuterEl} class="ui-theme pitch-roll-wrap">
	<div bind:this={rollInnerEl} class="pitch-root">
	<div class="part header-part">
		<div class="title-row">
			<h1>{editingPitchId ? `edit pitch #${editingPitchId}` : 'tier 4 pitch'}</h1>
			<div class="title-actions">
				{#if editingPitchId}
					<Button type="button" variant="outline" size="sm" onclick={cancelEdit}>
						cancel edit
					</Button>
				{/if}
				<a href="/projects/pitch" class="nav-pill-btn">
					<Icon name="arrow-left" size={14} />
					<span>your pitches</span>
				</a>
			</div>
		</div>

		<p class="page-sub">
			pitch your tier 4 project (7.5 rolls / hr) before starting work. submitting posts your pitch
			card straight to #unenshittify-pitches for review.
		</p>

		<div class="badge-row">
			{#if locked}
				<Badge variant="outline" size="sm">{kind}</Badge>
			{:else}
				<Tabs items={kindTabs} bind:value={kind} size="sm" wobble="interact" />
			{/if}
			<Badge variant="outline" size="sm">tier 4 · 7.5 rolls / hr</Badge>
			{#if editingPitchId && editingStatus}
				<Badge variant={statusBadgeVariant(editingStatus)} size="sm">{editingStatus}</Badge>
			{/if}
		</div>
		{#if fieldErrors.kind}
			<p class="field-err">{fieldErrors.kind}</p>
		{/if}

		{#if submitted}
			<div class="notice-block">
				<Alert variant="success" title="pitch submitted!">
					<p class="alert-copy">
						<strong>{submitted.projectName}</strong> (#{submitted.id}) has been posted to
						#unenshittify-pitches. wait until it's approved before starting work!
					</p>
					<div class="notice-actions">
						<a class="nav-pill-btn" href={submitted.threadUrl} target="_blank" rel="noreferrer">
							<Icon name="external-link" size={14} />
							<span>view thread in slack</span>
						</a>
						<a class="nav-pill-btn" href="/projects/pitch">
							<Icon name="list-box" size={14} />
							<span>view all pitches</span>
						</a>
					</div>
				</Alert>
			</div>
		{/if}

		{#if updated}
			<div class="notice-block">
				<Alert
					variant="success"
					title={updated.resubmitted ? 'pitch resubmitted!' : 'pitch updated!'}
				>
					<p class="alert-copy">
						<strong>{updated.projectName}</strong> (#{updated.id}) has been updated in
						#unenshittify-pitches.
					</p>
					<div class="notice-actions">
						<a class="nav-pill-btn" href={updated.threadUrl} target="_blank" rel="noreferrer">
							<Icon name="external-link" size={14} />
							<span>view thread in slack</span>
						</a>
						<a class="nav-pill-btn" href="/projects/pitch">
							<Icon name="list-box" size={14} />
							<span>view all pitches</span>
						</a>
					</div>
				</Alert>
			</div>
		{/if}

		{#if deleted}
			<div class="notice-block">
				<Alert variant="neutral" title="pitch deleted">
					your pitch has been removed (if reviewers already replied in the thread, the card was
					marked withdrawn).
				</Alert>
			</div>
		{/if}

		{#if !data.slackConfigured && !editingPitchId}
			<div class="notice-block">
				<Alert variant="neutral" title="slack channel not configured">
					this local server doesn't have SLACK_PITCHES_CHANNEL_ID set yet, so submissions won't
					post to slack until it's configured.
				</Alert>
			</div>
		{/if}

		{#if problem}
			<div class="notice-block">
				<Alert variant="danger">{problem}</Alert>
			</div>
		{/if}

		<form
			method="POST"
			action="?/submit"
			class="pitch-form"
			use:enhance={() => {
				if (kind === 'hardware' && newBomItem.trim() && newBomPrice.trim()) {
					const priceNum = parsePrice(newBomPrice);
					if (Number.isFinite(priceNum) && priceNum >= 0 && bomRows.length < MAX_BOM_ROWS) {
						bomRows = [
							...bomRows,
							{ id: bomSeq++, item: newBomItem.trim(), price: priceNum.toFixed(2) }
						];
						newBomItem = '';
						newBomPrice = '';
					}
				}
				submitting = true;
				return async ({ result, update }) => {
					submitting = false;
					if (result.type === 'success') {
						if (editingPitchId) {
							// stay on the saved pitch: the form already shows whats saved
							await update({ reset: false });
							return;
						}
						resetForm();
						await update({ reset: true });
						await invalidateAll();
					} else {
						await update({ reset: false });
					}
				};
			}}
		>
			{#if editingPitchId}
				<input type="hidden" name="editPitchId" value={editingPitchId} />
			{/if}
			<input type="hidden" name="kind" value={kind} />
			<input type="hidden" name="bomJson" value={serializedBom} />
			<input type="hidden" name="hours" value={normalizedHours} />

			<div class="main-grid">
				<div class="details-panel">
					<div class="panel-section">
						<div class="section-head">
							<Icon name="label" size={16} />
							<label for="pitch-name">project name</label>
						</div>
						<Input
							id="pitch-name"
							name="projectName"
							maxlength={MAX_PITCH_NAME}
							required
							readonly={locked}
							hint={locked ? 'this pitch is for a project you already have, so its name and type stay' : ''}
							placeholder="e.g. Pocket Logic Analyzer"
							error={fieldErrors.projectName}
							bind:value={projectName}
						/>
					</div>

					<svg
						class="panel-divider-svg"
						viewBox="0 0 200 8"
						preserveAspectRatio="none"
						aria-hidden="true"
					>
						<path d="M0 4 C45 2.4 115 5.6 200 4" />
					</svg>

					<div class="panel-section">
						<div class="section-head-row">
							<div class="section-head">
								<Icon name="pencil" size={16} />
								<label for="pitch-scope">what you're building &amp; why it's tier 4</label>
							</div>
							<span class="char-meta">{scopeSummary.trim().length} / 1500</span>
						</div>
						<Textarea
							id="pitch-scope"
							name="scopeSummary"
							rows={4}
							maxlength={1500}
							required
							placeholder="core features, architecture, and how it stays unenshittified (no ads/tracking/lock-in, easy data export)."
							error={fieldErrors.scopeSummary}
							bind:value={scopeSummary}
						/>
					</div>

					<svg
						class="panel-divider-svg"
						viewBox="0 0 200 8"
						preserveAspectRatio="none"
						aria-hidden="true"
					>
						<path d="M0 4 C55 5.6 125 2.4 200 4" />
					</svg>

					<div class="panel-section">
						<div class="section-head-row">
							<div class="section-head">
								<Icon name="warning-diamond" size={16} />
								<label for="pitch-replaces">what it replaces &amp; how it got worse</label>
							</div>
							<span class="char-meta">{replacesWhat.trim().length} / 1000</span>
						</div>
						<Textarea
							id="pitch-replaces"
							name="replacesWhat"
							rows={3}
							maxlength={1000}
							required
							placeholder="name the app or product and explain its ads, tracking, paywalls, or lock-in."
							error={fieldErrors.replacesWhat}
							bind:value={replacesWhat}
						/>
					</div>
				</div>

				<div class="side-panel">
					<Card paper seed={12} padding="md" wobble="always">
						<div class="submit-card">
							<div class="side-field">
								<div class="section-head">
									<Icon name="clock" size={15} />
									<label for="pitch-hours">estimated hours</label>
								</div>
								<Input
									id="pitch-hours"
									inputmode="decimal"
									maxlength={12}
									required
									placeholder="e.g. 60"
									error={fieldErrors.hours}
									value={hours}
									onfocus={() => {
										hours = sanitizeHoursInput(hours);
									}}
									oninput={(e) => {
										const cleaned = sanitizeHoursInput(e.currentTarget.value);
										hours = cleaned;
										if (e.currentTarget.value !== cleaned) {
											e.currentTarget.value = cleaned;
										}
									}}
									onblur={() => {
										hours = formatHoursWithSuffix(hours);
									}}
								/>
							</div>

							<div class="side-field">
								<div class="section-head">
									<Icon name="link" size={15} />
									<label for="pitch-links">extra links &amp; notes (optional)</label>
								</div>
								<Textarea
									id="pitch-links"
									name="extraLinks"
									rows={3}
									maxlength={500}
									placeholder="repo, mockups, article showing what got worse, or anything else."
									error={fieldErrors.extraLinks}
									bind:value={extraLinks}
								/>
							</div>

							<ul class="status-list">
								{#each checklist as item (item.label)}
									<li class:is-done={item.done}>
										<Icon name={item.done ? 'check' : 'pencil'} size={14} />
										<span>{item.label}</span>
									</li>
								{/each}
							</ul>

							<div class="submit-card-actions">
								<Button
									type="submit"
									variant="primary"
									wobble="interact"
									loading={submitting}
								>
									<Icon name="mail" size={15} />
									<span>
										{#if submitting}
											{editingPitchId ? 'saving...' : 'submitting...'}
										{:else if editingPitchId}
											{editingStatus === 'rejected' ? 'save & resubmit' : 'save changes'}
										{:else}
											submit pitch
										{/if}
									</span>
								</Button>
								<p class="submit-note">
									{#if editingPitchId}
										updates your card in #unenshittify-pitches and bumps it to the top of review.
									{:else}
										posts to #unenshittify-pitches with your slack profile.
									{/if}
								</p>
							</div>
						</div>
					</Card>
				</div>
			</div>

			<div class="kind-panel">
				{#if kind === 'software'}
					<div class="panel-section">
						<div class="section-head">
							<Icon name="code" size={16} />
							<label for="pitch-demo">how will you demo it?</label>
						</div>
						<Textarea
							id="pitch-demo"
							name="demo"
							rows={3}
							maxlength={MAX_PITCH_DEMO}
							required
							placeholder="e.g. public hosted link on Nest, GitHub release binary, CLI package, Chrome/Firefox store..."
							error={fieldErrors.demo}
							bind:value={demo}
						/>
					</div>
				{:else}
					<div class="panel-section">
						<div class="section-head-row">
							<div class="section-head">
								<Icon name="list-box" size={16} />
								<span>rough bom</span>
							</div>
							<span class="char-meta">
								{bomRows.length} {bomRows.length === 1 ? 'item' : 'items'}
							</span>
						</div>

						<div class="bom-editor">
							<div class="bom-table-wrap">
								<table class="bom-table">
									<thead>
										<tr>
											<th class="col-item">item</th>
											<th class="col-price">est. cost</th>
											<th class="col-act"><span class="sr-only">actions</span></th>
										</tr>
									</thead>
									<tbody>
										{#each bomRows as row (row.id)}
											<tr class="bom-data-row">
												<td class="col-item">
													<input
														type="text"
														class="bom-cell-input"
														maxlength={80}
														aria-label="BOM item name"
														bind:value={row.item}
													/>
												</td>
												<td class="col-price">
													<div class="bom-price-cell">
														<span class="bom-dollar" aria-hidden="true">$</span>
														<input
															type="text"
															inputmode="decimal"
															class="bom-cell-input is-num"
															aria-label="BOM item price in dollars"
															bind:value={row.price}
															onblur={() => {
																row.price = formatPriceInput(row.price);
															}}
														/>
													</div>
												</td>
												<td class="col-act">
													<button
														type="button"
														class="bom-del-btn"
														aria-label="Remove {row.item}"
														title="Remove row"
														onclick={() => removeBomRow(row.id)}
													>
														<Icon name="close" size={14} />
													</button>
												</td>
											</tr>
										{/each}

										<tr class="bom-draft-row">
											<td class="col-item">
												<input
													bind:this={newBomItemEl}
													type="text"
													class="bom-draft-input"
													maxlength={80}
													placeholder="add part (e.g. iCE40UP5K FPGA)"
													aria-label="New BOM item name"
													bind:value={newBomItem}
													onkeydown={handleDraftKeydown}
												/>
											</td>
											<td class="col-price">
												<div class="bom-draft-price">
													<span class="bom-dollar" aria-hidden="true">$</span>
													<input
														type="text"
														inputmode="decimal"
														class="bom-draft-input is-num"
														placeholder="0.00"
														aria-label="New BOM item price in dollars"
														bind:value={newBomPrice}
														onkeydown={handleDraftKeydown}
													/>
												</div>
											</td>
											<td class="col-act">
												<button type="button" class="bom-add-btn" onclick={addBomRow}>
													<Icon name="plus" size={13} />
													<span>add</span>
												</button>
											</td>
										</tr>
									</tbody>
									<tfoot>
										<tr>
											<td class="col-item">
												total
												<span class="bom-total-meta">
													({bomRows.length} {bomRows.length === 1 ? 'item' : 'items'})
												</span>
											</td>
											<td class="col-price bom-total-val">{formatUsd(bomTotal)}</td>
											<td class="col-act"></td>
										</tr>
									</tfoot>
								</table>
							</div>

							{#if bomInputError}
								<p class="field-err">{bomInputError}</p>
							{:else}
								<p class="field-hint">press Enter to add · click any cell to edit</p>
							{/if}
							{#if fieldErrors.bom}
								<p class="field-err">{fieldErrors.bom}</p>
							{/if}
						</div>
					</div>
				{/if}
			</div>
		</form>
	</div>
	</div>
</div>

<style>
	.pitch-root {
		font-family: var(--ui-font-body);
		color: var(--ui-ink);
	}

	.header-part {
		display: flex;
		flex-direction: column;
		gap: 14px;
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
		font-family: var(--ui-font-heading);
		font-weight: var(--ui-heading-weight, normal);
		overflow-wrap: anywhere;
	}

	.title-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		flex: none;
	}

	.nav-pill-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 11px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.85rem;
		line-height: 1.2;
		text-decoration: none;
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.nav-pill-btn:hover {
		background: var(--ui-surface-muted, #f1e6dc);
		transform: translateY(-1px);
	}

	.page-sub {
		margin: 0;
		font-family: var(--ui-font-body);
		font-size: 1rem;
		line-height: 1.5;
		color: var(--ui-muted);
		max-width: 66ch;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.notice-block {
		margin-top: 2px;
	}

	.alert-copy {
		margin: 0;
		font-family: var(--ui-font-body);
	}

	.notice-actions {
		margin-top: 10px;
	}

	.pitch-form {
		display: flex;
		flex-direction: column;
		gap: 18px;
		margin-top: 4px;
	}

	/* Matches /projects/new .main-cards-grid */
	.main-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.9fr);
		gap: 20px;
		align-items: stretch;
	}

	.details-panel,
	.kind-panel {
		width: 100%;
		border-radius: 8px;
		background: var(--ui-surface-muted, #f1e6dc);
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	.details-panel {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	.panel-section {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 15px 18px;
	}

	.panel-divider-svg {
		display: block;
		width: 100%;
		height: 8px;
		overflow: visible;
	}

	.panel-divider-svg path {
		fill: none;
		stroke: var(--ui-border-soft, #d5c6bd);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.section-head-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.section-head {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-family: var(--ui-font-heading);
		font-size: 0.95rem;
		color: var(--ui-muted);
	}

	.section-head label {
		cursor: pointer;
	}

	.char-meta,
	.field-hint {
		margin: 0;
		font-family: var(--ui-font-body);
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.field-err {
		margin: 0;
		font-family: var(--ui-font-body);
		font-size: 0.84rem;
		color: var(--ui-danger, #c62828);
	}

	.side-panel {
		display: flex;
		flex-direction: column;
	}

	.side-panel :global(.ui-card-wrap),
	.side-panel :global(.ui-card) {
		height: 100%;
	}

	.submit-card {
		display: flex;
		flex-direction: column;
		gap: 14px;
		height: 100%;
	}

	.side-field {
		display: grid;
		gap: 6px;
	}

	.status-list {
		list-style: none;
		margin: 2px 0 0;
		padding: 0;
		display: grid;
		gap: 6px;
		font-family: var(--ui-font-body);
		font-size: 0.86rem;
		color: var(--ui-muted);
	}

	.status-list li {
		display: flex;
		align-items: center;
		gap: 7px;
	}

	.status-list li.is-done {
		color: var(--ui-ink);
	}

	.submit-card-actions {
		margin-top: auto;
		display: grid;
		gap: 8px;
		padding-top: 4px;
	}

	.submit-note {
		margin: 0;
		font-family: var(--ui-font-body);
		font-size: 0.78rem;
		line-height: 1.4;
		color: var(--ui-muted);
	}

	/* Ledger-style inline Rough BOM table (same interaction & geometry, native pixel fonts) */
	.bom-editor {
		display: grid;
		gap: 8px;
	}

	.bom-table-wrap {
		overflow-x: auto;
	}

	.bom-table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
		font-family: var(--ui-font-body);
		font-size: 0.94rem;
	}

	.bom-table th,
	.bom-table td {
		padding: 0;
		border-bottom: 1px dashed var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 28%, transparent));
		vertical-align: middle;
	}

	.bom-table thead th {
		padding: 4px 11px 8px;
		font-family: var(--ui-font-heading);
		font-size: 0.84rem;
		font-weight: var(--ui-heading-weight, normal);
		color: var(--ui-muted);
		border-bottom: 2px solid var(--ui-border);
	}

	.bom-table .col-item {
		text-align: left;
	}

	.bom-table .col-price {
		width: 132px;
		text-align: right;
		font-family: var(--ui-font-body);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.bom-table .col-act {
		width: 78px;
		text-align: right;
		padding-right: 4px;
	}

	.bom-data-row td {
		height: 40px;
	}

	.bom-cell-input {
		width: 100%;
		height: 32px;
		min-width: 0;
		padding: 0 10px;
		border: 1px solid transparent;
		border-radius: 6px;
		background: transparent;
		color: var(--ui-ink);
		font-family: var(--ui-font-body);
		font-size: 0.94rem;
		box-sizing: border-box;
		transition:
			border-color 0.12s ease,
			background-color 0.12s ease;
	}

	.bom-cell-input:hover {
		border-color: var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 35%, transparent));
	}

	.bom-cell-input:focus {
		border-color: var(--ui-border);
		background: var(--ui-surface, #ffffff);
		outline: none;
	}

	.bom-price-cell,
	.bom-draft-price {
		display: flex;
		align-items: center;
		margin-left: 8px;
		padding-right: 10px;
		padding-left: 8px;
		border: 1px solid transparent;
		box-sizing: border-box;
	}

	.bom-price-cell .bom-cell-input.is-num,
	.bom-draft-price .bom-draft-input.is-num {
		flex: 1 1 auto;
		min-width: 0;
		padding: 0 0 0 4px;
		border: 0;
		text-align: right;
		font-family: var(--ui-font-body);
		font-variant-numeric: tabular-nums;
	}

	.bom-price-cell .bom-cell-input.is-num:hover,
	.bom-price-cell .bom-cell-input.is-num:focus {
		border: 0;
		background: transparent;
	}

	.bom-price-cell {
		border-radius: 6px;
		transition:
			border-color 0.12s ease,
			background-color 0.12s ease;
	}

	.bom-price-cell:hover {
		border-color: var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 35%, transparent));
	}

	.bom-price-cell:focus-within {
		border-color: var(--ui-border);
		background: var(--ui-surface, #ffffff);
	}

	.bom-dollar {
		flex: 0 0 auto;
		font-family: var(--ui-font-body);
		font-size: 0.9rem;
		color: var(--ui-muted);
		user-select: none;
	}

	.bom-del-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border-radius: 6px;
		border: 1px solid transparent;
		background: transparent;
		color: var(--ui-muted);
		opacity: 0.7;
		cursor: pointer;
		transition:
			opacity 0.12s ease,
			color 0.12s ease,
			border-color 0.12s ease;
	}

	.bom-data-row:hover .bom-del-btn,
	.bom-del-btn:focus-visible {
		opacity: 1;
	}

	.bom-del-btn:hover {
		color: var(--ui-danger, #c62828);
		border-color: color-mix(in srgb, var(--ui-danger, #c62828) 45%, transparent);
	}

	.bom-draft-row td {
		padding: 7px 0;
		border-bottom: 0;
	}

	.bom-draft-input {
		width: 100%;
		height: 36px;
		min-width: 0;
		padding: 0 10px;
		border: 1.5px dashed var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 45%, transparent));
		border-radius: 7px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		font-family: var(--ui-font-body);
		font-size: 0.94rem;
		box-sizing: border-box;
		transition:
			border-color 0.12s ease,
			border-style 0.12s ease;
	}

	.bom-draft-input::placeholder {
		color: var(--ui-muted);
	}

	.bom-draft-input:focus {
		border-style: solid;
		border-color: var(--ui-border);
		outline: none;
	}

	.bom-draft-price {
		height: 36px;
		margin-left: 8px;
		border: 1.5px dashed var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 45%, transparent));
		border-radius: 7px;
		background: var(--ui-surface, #ffffff);
		transition: border-color 0.12s ease;
	}

	.bom-draft-price:focus-within {
		border-style: solid;
		border-color: var(--ui-border);
	}

	.bom-draft-price .bom-draft-input {
		height: 100%;
		border: 0;
		background: transparent;
		border-radius: 0;
	}

	.bom-draft-price .bom-draft-input:focus {
		border: 0;
	}

	.bom-add-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		width: 66px;
		height: 36px;
		border-radius: 7px;
		border: var(--ui-border-width, 2px) solid var(--ui-border);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
		font-size: 0.85rem;
		cursor: pointer;
		box-sizing: border-box;
		transition:
			background-color 0.12s ease,
			transform 0.1s ease;
	}

	.bom-add-btn:hover {
		background: var(--ui-surface-hover);
	}

	.bom-add-btn:active {
		transform: translateY(1px);
	}

	.bom-table tfoot td {
		padding: 11px 11px 4px;
		border-top: 2px solid var(--ui-border);
		border-bottom: 0;
		font-family: var(--ui-font-heading);
		font-size: 0.96rem;
		color: var(--ui-ink);
	}

	.bom-total-meta {
		font-family: var(--ui-font-body);
		font-size: 0.82rem;
		color: var(--ui-muted);
		margin-left: 4px;
	}

	.bom-total-val {
		font-family: var(--ui-font-body);
		font-variant-numeric: tabular-nums;
	}

	/* Your pitches section */
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		border: 0;
	}

	@media (max-width: 760px) {
		.main-grid {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 520px) {
		.bom-table .col-price {
			width: 104px;
		}
		.bom-table .col-act {
			width: 64px;
		}
		.bom-add-btn {
			width: 56px;
		}
	}
</style>
