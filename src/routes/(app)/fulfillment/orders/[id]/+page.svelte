<script lang="ts">
	import { enhance } from '$app/forms';
	import Choices from '#lib/components/Choices.svelte';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { waitedText } from '#lib/review.ts';
	import { formatDate } from '#lib/ships.ts';
	import {
		formatRolls,
		KIND_LABELS,
		ORDER_STATUS_LABELS,
		orderStatusBadge,
		REGION_LABELS
	} from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const order = $derived(data.order);
	const waiting = $derived(order.status === 'pending');
	const canDecide = $derived(waiting && !data.own);
	const cancelledByThem = $derived(order.status === 'cancelled' && order.handledBy === null);
	const firstName = $derived(order.maker.name.split(' ')[0] || 'them');

	type Answer = {
		form?: string;
		values?: Record<string, string>;
		errors?: Record<string, string>;
		problem?: string;
		saved?: string;
	};
	const answer = $derived((form ?? null) as Answer | null);
	const valuesOf = (name: string): Record<string, string | undefined> =>
		answer?.form === name ? (answer.values ?? {}) : {};
	const errorsOf = (name: string): Record<string, string | undefined> =>
		answer?.form === name ? (answer.errors ?? {}) : {};
	const problemOf = (name: string) => (answer?.form === name ? answer.problem : undefined);

	const kindName = $derived(
		order.orderKind === 'hw_grant' ? 'hw grant' : KIND_LABELS[order.item.kind].split(':')[0]
	);
	const optionLine = (option: (typeof order.options)[number]) =>
		`${option.kind === 'variant' ? 'variant' : 'add-on'}: ${option.name}, +${formatRolls(Number(option.extraRolls))}`;
	const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

	// Kind-aware fulfillment link copy (all submit as trackingUrl)
	const linkMeta = $derived(
		order.item.kind === 'grant'
			? {
					label: 'HCB card / grant URL',
					placeholder: 'https://hcb.hackclub.com/...',
					hint: 'paste the HCB card or grant link for the maker (optional if leaving a note)',
					confirmLabel: 'the HCB link'
				}
			: order.item.kind === 'parts'
				? {
						label: 'HCB / transfer URL',
						placeholder: 'https://hcb.hackclub.com/...',
						hint: 'paste the HCB transfer or parts grant link (optional if leaving a note)',
						confirmLabel: 'the transfer link'
					}
				: {
						label: 'tracking link',
						placeholder: 'https://...',
						hint: 'paste the carrier tracking link (optional if leaving a note)',
						confirmLabel: 'the tracking link'
					}
	);

	let sendForm: HTMLFormElement | undefined = $state();
	let confirmSend = $state(false);
	let sending = $state(false);
	let sendWhat = $state('');
	let trackingUrlVal = $derived(valuesOf('fulfill').trackingUrl ?? '');
	let noteToMakerVal = $derived(valuesOf('fulfill').note ?? '');
	let approvedAmountDraft = $state<string | null>(null);
	let approvedAmountVal = $derived(approvedAmountDraft ?? String(order.rolls));

	function askToSend(event: MouseEvent) {
		if (!sendForm) return;
		const link = trackingUrlVal.trim();
		const note = noteToMakerVal.trim();
		if (!link && !note) return;
		event.preventDefault();
		if (!sendForm.reportValidity()) return;
		sendWhat =
			link && note
				? `${linkMeta.confirmLabel} and your note`
				: link
					? linkMeta.confirmLabel
					: 'your note';
		confirmSend = true;
	}

	let refuseForm: HTMLFormElement | undefined = $state();
	let confirmRefuse = $state(false);
	let refusing = $state(false);
	const refused = $derived(answer?.form === 'refuse' ? answer : null);
	let decision = $derived(refused?.values?.decision ?? '');
	let refuseReason = $derived(refused?.values?.reason ?? '');
	const refuseWord = $derived(
		decision === 'cancelled' ? 'cancel' : decision === 'rejected' ? 'reject' : 'reject or cancel'
	);
	function askToRefuse(event: MouseEvent) {
		event.preventDefault();
		if (refuseForm?.reportValidity()) confirmRefuse = true;
	}

	// Default to refuse tab if the refuse form returned an error
	let decisionTab = $derived<'send' | 'refuse'>(answer?.form === 'refuse' ? 'refuse' : 'send');
	let previewDecisionTab = $state('');
	const visualDecisionTab = $derived(previewDecisionTab || decisionTab);
	const DECISION_TABS: TabItem[] = [
		{ value: 'send', label: 'send it', icon: 'check' },
		{ value: 'refuse', label: 'reject or cancel', icon: 'warning-diamond' }
	];

	let savingNote = $state(false);
	let internalNoteVal = $derived(
		answer?.form === 'note' && answer.values
			? (answer.values.internalNote ?? '')
			: (order.internalNotes ?? '')
	);
	const noteSaved = $derived(answer?.form === 'note' ? answer.saved : undefined);

	let copiedOrderId = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;

	let activeShotIdx = $state(0);
	let screenshotModalOpen = $state(false);
	const shotUrls = $derived(order.cartScreenshotUrls);
	const safeShotIdx = $derived(
		shotUrls.length > 0 ? Math.min(Math.max(activeShotIdx, 0), shotUrls.length - 1) : 0
	);
	const activeShotUrl = $derived(shotUrls[safeShotIdx] ?? '');

	function openScreenshotModal(idx: number) {
		activeShotIdx = idx;
		screenshotModalOpen = true;
	}

	function prevShot() {
		if (shotUrls.length <= 1) return;
		activeShotIdx = (safeShotIdx - 1 + shotUrls.length) % shotUrls.length;
	}

	function nextShot() {
		if (shotUrls.length <= 1) return;
		activeShotIdx = (safeShotIdx + 1) % shotUrls.length;
	}

	let bomCalcMode = $state(false);
	let bomSelectedCol = $state<number | null>(null);

	function parseBomNumber(raw: string): number | null {
		const trimmed = raw.trim();
		if (!trimmed || trimmed === '-' || /^n\/a$/i.test(trimmed)) return null;
		const match = trimmed.match(/^([$€£])?\s*(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)$/);
		if (!match) return null;
		const num = Number(match[2].replaceAll(',', ''));
		return Number.isFinite(num) ? num : null;
	}

	const bomNumericCols = $derived.by(() => {
		const rows = order.hwGrant?.bomRows ?? [];
		if (rows.length < 2) return [] as boolean[];
		const headers = rows[0];
		const body = rows.slice(1);
		return headers.map((_, ci) => {
			let count = 0;
			for (const r of body) {
				const cell = (r[ci] ?? '').trim();
				if (!cell || cell === '-' || /^n\/a$/i.test(cell)) continue;
				if (parseBomNumber(cell) === null) return false;
				count++;
			}
			return count > 0;
		});
	});

	const bomSelectedTotal = $derived.by(() => {
		const rows = order.hwGrant?.bomRows ?? [];
		if (bomSelectedCol === null || !bomNumericCols[bomSelectedCol] || rows.length < 2) {
			return null;
		}
		const colIndex = bomSelectedCol;
		const colName = rows[0][colIndex] || `column ${colIndex + 1}`;
		let sum = 0;
		let count = 0;
		let hasCurrency = false;
		let hasDecimal = false;
		for (const r of rows.slice(1)) {
			const raw = (r[colIndex] ?? '').trim();
			const val = parseBomNumber(raw);
			if (val === null) continue;
			if (/^[$€£]/.test(raw)) hasCurrency = true;
			if (raw.includes('.')) hasDecimal = true;
			sum += val;
			count++;
		}
		const isMoneyHeader = /price|cost|total|amount|usd|\$/i.test(colName);
		const formatted =
			hasCurrency || isMoneyHeader
				? `$${sum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
				: hasDecimal
					? sum.toLocaleString('en-US', { maximumFractionDigits: 4 })
					: sum.toLocaleString('en-US');
		return { colName, sum, formatted, count };
	});

	function toggleBomCalc() {
		bomCalcMode = !bomCalcMode;
		if (!bomCalcMode) bomSelectedCol = null;
	}

	function selectBomCol(ci: number) {
		if (!bomCalcMode || !bomNumericCols[ci]) return;
		bomSelectedCol = bomSelectedCol === ci ? null : ci;
	}

	async function copyOrderId() {
		try {
			await navigator.clipboard.writeText(String(order.id));
			copiedOrderId = true;
			clearTimeout(copyTimer);
			copyTimer = setTimeout(() => {
				copiedOrderId = false;
			}, 1600);
		} catch {
			// ignore clipboard errors if permission denied
		}
	}
</script>

<svelte:head>
	<title>order #{order.id} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="top-cover-wrap">
		<a href="/fulfillment" class="cover-back-btn">
			<Icon name="arrow-left" size={14} />
			<span>back to fulfillment</span>
		</a>

		<div class="cover-right-stack">
			<a href="/fulfillment/items/{order.item.id}" class="cover-item-btn">
				<Icon name="store" size={14} />
				<span>edit item</span>
			</a>
			{#if waiting}
				<span class="cover-wait-pill">
					<Icon name="clock" size={13} />
					<span>{waitedText(order.requestedAt)}</span>
				</span>
			{/if}
		</div>

		<div class="top-cover">
			<div class="cover-visual">
				{#if order.item.imageUrl}
					<img src={order.item.imageUrl} alt={order.item.name} loading="eager" decoding="async" />
				{:else}
					<div class="media-fallback" aria-hidden="true">
						<Icon name="store" size={36} />
					</div>
				{/if}
			</div>
			<div class="cover-seam">
				<DitherEdge
					side="bottom"
					bgColor="transparent"
					color="var(--ui-bg, #fff5ed)"
					cellSize={6}
					rows={18}
					layers={5}
					seed={77 + order.id}
				/>
			</div>
		</div>
	</div>

	<div class="part header-part">
		<div class="meta-bar">
			<div class="meta-left">
				<button
					type="button"
					class="order-id-copy-btn"
					onclick={() => void copyOrderId()}
					title="Click to copy order ID"
				>
					<Icon name={copiedOrderId ? 'check' : 'copy'} size={13} />
					<span>{copiedOrderId ? `copied #${order.id}` : `order #${order.id}`}</span>
				</button>

				<Badge variant="outline" size="sm">{kindName}</Badge>
			</div>

			<Badge variant={orderStatusBadge(order.status)} size="sm">
				{ORDER_STATUS_LABELS[order.status]}
			</Badge>
		</div>

		<div class="title-row">
			<h1><EmojiText text={order.what} /></h1>
			<div class="title-right">
				{#if order.options.length > 0}
					<div class="options-summary-card">
						{#each order.options as option, index (index)}
							<span class="option-chip">
								<Icon name={option.kind === 'variant' ? 'label' : 'gift'} size={12} />
								<span class="option-chip-name"><EmojiText text={option.name} /></span>
								<span class="option-chip-extra">
									{Number(option.extraRolls) > 0
										? `+${formatRolls(Number(option.extraRolls))}`
										: option.kind === 'variant'
											? 'base'
											: 'free'}
								</span>
							</span>
						{/each}
					</div>
				{/if}
				<span class="rolls-hero-pill">
					<Icon name="coins" size={15} />
					<span>{formatRolls(order.rolls)}</span>
				</span>
			</div>
		</div>

		<div class="maker-bar">
			<div class="maker-identity">
				<Avatar
					src={order.maker.avatar ?? undefined}
					name={order.maker.name || 'maker'}
					size="sm"
				/>
				<span class="maker-name">{order.maker.name || 'someone'}</span>
				{#if order.maker.handle}
					<span class="maker-muted">@{order.maker.handle}</span>
				{:else if order.maker.slackId}
					<code class="maker-muted">{order.maker.slackId}</code>
				{/if}
				<span class="dot">·</span>
				<a class="maker-email" href="mailto:{order.maker.email}">{order.maker.email}</a>
			</div>
			<span class="maker-muted">ordered {formatDate(order.requestedAt)}</span>
		</div>

		{#if waiting && data.own}
			<div class="notice">
				<Alert variant="accent">
					this is your own order, so someone else on the team has to send or refuse it.
				</Alert>
			</div>
		{/if}

{#snippet orderDetailsCard()}
	<Card paper seed={29} padding="md" wobble="interact">
		<div class="card-stack">
			<div class="section-head">
				<Icon name="receipt" size={16} />
				<h2>order details</h2>
			</div>

			<dl class="receipt-dl">
				<div>
					<dt>item</dt>
					<dd><EmojiText text={order.item.name} /></dd>
				</div>

				{#if order.options.length > 0}
					<div>
						<dt>options</dt>
						<dd class="lines">
							{#each order.options as option, index (index)}
								<span>{optionLine(option)}</span>
							{/each}
						</dd>
					</div>
				{/if}

				<div>
					<dt>quantity</dt>
					<dd>
						{order.item.kind === 'parts'
							? `$${order.quantity} of parts money`
							: order.quantity}
					</dd>
				</div>

				<div>
					<dt>rolls</dt>
					<dd>{formatRolls(order.rolls)}</dd>
				</div>

				<div>
					<dt>region</dt>
					<dd class="with-icon">
						<Icon name="globe" size={13} />
						<span>{REGION_LABELS[order.region]}</span>
					</dd>
				</div>

				<div>
					<dt>country</dt>
					<dd>{order.address?.country || order.maker.country || 'not set'}</dd>
				</div>

				{#if order.project}
					<div>
						<dt>project</dt>
						<dd>
							{#if data.projectLinks}
								<a href="/admin/projects/{order.project.id}">{order.project.name}</a>
							{:else}
								{order.project.name}
							{/if}
						</dd>
					</div>
				{/if}

				{#if order.item.kind === 'physical'}
					<div>
						<dt>ship to</dt>
						<dd class="address-block">
							{#if order.address}
								<span>{order.address.line1}</span>
								{#if order.address.line2}<span>{order.address.line2}</span>{/if}
								<span>
									{[order.address.city, order.address.stateProvince, order.address.zipCode]
										.filter(Boolean)
										.join(', ')}
								</span>
								<span>{order.address.country}</span>
							{:else}
								<span class="maker-muted">no address on this order</span>
							{/if}
						</dd>
					</div>
				{/if}
			</dl>
		</div>
	</Card>
{/snippet}

		<div class="order-grid">
			<div class="main-col">
				{#if order.orderKind === 'hw_grant'}
					<Card paper seed={23} padding="md">
						<div class="card-stack">
							<div class="section-head">
								<Icon name="receipt" size={16} />
								<h2>hardware grant verification</h2>
							</div>

							{#if order.hwGrant}
								<div class="hw-bom-kpis">
									<div class="hw-kpi">
										<span class="hw-kpi-lbl">approved bom</span>
										<strong>${order.hwGrant.bomTotal.toFixed(2)}</strong>
									</div>
									<div class="hw-kpi">
										<span class="hw-kpi-lbl">already granted</span>
										<strong>${order.hwGrant.bomGiven.toFixed(2)}</strong>
									</div>
									<div class="hw-kpi">
										<span class="hw-kpi-lbl">remaining bom</span>
										<strong>${order.hwGrant.bomLeft.toFixed(2)}</strong>
									</div>
									<div class="hw-kpi">
										<span class="hw-kpi-lbl">requested</span>
										<strong>${order.rolls.toFixed(2)}</strong>
									</div>
								</div>

								{#if order.hwGrant.repoUrl}
									<div>
										<a
											class="hw-repo-link"
											href={order.hwGrant.repoUrl}
											target="_blank"
											rel="noreferrer"
										>
											<Icon name="external-link" size={14} />
											<span>open github repo</span>
										</a>
									</div>
								{/if}
							{/if}

							{#if order.noteToFulfiller}
								<div class="hw-note-box">
									<span class="hw-kpi-lbl">maker note</span>
									<p>{order.noteToFulfiller}</p>
								</div>
							{/if}
						</div>
					</Card>

					{#if shotUrls.length > 0}
						<Card paper seed={25} padding="md">
							<div class="card-stack">
								<div class="card-head-between">
									<div class="section-head">
										<Icon name="image" size={16} />
										<h2>
											{shotUrls.length === 1 ? 'cart screenshot' : 'cart screenshots'}
										</h2>
									</div>
									{#if shotUrls.length > 1}
										<div class="hw-shot-counter">
											<button
												type="button"
												class="hw-shot-arrow"
												aria-label="Previous cart screenshot"
												onclick={prevShot}
											>
												<Icon name="chevron-left" size={14} />
											</button>
											<Badge variant="neutral" size="sm">
												{safeShotIdx + 1} / {shotUrls.length}
											</Badge>
											<button
												type="button"
												class="hw-shot-arrow"
												aria-label="Next cart screenshot"
												onclick={nextShot}
											>
												<Icon name="chevron-right" size={14} />
											</button>
										</div>
									{/if}
								</div>

								<button
									type="button"
									class="hw-screenshot-btn"
									onclick={() => openScreenshotModal(safeShotIdx)}
								>
									<img
										src={activeShotUrl}
										alt="Maker cart screenshot {safeShotIdx + 1}"
										class="hw-screenshot"
									/>
									<span class="hw-screenshot-zoom">
										<Icon name="zoom-in" size={12} />
										<span>click to zoom</span>
									</span>
								</button>

								{#if shotUrls.length > 1}
									<div class="hw-shot-thumbs" role="list" aria-label="Cart screenshots">
										{#each shotUrls as shotUrl, idx (shotUrl + idx)}
											<button
												type="button"
												class="hw-shot-thumb"
												class:is-active={idx === safeShotIdx}
												aria-label="View screenshot {idx + 1}"
												onclick={() => (activeShotIdx = idx)}
											>
												<img src={shotUrl} alt="Thumbnail {idx + 1}" />
												<span>#{idx + 1}</span>
											</button>
										{/each}
									</div>
								{/if}
							</div>
						</Card>
					{/if}
				{:else}
					{@render orderDetailsCard()}
				{/if}

				<Card paper seed={31} padding="md" wobble="interact">
					<div class="card-stack">
						<div class="card-head-between">
							<div class="section-head">
								<Icon name="lock" size={15} />
								<h2>staff note</h2>
							</div>
							{#if noteSaved}
								<Badge variant="success" size="sm">{noteSaved}</Badge>
							{/if}
						</div>
						<p class="hint">internal only — makers never see this.</p>

						<form
							method="POST"
							action="?/note"
							class="form-stack"
							use:enhance={() => {
								savingNote = true;
								return async ({ update }) => {
									await update({ reset: false });
									savingNote = false;
								};
							}}
						>
							{#if problemOf('note')}
								<Alert variant="danger">{problemOf('note')}</Alert>
							{/if}

							<Textarea
								name="internalNote"
								rows={3}
								maxlength={2000}
								placeholder="notes for other staff..."
								bind:value={internalNoteVal}
								error={errorsOf('note').internalNote}
							/>

							<div class="form-actions">
								<Button type="submit" variant="outline" size="sm" wobble="interact" loading={savingNote}>
									{savingNote ? 'saving...' : 'save note'}
								</Button>
							</div>
						</form>
					</div>
				</Card>
			</div>

			<div class="side-col">
				{#if order.orderKind === 'hw_grant'}
					{@render orderDetailsCard()}
				{/if}

				{#if canDecide}
					<Card paper seed={19} padding="md" wobble="interact">
						<div class="card-stack">
							<div class="decision-head" class:is-refuse={visualDecisionTab === 'refuse'}>
								<Tabs
									items={DECISION_TABS}
									bind:value={decisionTab}
									bind:previewValue={previewDecisionTab}
									size="sm"
								/>
							</div>

							{#if decisionTab === 'send'}
								<div class="decision-panel">
									<p class="hint">
										buy or send it first, then mark it sent here. wipey DMs {firstName} and updates
										their Orders Section.
									</p>

									<form
										bind:this={sendForm}
										method="POST"
										action="?/fulfill"
										class="form-stack"
										use:enhance={() => {
											sending = true;
											return async ({ update }) => {
												await update({ reset: false });
												sending = false;
												confirmSend = false;
											};
										}}
									>
										{#if problemOf('fulfill')}
											<Alert variant="danger">{problemOf('fulfill')}</Alert>
										{/if}

										{#if order.orderKind === 'hw_grant'}
											<div class="field-group">
												<Input
													name="approvedAmountUsd"
													label="approved grant amount ($)"
													type="number"
													step="0.01"
													min="0.01"
													max={order.rolls}
													bind:value={approvedAmountVal}
													required
												/>
												<p class="hint">
													maker requested ${order.rolls.toFixed(2)}. approving less automatically
													refunds the difference in rolls.
												</p>
											</div>
										{/if}

										<div class="field-group">
											<Input
												name="trackingUrl"
												label={linkMeta.label}
												type="url"
												inputmode="url"
												placeholder={linkMeta.placeholder}
												maxlength={500}
												bind:value={trackingUrlVal}
												error={errorsOf('fulfill').trackingUrl}
											/>
											<p class="hint">{linkMeta.hint}</p>
										</div>

										<div class="field-group">
											<Textarea
												name="note"
												label="note to maker"
												rows={3}
												maxlength={1000}
												bind:value={noteToMakerVal}
												error={errorsOf('fulfill').note}
											/>
											<p class="hint">
												makers see this in their Orders Section (e.g. what's included, ETA, or
												instructions)
											</p>
										</div>

										<div class="form-actions">
											<Button
												type="submit"
												variant="primary"
												wobble="interact"
												loading={sending}
												onclick={askToSend}
											>
												<Icon name="check" size={15} />
												<span>{sending ? 'marking sent...' : 'mark sent'}</span>
											</Button>
										</div>
									</form>
								</div>
							{:else}
								<div class="decision-panel">
									<p class="hint">
										they get {formatRolls(order.rolls)} back, and wipey notifies them with your
										reason.
									</p>

									<form
										bind:this={refuseForm}
										method="POST"
										action="?/refuse"
										class="form-stack"
										use:enhance={() => {
											refusing = true;
											return async ({ update }) => {
												await update({ reset: false });
												refusing = false;
												confirmRefuse = false;
											};
										}}
									>
										{#if problemOf('refuse')}
											<Alert variant="danger">{problemOf('refuse')}</Alert>
										{/if}

										<Choices
											name="decision"
											legend="which one?"
											bind:value={decision}
											error={errorsOf('refuse').decision}
											options={[
												{
													value: 'rejected',
													label: 'reject',
													hint: 'they shouldnt get it, like for fraud'
												},
												{
													value: 'cancelled',
													label: 'cancel',
													hint: 'it cant be sent, like its sold out or doesnt ship there'
												}
											]}
										/>

										<div class="field-group">
											<Textarea
												name="reason"
												label="why"
												rows={3}
												required
												maxlength={1000}
												bind:value={refuseReason}
												error={errorsOf('refuse').reason}
											/>
											<p class="hint">makers see this in their Orders Section</p>
										</div>

										<div class="form-actions">
											<Button
												type="submit"
												variant="danger"
												wobble="interact"
												loading={refusing}
												onclick={askToRefuse}
											>
												{refuseWord} it
											</Button>
										</div>
									</form>
								</div>
							{/if}
						</div>
					</Card>
				{/if}

				{#if !waiting}
					<Card paper seed={23} padding="md" wobble="interact">
						<div class="card-stack">
							<div class="section-head">
								<Icon name="check" size={16} />
								<h2>what happened</h2>
							</div>
							<dl class="receipt-dl">
								<div>
									<dt>handled by</dt>
									<dd>
										{cancelledByThem ? 'they cancelled it themselves' : (order.handledBy ?? 'nobody')}
									</dd>
								</div>
								{#if order.trackingUrl}
									<div>
										<dt>{order.item.kind === 'physical' ? 'tracking' : 'link sent'}</dt>
										<dd>
											<a href={order.trackingUrl} target="_blank" rel="noreferrer">
												{short(order.trackingUrl)}
											</a>
										</dd>
									</div>
								{/if}
								{#if order.fulfillmentNotes}
									<div>
										<dt>note to maker</dt>
										<dd class="pre-text">{order.fulfillmentNotes}</dd>
									</div>
								{/if}
								{#if order.decisionReason && !cancelledByThem}
									<div>
										<dt>reason</dt>
										<dd class="pre-text">{order.decisionReason}</dd>
									</div>
								{/if}
							</dl>
						</div>
					</Card>
				{/if}
			</div>
		</div>

		{#if order.orderKind === 'hw_grant' && order.hwGrant}
			<div class="hw-bom-full">
				<Card paper seed={31} padding="md">
					<div class="card-stack">
						<div class="card-head-between hw-bom-head">
							<div class="section-head">
								<Icon name="code" size={16} />
								<h2>bill of materials (BOM.csv)</h2>
							</div>
							{#if order.hwGrant.bomRows.length > 1}
								<div class="hw-bom-controls">
									{#if bomSelectedTotal}
										<div class="hw-calc-pill">
											<span>{bomSelectedTotal.colName} ({bomSelectedTotal.count}):</span>
											<strong>{bomSelectedTotal.formatted}</strong>
											<button
												type="button"
												class="hw-calc-clear"
												aria-label="Clear selected column total"
												onclick={() => (bomSelectedCol = null)}
											>
												<Icon name="close" size={12} />
											</button>
										</div>
									{/if}
									<Button
										type="button"
										variant={bomCalcMode ? 'primary' : 'outline'}
										size="sm"
										onclick={toggleBomCalc}
									>
										<Icon name="calculator" size={14} />
										<span>{bomCalcMode ? 'done calculating' : 'calculate'}</span>
									</Button>
								</div>
							{/if}
						</div>

						{#if bomCalcMode}
							<p class="hint">
								click any highlighted numeric column to add its values together.
							</p>
						{/if}

						{#if order.hwGrant.bomRows.length > 0}
							<div class="hw-bom-table-wrap">
								<table class="hw-bom-table">
									<thead>
										<tr>
											{#each order.hwGrant.bomRows[0] as cell, ci (ci)}
												<th
													class:is-calc-target={bomCalcMode && bomNumericCols[ci]}
													class:is-calc-selected={bomCalcMode && bomSelectedCol === ci}
												>
													{#if bomCalcMode && bomNumericCols[ci]}
														<button
															type="button"
															class="hw-th-btn"
															onclick={() => selectBomCol(ci)}
														>
															<span>{cell}</span>
															<span class="hw-th-sum-tag">Σ</span>
														</button>
													{:else}
														{cell}
													{/if}
												</th>
											{/each}
										</tr>
									</thead>
									<tbody>
										{#each order.hwGrant.bomRows.slice(1) as row, ri (ri)}
											<tr>
												{#each row as cell, ci (ci)}
													<td
														class:is-calc-target={bomCalcMode && bomNumericCols[ci]}
														class:is-calc-selected={bomCalcMode && bomSelectedCol === ci}
														onclick={() => selectBomCol(ci)}
													>
														{#if /^https?:\/\//i.test(cell)}
															<a href={cell} target="_blank" rel="noreferrer" class="hw-bom-url">
																{short(cell)}
															</a>
														{:else}
															{cell}
														{/if}
													</td>
												{/each}
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						{:else}
							<p class="hint">no BOM.csv parsed from repo — verify against the repo and cart screenshot.</p>
						{/if}
					</div>
				</Card>
			</div>
		{/if}
	</div>

	<Dialog
		bind:open={screenshotModalOpen}
		size="lg"
		title={shotUrls.length > 1
			? `cart screenshot (${safeShotIdx + 1} of ${shotUrls.length})`
			: 'cart screenshot'}
		torn
	>
		{#if activeShotUrl}
			<div class="hw-modal-stage">
				<img
					src={activeShotUrl}
					alt="Maker cart screenshot {safeShotIdx + 1}"
					class="hw-modal-img"
				/>
			</div>
			{#if shotUrls.length > 1}
				<div class="hw-modal-nav">
					<Button type="button" variant="outline" size="sm" onclick={prevShot}>
						<Icon name="chevron-left" size={14} />
						<span>prev</span>
					</Button>
					<div class="hw-shot-thumbs" role="list" aria-label="Cart screenshots">
						{#each shotUrls as shotUrl, idx (shotUrl + idx)}
							<button
								type="button"
								class="hw-shot-thumb"
								class:is-active={idx === safeShotIdx}
								aria-label="View screenshot {idx + 1}"
								onclick={() => (activeShotIdx = idx)}
							>
								<img src={shotUrl} alt="Thumbnail {idx + 1}" />
								<span>#{idx + 1}</span>
							</button>
						{/each}
					</div>
					<Button type="button" variant="outline" size="sm" onclick={nextShot}>
						<span>next</span>
						<Icon name="chevron-right" size={14} />
					</Button>
				</div>
			{/if}
		{/if}
		{#snippet footer()}
			{#if activeShotUrl}
				<div class="hw-modal-raw-link">
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onclick={() => window.open(activeShotUrl, '_blank', 'noopener,noreferrer')}
					>
						<Icon name="external-link" size={13} />
						<span>open image</span>
					</Button>
				</div>
			{/if}
			<Button variant="primary" onclick={() => (screenshotModalOpen = false)}>close</Button>
		{/snippet}
	</Dialog>

	<Dialog bind:open={confirmSend} title="mark this order sent?" torn>
		<p>wipey will DM {firstName} with {sendWhat}.</p>
		{#snippet footer()}
			<Button variant="outline" onclick={() => (confirmSend = false)}>cancel</Button>
			<Button
				variant="primary"
				wobble="interact"
				loading={sending}
				onclick={() => sendForm?.requestSubmit()}
			>
				yes, mark sent
			</Button>
		{/snippet}
	</Dialog>

	<Dialog bind:open={confirmRefuse} title="{refuseWord} this order?" torn>
		<p>
			{firstName} gets {formatRolls(order.rolls)} back, and wipey will DM them your reason.
		</p>
		{#snippet footer()}
			<Button variant="outline" onclick={() => (confirmRefuse = false)}>go back</Button>
			<Button
				variant="danger"
				wobble="interact"
				loading={refusing}
				onclick={() => refuseForm?.requestSubmit()}
			>
				yes, {refuseWord} it
			</Button>
		{/snippet}
	</Dialog>
</div>

<style>
	.top-cover-wrap {
		position: relative;
		width: 100%;
	}

	.cover-back-btn,
	.cover-item-btn,
	.cover-wait-pill {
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
	}

	.cover-back-btn {
		position: absolute;
		top: 24px;
		left: 20px;
		z-index: 6;
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.cover-right-stack {
		position: absolute;
		top: 24px;
		right: 20px;
		z-index: 6;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 6px;
	}

	.cover-item-btn {
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.cover-wait-pill {
		font-size: 0.8rem;
		padding: 5px 10px;
		background: color-mix(in srgb, var(--ui-accent, #ffbfea) 88%, var(--ui-bg, #fff5ed));
	}

	.cover-back-btn:hover,
	.cover-item-btn:hover {
		background: var(--ui-surface, #ffffff);
		transform: translateY(-1px);
	}

	.top-cover {
		position: relative;
		width: 100%;
		aspect-ratio: 21 / 9;
		min-height: 180px;
		max-height: 260px;
		overflow: hidden;
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.cover-visual {
		width: 100%;
		height: 100%;
	}

	.cover-visual img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.media-fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding-bottom: 42px;
		color: var(--ui-muted);
	}

	.cover-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -2px;
		z-index: 4;
		pointer-events: none;
		line-height: 0;
	}

	.header-part {
		padding-top: 8px;
		padding-bottom: 40px;
	}

	.meta-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
		margin-bottom: 10px;
	}

	.meta-left {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.order-id-copy-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 45%, transparent);
		border-radius: 6px;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
		font-size: 0.84rem;
		line-height: 1.2;
		cursor: pointer;
		transition:
			border-color 0.14s ease,
			background-color 0.14s ease;
	}

	.order-id-copy-btn:hover {
		border-color: var(--ui-border);
		background: var(--ui-surface-muted);
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	h1 {
		font-size: 2rem;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	.title-right {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.options-summary-card {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		padding: 4px 8px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 45%, transparent);
		border-radius: 7px;
		background: color-mix(in srgb, var(--ui-surface) 75%, transparent);
	}

	.option-chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.84rem;
	}

	.option-chip-name {
		font-family: var(--ui-font-heading);
	}

	.option-chip-extra {
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.rolls-hero-pill {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 11px;
		border-radius: 7px;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
		font-size: 0.95rem;
	}

	.maker-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 16px;
		margin-top: 12px;
		font-size: 0.9rem;
	}

	.maker-identity {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.maker-name {
		font-family: var(--ui-font-heading);
	}

	.maker-muted {
		color: var(--ui-muted);
	}

	.maker-email {
		color: var(--ui-muted);
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.notice {
		margin-top: 16px;
	}

	.order-grid {
		display: grid;
		gap: 20px;
		align-items: start;
		margin-top: 24px;
	}

	@media (min-width: 860px) {
		.order-grid {
			grid-template-columns: minmax(0, 1.12fr) minmax(300px, 0.98fr);
		}
	}

	.main-col,
	.side-col {
		display: grid;
		gap: 18px;
		min-width: 0;
	}

	.card-stack,
	.form-stack,
	.decision-panel {
		display: grid;
		gap: 14px;
	}

	.decision-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.decision-head :global(.ui-tab-indicator path) {
		transition:
			fill 0.22s ease,
			stroke 0.22s ease;
	}

	.decision-head.is-refuse :global(.ui-tab-indicator) {
		--ui-accent: var(--ui-danger, #e5484d);
		--ui-selected-border: color-mix(in srgb, var(--ui-danger, #e5484d) 65%, #ffffff);
		--fill: var(--ui-danger, #e5484d);
		--wobble-stroke: color-mix(in srgb, var(--ui-danger, #e5484d) 65%, #ffffff);
	}

	.decision-head.is-refuse :global(.ui-tab-btn.is-selected) {
		--ui-accent-ink: #ffffff;
	}

	.field-group {
		display: grid;
		gap: 6px;
	}

	.card-head-between {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.section-head {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	h2 {
		font-size: 1.12rem;
		line-height: 1.2;
	}

	.hint {
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.form-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.receipt-dl {
		display: grid;
		gap: 10px;
		margin: 0;
	}

	.receipt-dl > div {
		display: grid;
		grid-template-columns: 92px minmax(0, 1fr);
		gap: 8px 12px;
		align-items: baseline;
		padding-bottom: 8px;
		border-bottom: 1px dashed color-mix(in srgb, var(--ui-border) 22%, transparent);
	}

	.receipt-dl > div:last-child {
		padding-bottom: 0;
		border-bottom: 0;
	}

	.receipt-dl dt {
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.receipt-dl dd {
		margin: 0;
		overflow-wrap: anywhere;
		font-size: 0.92rem;
	}

	.lines,
	.address-block {
		display: grid;
		gap: 2px;
	}

	.with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.pre-text {
		white-space: pre-line;
	}
	.hw-bom-kpis {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
		gap: 10px;
	}

	.hw-repo-link {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 12px;
		border-radius: 7px;
		border: 2px solid color-mix(in srgb, var(--ui-ink) 45%, transparent);
		background: color-mix(in srgb, var(--ui-ink) 6%, transparent);
		font-family: var(--ui-font-heading);
		font-size: 0.84rem;
		color: var(--ui-ink);
		text-decoration: none;
	}

	.hw-repo-link:hover {
		background: color-mix(in srgb, var(--ui-ink) 14%, transparent);
		border-color: var(--ui-ink);
	}

	.hw-kpi {
		padding: 8px 10px;
		border-radius: 7px;
		border: 1.5px solid color-mix(in srgb, var(--ui-ink) 32%, transparent);
		background: color-mix(in srgb, var(--ui-ink) 5%, transparent);
		display: grid;
		gap: 2px;
	}

	.hw-kpi-lbl {
		font-size: 0.74rem;
		color: color-mix(in srgb, var(--ui-ink) 80%, transparent);
		font-family: var(--ui-font-heading);
	}

	.hw-bom-full {
		margin-top: 20px;
	}

	.hw-bom-table-wrap {
		overflow-x: auto;
		max-height: 360px;
		border: 1.5px solid color-mix(in srgb, var(--ui-ink) 32%, transparent);
		border-radius: 7px;
	}

	.hw-bom-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.82rem;
	}

	.hw-bom-table th,
	.hw-bom-table td {
		padding: 7px 10px;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px dashed color-mix(in srgb, var(--ui-ink) 24%, transparent);
	}

	.hw-bom-table th {
		position: sticky;
		top: 0;
		z-index: 1;
		font-family: var(--ui-font-heading);
		font-size: 0.76rem;
		color: var(--ui-ink);
		background: color-mix(in srgb, var(--ui-bg, #18181b) 92%, var(--ui-ink) 8%);
		border-bottom: 1.5px solid color-mix(in srgb, var(--ui-ink) 32%, transparent);
		white-space: nowrap;
	}

	.hw-bom-url {
		color: var(--ui-accent, #7c5cff);
		text-decoration: underline;
		word-break: break-all;
	}

	.hw-note-box {
		display: grid;
		gap: 4px;
		padding: 8px 10px;
		border-radius: 7px;
		border: 1.5px solid color-mix(in srgb, var(--ui-ink) 28%, transparent);
		background: color-mix(in srgb, var(--ui-ink) 6%, transparent);
	}

	.hw-shot-counter {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.hw-shot-arrow {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
		padding: 0;
		border-radius: 6px;
		border: 1.5px solid color-mix(in srgb, var(--ui-ink) 32%, transparent);
		background: color-mix(in srgb, var(--ui-ink) 6%, transparent);
		color: var(--ui-ink);
		cursor: pointer;
	}

	.hw-shot-arrow:hover {
		border-color: var(--ui-ink);
		background: color-mix(in srgb, var(--ui-ink) 14%, transparent);
	}

	.hw-screenshot-btn {
		position: relative;
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: zoom-in;
		border-radius: 7px;
	}

	.hw-screenshot {
		display: block;
		width: 100%;
		max-height: 260px;
		object-fit: contain;
		background: color-mix(in srgb, var(--ui-bg, #18181b) 75%, #000000);
		border-radius: 7px;
		border: 1.5px solid color-mix(in srgb, var(--ui-ink) 32%, transparent);
		transition: border-color 0.14s ease;
	}

	.hw-screenshot-btn:hover .hw-screenshot {
		border-color: var(--ui-accent, #7c5cff);
	}

	.hw-screenshot-zoom {
		position: absolute;
		right: 8px;
		bottom: 8px;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 8px;
		border-radius: 6px;
		border: 1px solid color-mix(in srgb, var(--ui-ink) 35%, transparent);
		background: color-mix(in srgb, var(--ui-bg, #18181b) 88%, transparent);
		color: var(--ui-ink);
		font-family: var(--ui-font-heading);
		font-size: 0.72rem;
	}

	.hw-shot-thumbs {
		display: flex;
		flex-wrap: nowrap;
		gap: 8px;
		overflow-x: auto;
		padding: 2px 0;
	}

	.hw-shot-thumb {
		position: relative;
		flex: 0 0 auto;
		display: grid;
		place-items: center;
		width: 68px;
		height: 46px;
		padding: 0;
		border-radius: 6px;
		overflow: hidden;
		border: 1.5px solid color-mix(in srgb, var(--ui-ink) 28%, transparent);
		background: color-mix(in srgb, var(--ui-bg, #18181b) 75%, #000000);
		cursor: pointer;
	}

	.hw-shot-thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0.75;
		transition: opacity 0.14s ease;
	}

	.hw-shot-thumb.is-active {
		border: 2px solid var(--ui-accent, #7c5cff);
	}

	.hw-shot-thumb.is-active img,
	.hw-shot-thumb:hover img {
		opacity: 1;
	}

	.hw-shot-thumb span {
		position: absolute;
		left: 3px;
		bottom: 2px;
		padding: 0 4px;
		border-radius: 4px;
		background: rgba(0, 0, 0, 0.72);
		color: #ffffff;
		font-size: 0.65rem;
		font-family: var(--ui-font-heading);
	}

	.hw-modal-stage {
		display: grid;
		place-items: center;
		background: color-mix(in srgb, var(--ui-bg, #18181b) 75%, #000000);
		border-radius: 8px;
		border: 1.5px solid color-mix(in srgb, var(--ui-ink) 32%, transparent);
		overflow: hidden;
	}

	.hw-modal-img {
		display: block;
		max-width: 100%;
		max-height: 68vh;
		object-fit: contain;
	}

	.hw-modal-nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-top: 12px;
	}

	.hw-modal-raw-link {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		margin-right: auto;
		font-size: 0.85rem;
		color: var(--ui-muted);
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.hw-modal-raw-link:hover {
		color: var(--ui-ink);
	}

	.hw-bom-head {
		flex-wrap: wrap;
	}

	.hw-bom-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.hw-calc-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border-radius: 999px;
		border: 1.5px solid color-mix(in srgb, var(--ui-accent, #7c5cff) 65%, transparent);
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 16%, transparent);
		font-size: 0.82rem;
		color: var(--ui-ink);
	}

	.hw-calc-clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 2px;
		border: 0;
		background: transparent;
		color: inherit;
		cursor: pointer;
		opacity: 0.75;
	}

	.hw-calc-clear:hover {
		opacity: 1;
	}

	.hw-th-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		cursor: pointer;
	}

	.hw-th-sum-tag {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 1px 5px;
		border-radius: 4px;
		font-size: 0.68rem;
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 26%, transparent);
		color: var(--ui-ink);
	}

	.hw-bom-table th.is-calc-target,
	.hw-bom-table td.is-calc-target {
		cursor: pointer;
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 9%, transparent);
	}

	.hw-bom-table th.is-calc-target:hover,
	.hw-bom-table td.is-calc-target:hover {
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 16%, transparent);
	}

	.hw-bom-table th.is-calc-selected,
	.hw-bom-table td.is-calc-selected {
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 22%, transparent);
	}
</style>
