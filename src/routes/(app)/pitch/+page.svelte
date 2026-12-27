<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { waitedText } from '#lib/review.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Separator from '#ui/Separator.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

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

	const fieldErrors = $derived(
		((form as { fieldErrors?: Record<string, string> } | null)?.fieldErrors ?? {})
	);
	const problem = $derived((form as { problem?: string } | null)?.problem ?? '');
	const submitted = $derived(
		(form as { submitted?: { id: number; projectName: string; threadUrl: string } } | null)
			?.submitted ?? null
	);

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
		if (bomRows.length >= 35) {
			bomInputError = 'maximum of 35 bom rows.';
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

	function statusBadgeVariant(status: string): 'accent' | 'success' | 'danger' | 'neutral' {
		if (status === 'approved') return 'success';
		if (status === 'rejected') return 'danger';
		return 'accent';
	}
</script>

<svelte:head>
	<title>tier 4 pitch · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="pitch-page ui-theme">
	<div class="part">
		<div class="page-head">
			<h1>tier 4 pitch</h1>
			<p class="lede">
				pitch your tier 4 project (7.5 rolls / hr) before starting work. submitting posts your pitch
				card straight to <code>#unenshittify-pitches</code> for review.
			</p>
		</div>

		{#if submitted}
			<div class="submitted-wrap">
				<Alert variant="success" title="pitch submitted!">
					<p>
						<strong>{submitted.projectName}</strong> (#{submitted.id}) has been posted to
						<code>#unenshittify-pitches</code>. wait until it's approved before starting work!
					</p>
					<div class="submitted-actions">
						<a class="slack-link-btn" href={submitted.threadUrl} target="_blank" rel="noreferrer">
							<Icon name="external-link" size={13} />
							<span>view thread in slack</span>
						</a>
					</div>
				</Alert>
			</div>
		{/if}

		{#if !data.slackConfigured}
			<div class="notice-wrap">
				<Alert variant="neutral" title="slack channel not configured">
					this local server doesn't have <code>SLACK_PITCHES_CHANNEL_ID</code> set yet, so
					submissions won't post to slack until it's configured.
				</Alert>
			</div>
		{/if}

		{#if problem}
			<div class="notice-wrap">
				<Alert variant="danger">{problem}</Alert>
			</div>
		{/if}

		<form
			method="POST"
			class="pitch-form"
			use:enhance={() => {
				// Auto-include any pending row typed into the BOM add row before submit
				if (kind === 'hardware' && newBomItem.trim() && newBomPrice.trim()) {
					const priceNum = parsePrice(newBomPrice);
					if (Number.isFinite(priceNum) && priceNum >= 0 && bomRows.length < 35) {
						bomRows = [
							...bomRows,
							{ id: bomSeq++, item: newBomItem.trim(), price: priceNum.toFixed(2).replace(/\.00$/, '') }
						];
						newBomItem = '';
						newBomPrice = '';
					}
				}
				submitting = true;
				return async ({ result, update }) => {
					submitting = false;
					if (result.type === 'success') {
						resetForm();
						await update({ reset: true });
						await invalidateAll();
					} else {
						await update({ reset: false });
					}
				};
			}}
		>
			<input type="hidden" name="kind" value={kind} />
			<input type="hidden" name="bomJson" value={serializedBom} />

			<Card paper variant="default" padding="md" seed={111}>
				{#snippet header()}
					<h2 class="card-head-title">
						<Icon name="lightbulb" size={16} />
						<span>basics</span>
					</h2>
				{/snippet}
				<div class="card-fields">
					<div class="field-group">
						<label class="field-label" for="pitch-name">project name</label>
						<Input
							id="pitch-name"
							name="projectName"
							maxlength={120}
							required
							placeholder="e.g. Pocket Logic Analyzer"
							error={fieldErrors.projectName}
							bind:value={projectName}
						/>
					</div>

					<div class="field-group">
						<span class="field-label">project type</span>
						<Tabs items={kindTabs} bind:value={kind} size="sm" wobble="interact" />
						{#if fieldErrors.kind}
							<p class="field-err">{fieldErrors.kind}</p>
						{/if}
					</div>
				</div>
			</Card>

			<Card paper variant="default" padding="md" seed={222}>
				{#snippet header()}
					<h2 class="card-head-title">
						<Icon name="target" size={16} />
						<span>what you're building &amp; why it's tier 4</span>
					</h2>
				{/snippet}
				<div class="field-group">
					<Textarea
						id="pitch-scope"
						name="scopeSummary"
						rows={4}
						maxlength={1500}
						required
						placeholder="core features, architecture, and how it stays unenshittified (e.g. no ads/tracking/lock-in, easy data export)."
						error={fieldErrors.scopeSummary}
						bind:value={scopeSummary}
					/>
					<span class="field-hint">{scopeSummary.trim().length} / 1500 chars (min 20)</span>
				</div>
			</Card>

			<Card paper variant="muted" padding="md" seed={333}>
				{#snippet header()}
					<h2 class="card-head-title">
						<Icon name="zap" size={16} />
						<span>what it replaces &amp; how it got worse</span>
					</h2>
				{/snippet}
				<div class="field-group">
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
					<span class="field-hint">{replacesWhat.trim().length} / 1000 chars (min 10)</span>
				</div>
			</Card>

			<Card paper variant="default" padding="md" seed={444}>
				{#snippet header()}
					<h2 class="card-head-title">
						<Icon name="clock" size={16} />
						<span>estimated hours</span>
					</h2>
				{/snippet}
				<div class="field-group">
					<Input
						id="pitch-hours"
						name="hours"
						maxlength={80}
						required
						placeholder={kind === 'hardware'
							? 'e.g. ~45h design + ~25h build'
							: 'e.g. ~60h total'}
						error={fieldErrors.hours}
						bind:value={hours}
					/>
				</div>
			</Card>

			{#if kind === 'software'}
				<Card paper variant="outline" padding="md" seed={555}>
					{#snippet header()}
						<h2 class="card-head-title">
							<Icon name="code" size={16} />
							<span>how will you demo it?</span>
						</h2>
					{/snippet}
					<Textarea
						id="pitch-demo"
						name="demo"
						rows={3}
						maxlength={800}
						required
						placeholder="e.g. public hosted link on Nest, GitHub release binary, CLI package, Chrome/Firefox store..."
						error={fieldErrors.demo}
						bind:value={demo}
					/>
				</Card>
			{:else}
				<Card paper variant="default" padding="md" seed={556}>
					{#snippet header()}
						<div class="card-head-row">
							<h2 class="card-head-title">
								<Icon name="list-box" size={16} />
								<span>rough bom</span>
							</h2>
							<span class="bom-count-label">
								{bomRows.length} {bomRows.length === 1 ? 'item' : 'items'}
							</span>
						</div>
					{/snippet}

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
											<button
												type="button"
												class="bom-add-btn"
												onclick={addBomRow}
											>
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
				</Card>
			{/if}

			<Card paper variant="outline" padding="md" seed={666}>
				{#snippet header()}
					<h2 class="card-head-title">
						<Icon name="link" size={16} />
						<span>extra links &amp; notes (optional)</span>
					</h2>
				{/snippet}
				<Textarea
					id="pitch-links"
					name="extraLinks"
					rows={2}
					maxlength={500}
					placeholder="repo, mockups, article showing what got worse, or anything else."
					bind:value={extraLinks}
				/>
			</Card>

			<div class="submit-row">
				<span class="field-hint">
					posts to <code>#unenshittify-pitches</code> with your slack profile
				</span>
				<Button
					type="submit"
					variant="primary"
					size="md"
					wobble="interact"
					loading={submitting}
				>
					<Icon name="mail" size={15} />
					<span>{submitting ? 'submitting...' : 'submit pitch'}</span>
				</Button>
			</div>
		</form>

		{#if data.myPitches.length > 0}
			<div class="mine-sep">
				<Separator variant="perforated" label="your pitches" />
			</div>

			<div class="my-pitches-list">
				{#each data.myPitches as p (p.id)}
					<div class="my-pitch-row">
						<div class="my-pitch-main">
							<div class="my-pitch-head">
								<strong><EmojiText text={p.projectName} /></strong>
								<Badge variant={statusBadgeVariant(p.status)} size="sm">{p.status}</Badge>
								{#if p.kind}
									<Badge variant="outline" size="sm">{p.kind}</Badge>
								{/if}
							</div>
							<span class="field-hint">#{p.id} · {waitedText(p.createdAt)} ago</span>
							{#if p.status === 'rejected' && p.rejectionReason}
								<p class="my-pitch-reason"><strong>reason:</strong> {p.rejectionReason}</p>
							{/if}
						</div>
						<a class="slack-link-btn" href={p.threadUrl} target="_blank" rel="noreferrer">
							<Icon name="external-link" size={13} />
							<span>thread</span>
						</a>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.pitch-page {
		display: grid;
		gap: 20px;
	}

	.page-head {
		display: grid;
		gap: 8px;
		margin-bottom: 18px;
	}

	.submitted-wrap,
	.notice-wrap {
		margin-bottom: 16px;
	}

	.submitted-actions {
		margin-top: 8px;
	}

	.pitch-form {
		display: grid;
		gap: 16px;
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
		font-size: 1.05rem;
		font-weight: var(--ui-heading-weight, normal);
		color: var(--ui-ink);
	}

	.card-fields {
		display: grid;
		gap: 14px;
	}

	.field-group {
		display: grid;
		gap: 6px;
	}

	.field-label {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.76rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ui-muted);
	}

	.field-hint {
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.field-err {
		margin: 0;
		font-size: 0.82rem;
		color: var(--ui-danger, #ef4444);
	}

	.bom-count-label {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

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
		font-size: 0.92rem;
	}

	.bom-table th,
	.bom-table td {
		padding: 0;
		border-bottom: 1px dashed var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 28%, transparent));
		vertical-align: middle;
	}

	.bom-table thead th {
		padding: 4px 11px 8px;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ui-muted);
		border-bottom: 2px solid var(--ui-border);
	}

	.bom-table .col-item {
		text-align: left;
	}

	.bom-table .col-price {
		width: 128px;
		text-align: right;
		font-family: var(--ui-font-mono, monospace);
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
		font: inherit;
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
		font-family: var(--ui-font-mono, monospace);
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
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.85rem;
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
		color: var(--ui-danger, #ef4444);
		border-color: color-mix(in srgb, var(--ui-danger, #ef4444) 45%, transparent);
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
		border: 1px dashed var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 45%, transparent));
		border-radius: 7px;
		background: color-mix(in srgb, var(--ui-surface) 72%, transparent);
		color: var(--ui-ink);
		font: inherit;
		box-sizing: border-box;
		transition:
			border-color 0.12s ease,
			border-style 0.12s ease,
			background-color 0.12s ease;
	}

	.bom-draft-input::placeholder {
		color: var(--ui-muted);
	}

	.bom-draft-input:focus {
		border-style: solid;
		border-color: var(--ui-border);
		background: var(--ui-surface, #ffffff);
		outline: none;
	}

	.bom-draft-price {
		height: 36px;
		margin-left: 8px;
		border: 1px dashed var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 45%, transparent));
		border-radius: 7px;
		background: color-mix(in srgb, var(--ui-surface) 72%, transparent);
		transition:
			border-color 0.12s ease,
			background-color 0.12s ease;
	}

	.bom-draft-price:focus-within {
		border-style: solid;
		border-color: var(--ui-border);
		background: var(--ui-surface, #ffffff);
	}

	.bom-draft-price .bom-draft-input {
		height: 100%;
		border: 0;
		background: transparent;
		border-radius: 0;
	}

	.bom-draft-price .bom-draft-input:focus {
		border: 0;
		background: transparent;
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
		font-family: var(--ui-font-heading, inherit);
		font-size: 0.84rem;
		cursor: pointer;
		box-sizing: border-box;
		transition:
			background-color 0.12s ease,
			transform 0.1s ease;
	}

	.bom-add-btn:hover {
		background: var(--ui-surface-muted);
	}

	.bom-add-btn:active {
		transform: translateY(1px);
	}

	.bom-table tfoot td {
		padding: 11px 11px 4px;
		border-top: 2px solid var(--ui-border);
		border-bottom: 0;
		font-family: var(--ui-font-heading, inherit);
		font-size: 0.96rem;
		color: var(--ui-ink);
	}

	.bom-total-meta {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.76rem;
		font-weight: 400;
		color: var(--ui-muted);
		margin-left: 4px;
	}

	.bom-total-val {
		font-family: var(--ui-font-mono, monospace);
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}

	@media (max-width: 520px) {
		.bom-table .col-price {
			width: 102px;
		}
		.bom-table .col-act {
			width: 64px;
		}
		.bom-add-btn {
			width: 56px;
		}
	}

	.submit-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding-top: 6px;
	}

	.mine-sep {
		margin: 26px 0 14px;
	}

	.my-pitches-list {
		display: grid;
		gap: 10px;
	}

	.my-pitch-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 12px 14px;
		border: 1px dashed var(--ui-border-soft, color-mix(in srgb, var(--ui-border) 35%, transparent));
		border-radius: var(--ui-radius-sm, 8px);
		background: color-mix(in srgb, var(--ui-surface) 55%, transparent);
	}

	.my-pitch-main {
		display: grid;
		gap: 4px;
		min-width: 0;
	}

	.my-pitch-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.my-pitch-reason {
		margin: 2px 0 0;
		font-size: 0.85rem;
		color: var(--ui-danger, #ef4444);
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
</style>
