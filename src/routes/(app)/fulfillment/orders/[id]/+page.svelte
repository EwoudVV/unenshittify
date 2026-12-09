<script lang="ts">
	import { enhance } from '$app/forms';
	import Choices from '#lib/components/Choices.svelte';
	import Field from '#lib/components/Field.svelte';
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
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const order = $derived(data.order);
	const waiting = $derived(order.status === 'pending');
	const canDecide = $derived(waiting && !data.own);
	// a maker cancelling their own order leaves no handler, and a reason written to them
	const cancelledByThem = $derived(order.status === 'cancelled' && order.handledBy === null);
	const firstName = $derived(order.maker.name.split(' ')[0] || 'them');

	// what the server said last, and which of the three forms it was about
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

	// "physical", "grant" or "parts money"
	const kindName = $derived(KIND_LABELS[order.item.kind].split(':')[0]);
	// "variant: hardcover, +12 rolls", so the extras can be checked against the total
	const optionLine = (option: (typeof order.options)[number]) =>
		`${option.kind === 'variant' ? 'variant' : 'add-on'}: ${option.name}, +${formatRolls(Number(option.extraRolls))}`;
	const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

	// marking it sent. the dialog asks first, and says what wipey is about to send
	let sendForm: HTMLFormElement | undefined = $state();
	let confirmSend = $state(false);
	let sending = $state(false);
	let sendWhat = $state('');
	function askToSend(event: MouseEvent) {
		if (!sendForm) return;
		const fields = new FormData(sendForm);
		const link = String(fields.get('trackingUrl') ?? '').trim();
		const note = String(fields.get('note') ?? '').trim();
		// with nothing filled in it goes straight to the server, which says what is missing
		if (!link && !note) return;
		event.preventDefault();
		if (!sendForm.reportValidity()) return;
		sendWhat =
			link && note ? 'the tracking link and your note' : link ? 'the tracking link' : 'your note';
		confirmSend = true;
	}

	// rejecting or cancelling it. the dialog asks first
	let refuseForm: HTMLFormElement | undefined = $state();
	let confirmRefuse = $state(false);
	let refusing = $state(false);
	// what they pick. after a failed try the form comes back with it
	const refused = $derived(answer?.form === 'refuse' ? answer : null);
	let decision = $derived(refused?.values?.decision ?? '');
	const refuseWord = $derived(
		decision === 'cancelled' ? 'cancel' : decision === 'rejected' ? 'reject' : 'reject or cancel'
	);
	function askToRefuse(event: MouseEvent) {
		event.preventDefault();
		if (refuseForm?.reportValidity()) confirmRefuse = true;
	}

	let savingNote = $state(false);
	const noteValue = $derived(
		answer?.form === 'note' && answer.values
			? (answer.values.internalNote ?? '')
			: (order.internalNotes ?? '')
	);
	const noteSaved = $derived(answer?.form === 'note' ? answer.saved : undefined);
</script>

<svelte:head>
	<title>order #{order.id} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/fulfillment">fulfillment</a></p>
		<h1>order #{order.id}</h1>
		<p class="tags">
			<Badge variant={orderStatusBadge(order.status)} size="sm">
				{ORDER_STATUS_LABELS[order.status]}
			</Badge>
			<Badge variant="outline" size="sm">{kindName}</Badge>
		</p>
		<p class="lede">
			{order.what} for {formatRolls(order.rolls)}, ordered {formatDate(order.requestedAt)}
			{#if waiting}<span class="muted">(waiting {waitedText(order.requestedAt)})</span>{/if}
		</p>
		{#if waiting && data.own}
			<div class="notice">
				<Alert variant="accent">
					this is your own order, so someone else on the team has to send or refuse it.
				</Alert>
			</div>
		{/if}
	</div>

	<hr class="perf" />
	<section class="part">
		<h2>the order</h2>
		<dl>
			<dt>maker</dt>
			<dd>
				{order.maker.name || 'someone'}
				{#if order.maker.slackId}(<code>{order.maker.slackId}</code>){/if}
			</dd>
			<dt>email</dt>
			<dd><a href="mailto:{order.maker.email}">{order.maker.email}</a></dd>
			<dt>item</dt>
			<dd>
				{order.item.name}
				<img class="picture" src={order.item.imageUrl} alt="" loading="lazy" />
			</dd>
			{#if order.options.length > 0}
				<!-- as they were when they ordered, even if the item changed since -->
				<dt>options</dt>
				<dd>
					{#each order.options as option, index (index)}
						<span class="line">{optionLine(option)}</span>
					{/each}
				</dd>
			{/if}
			<dt>how many</dt>
			<dd>{order.item.kind === 'parts' ? `$${order.quantity} of parts money` : order.quantity}</dd>
			<dt>rolls</dt>
			<dd>{formatRolls(order.rolls)}</dd>
			<dt>region</dt>
			<dd>{REGION_LABELS[order.region]}</dd>
			{#if order.project}
				<dt>project</dt>
				<dd>
					{#if data.projectLinks}
						<a href="/admin/projects/{order.project.id}">{order.project.name}</a>
					{:else}
						{order.project.name}
					{/if}
				</dd>
			{/if}
			{#if order.item.kind === 'physical'}
				<dt>ship to</dt>
				<dd>
					{#if order.address}
						<span class="line">{order.address.line1}</span>
						{#if order.address.line2}<span class="line">{order.address.line2}</span>{/if}
						<span class="line">
							{[order.address.city, order.address.stateProvince, order.address.zipCode]
								.filter(Boolean)
								.join(', ')}
						</span>
						<span class="line">{order.address.country}</span>
					{:else}
						no address on this order
					{/if}
				</dd>
			{/if}
		</dl>
	</section>

	{#if !waiting}
		<hr class="perf" />
		<section class="part">
			<h2>what happened</h2>
			<dl>
				<dt>handled by</dt>
				<dd>{cancelledByThem ? 'they cancelled it themselves' : (order.handledBy ?? 'nobody')}</dd>
				{#if order.trackingUrl}
					<dt>tracking</dt>
					<dd><a href={order.trackingUrl} rel="noreferrer">{short(order.trackingUrl)}</a></dd>
				{/if}
				{#if order.fulfillmentNotes}
					<dt>note to them</dt>
					<dd class="text">{order.fulfillmentNotes}</dd>
				{/if}
				{#if order.decisionReason && !cancelledByThem}
					<dt>reason</dt>
					<dd class="text">{order.decisionReason}</dd>
				{/if}
			</dl>
		</section>
	{/if}

	{#if canDecide}
		<hr class="perf" />
		<section class="part">
			<h2>send it</h2>
			<p class="hint">
				buy it or send it on hcb first, then mark it sent here. wipey dms them the link and the
				note.
			</p>
			<form
				bind:this={sendForm}
				method="POST"
				action="?/fulfill"
				class="stack"
				use:enhance={() => {
					sending = true;
					return async ({ update }) => {
						await update({ reset: false });
						sending = false;
						confirmSend = false;
					};
				}}
			>
				{#if problemOf('fulfill')}<Alert variant="danger">{problemOf('fulfill')}</Alert>{/if}
				<Field
					name="trackingUrl"
					label="tracking link"
					later="or a note"
					type="url"
					inputmode="url"
					placeholder="https://"
					maxlength={500}
					value={valuesOf('fulfill').trackingUrl ?? ''}
					error={errorsOf('fulfill').trackingUrl}
				/>
				<Field
					name="note"
					label="note to them"
					later="or a tracking link"
					hint="like whats in it, or when it should get there"
					multiline
					rows={3}
					maxlength={1000}
					value={valuesOf('fulfill').note ?? ''}
					error={errorsOf('fulfill').note}
				/>
				<div>
					<Button
						type="submit"
						variant="primary"
						wobble="interact"
						loading={sending}
						onclick={askToSend}
					>
						mark sent
					</Button>
				</div>
			</form>
		</section>

		<hr class="perf" />
		<section class="part">
			<h2>reject or cancel it</h2>
			<p class="hint">they get {formatRolls(order.rolls)} back, and wipey dms them your reason.</p>
			<form
				bind:this={refuseForm}
				method="POST"
				action="?/refuse"
				class="stack"
				use:enhance={() => {
					refusing = true;
					return async ({ update }) => {
						await update({ reset: false });
						refusing = false;
						confirmRefuse = false;
					};
				}}
			>
				{#if problemOf('refuse')}<Alert variant="danger">{problemOf('refuse')}</Alert>{/if}
				<Choices
					name="decision"
					legend="which one?"
					bind:value={() => decision, (value) => (decision = value)}
					error={errorsOf('refuse').decision}
					options={[
						{ value: 'rejected', label: 'reject', hint: 'they shouldnt get it, like for fraud' },
						{
							value: 'cancelled',
							label: 'cancel',
							hint: 'it cant be sent, like its sold out or doesnt ship there'
						}
					]}
				/>
				<Field
					name="reason"
					label="why"
					hint="they see this"
					multiline
					rows={3}
					required
					maxlength={1000}
					value={valuesOf('refuse').reason ?? ''}
					error={errorsOf('refuse').reason}
				/>
				<div>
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
		</section>
	{/if}

	<hr class="perf" />
	<section class="part">
		<h2>staff note</h2>
		<form
			method="POST"
			action="?/note"
			class="stack"
			use:enhance={() => {
				savingNote = true;
				return async ({ update }) => {
					await update({ reset: false });
					savingNote = false;
				};
			}}
		>
			{#if problemOf('note')}<Alert variant="danger">{problemOf('note')}</Alert>{/if}
			<Field
				name="internalNote"
				label="note for the team"
				hint="only staff see this, makers never do. save it empty to clear it"
				multiline
				rows={3}
				maxlength={2000}
				value={noteValue}
				error={errorsOf('note').internalNote}
			/>
			{#if noteSaved}
				<Alert variant="success">{noteSaved === 'cleared' ? 'cleared.' : 'saved.'}</Alert>
			{/if}
			<div>
				<Button type="submit" variant="outline" wobble="interact" loading={savingNote}>
					save the note
				</Button>
			</div>
		</form>
	</section>

	<Dialog bind:open={confirmSend} title="mark order #{order.id} sent?">
		<p>wipey dms {firstName} that its sent, with {sendWhat}. this cant be undone.</p>
		{#snippet footer()}
			<Button variant="outline" wobble="interact" onclick={() => (confirmSend = false)}>
				go back
			</Button>
			<Button
				variant="primary"
				wobble="interact"
				loading={sending}
				onclick={() => sendForm?.requestSubmit()}
			>
				yes, mark it sent
			</Button>
		{/snippet}
	</Dialog>

	<Dialog bind:open={confirmRefuse} title="{refuseWord} order #{order.id}?">
		<p>
			they get {formatRolls(order.rolls)} back, and wipey dms {firstName} your reason. this cant be undone.
		</p>
		{#snippet footer()}
			<Button variant="outline" wobble="interact" onclick={() => (confirmRefuse = false)}>
				go back
			</Button>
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
	.back {
		margin-bottom: 8px;
	}

	h1 {
		overflow-wrap: anywhere;
	}

	h2 {
		font-size: 2rem;
		margin-bottom: 16px;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 16px;
	}

	.muted,
	.hint {
		color: var(--ui-muted);
	}

	.hint {
		margin-bottom: 16px;
	}

	.notice {
		margin-top: 16px;
	}

	dl {
		display: grid;
		gap: 2px;
	}

	dt {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	dd {
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	/* notes keep the line breaks they were typed with */
	.text {
		white-space: pre-line;
	}

	.line {
		display: block;
	}

	.picture {
		display: block;
		width: 160px;
		max-width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		margin-top: 8px;
		border: var(--ui-border-width) solid var(--ui-border);
		border-radius: var(--ui-radius);
		background: var(--ui-surface-muted);
	}

	.stack {
		display: grid;
		gap: 16px;
	}

	@media (min-width: 640px) {
		dl {
			grid-template-columns: max-content 1fr;
			gap: 8px 24px;
		}

		dd {
			margin-bottom: 0;
		}
	}
</style>
