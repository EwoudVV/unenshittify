<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { copyToClipboard } from '#lib/clipboard.ts';
	import Choices from '#lib/components/Choices.svelte';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { formatDate } from '#lib/ships.ts';
	import { ORDER_STATUS_LABELS, orderStatusBadge } from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let requestDialogOpen = $state(false);
	let requestType = $state<'merge' | 'cancel'>('merge');
	let grantLinks = $state('');
	let noteToFulfiller = $state('');
	let submitting = $state(false);
	let copiedRequestId = $state<number | null>(null);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;

	async function copyRequestId(id: number) {
		await copyToClipboard(String(id));
		copiedRequestId = id;
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => {
			if (copiedRequestId === id) copiedRequestId = null;
		}, 1600);
	}

	$effect(() => {
		if (form && 'requestError' in form && form.requestError) {
			requestDialogOpen = true;
		}
	});
</script>

<svelte:head>
	<title>grant requests · shop · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="top-nav">
			<Button variant="outline" size="sm" onclick={() => void goto('/shop')}>
				<span class="btn-with-icon">
					<Icon name="arrow-left" size={14} />
					<span>back to shop</span>
				</span>
			</Button>
		</div>
		<div class="title-header">
			<h1>grant requests</h1>
			<Button
				variant="primary"
				size="sm"
				wobble="interact"
				onclick={() => (requestDialogOpen = true)}
			>
				<span class="btn-with-icon">
					<Icon name="plus" size={14} />
					<span>new request</span>
				</span>
			</Button>
		</div>
		<p class="lede">merge grants, cancel a grant, or track your hardware grant requests.</p>

		{#if form && 'created' in form && form.created}
			<div class="notice">
				<Alert variant="success">request submitted! a fulfiller will review it soon.</Alert>
			</div>
		{/if}
	</div>

	<hr class="perf" />

	<section class="part">
		{#if data.requests.length === 0 && data.grants.length === 0}
			<EmptyState
				icon="repeat"
				title="no grant requests yet"
				description="need to merge or cancel grants? click new request above."
			>
				{#snippet action()}
					<Button
						variant="primary"
						wobble="interact"
						onclick={() => (requestDialogOpen = true)}
					>
						new request
					</Button>
				{/snippet}
			</EmptyState>
		{:else}
			{#if data.requests.length > 0}
				<div class="section-block">
					<h2>merge &amp; cancel requests</h2>
					<div class="requests-list">
						{#each data.requests as req (req.id)}
							<Card paper seed={80 + req.id} padding="md" wobble="interact">
								<div class="req-card">
									<div class="req-head">
										<button
											type="button"
											class="req-id-copy"
											onclick={() => void copyRequestId(req.id)}
											title="Click to copy request ID"
										>
											<Icon name={copiedRequestId === req.id ? 'check' : 'copy'} size={14} />
											<span>
												{copiedRequestId === req.id ? `copied #${req.id}` : `request #${req.id}`}
											</span>
										</button>
										<Badge variant={orderStatusBadge(req.status)} size="sm">
											{ORDER_STATUS_LABELS[req.status]}
										</Badge>
									</div>

									<div class="req-sub">
										<Badge variant="neutral" size="sm">{req.type}</Badge>
										<span class="req-meta">submitted {formatDate(req.createdAt.toISOString())}</span>
									</div>

									{#if req.grantLinks.length > 0}
										<ul class="link-list">
											{#each req.grantLinks as link, idx (idx)}
												<li>
													<a href={link} target="_blank" rel="noopener noreferrer">{link}</a>
												</li>
											{/each}
										</ul>
									{/if}

									{#if req.noteToFulfiller}
										<div class="note-block">
											<span class="note-label">note to fulfiller</span>
											<p><EmojiText text={req.noteToFulfiller} emojis={data.emojis} /></p>
										</div>
									{/if}

									{#if req.noteFromFulfiller}
										<div class="note-block is-fulfiller">
											<span class="note-label">note from {req.handledBy ?? 'fulfiller'}</span>
											<p><EmojiText text={req.noteFromFulfiller} emojis={data.emojis} /></p>
										</div>
									{/if}
								</div>
							</Card>
						{/each}
					</div>
				</div>
			{/if}

			{#if data.grants.length > 0}
				<div class="section-block">
					<h2>hardware grants</h2>
					<div class="requests-list">
						{#each data.grants as grant (grant.id)}
							<Card paper seed={100 + grant.id} padding="md" wobble="interact">
								<div class="grant-row">
									<div class="grant-main">
										<div class="grant-head">
											<h3>{grant.project.name}</h3>
											<Badge variant={orderStatusBadge(grant.status)} size="sm">
												{ORDER_STATUS_LABELS[grant.status]}
											</Badge>
										</div>
										<p class="amount">${grant.amountUsd.toFixed(2)}</p>
										{#if grant.noteToFulfiller}
											<p class="note">{grant.noteToFulfiller}</p>
										{/if}
									</div>
									<a href={grant.cartScreenshotUrl} target="_blank" rel="noopener noreferrer">
										view cart screenshot
									</a>
								</div>
							</Card>
						{/each}
					</div>
				</div>
			{/if}
		{/if}
	</section>
</div>

<Dialog bind:open={requestDialogOpen} title="new grant request" torn>
	<form
		id="new-grant-request-form"
		method="POST"
		action="?/create"
		class="dialog-form"
		use:enhance={() => {
			submitting = true;
			return async ({ result, update }) => {
				submitting = false;
				await update();
				if (result.type === 'success') {
					requestDialogOpen = false;
					grantLinks = '';
					noteToFulfiller = '';
				}
			};
		}}
	>
		{#if form && 'requestError' in form && form.requestError}
			<Alert variant="danger">{form.requestError}</Alert>
		{/if}

		<Choices
			name="type"
			legend="what do you want to do?"
			bind:value={requestType}
			options={[
				{
					value: 'merge',
					label: 'merge grants',
					hint: 'combine multiple HCB grants into one'
				},
				{
					value: 'cancel',
					label: 'cancel grant',
					hint: 'cancel a grant and return its rolls'
				}
			]}
		/>

		{#if requestType === 'merge'}
			<Textarea
				name="grantLinks"
				label="grant links (comma-separated)"
				placeholder="https://hcb.hackclub.com/grants/..., https://hcb.hackclub.com/grants/..."
				rows={3}
				bind:value={grantLinks}
				required
			/>
		{:else}
			<Input
				name="grantLinks"
				type="url"
				label="grant link"
				placeholder="https://hcb.hackclub.com/grants/..."
				bind:value={grantLinks}
				required
			/>
		{/if}

		<Textarea
			name="noteToFulfiller"
			label="note to fulfiller (optional)"
			placeholder="anything helpful for the fulfiller..."
			rows={3}
			bind:value={noteToFulfiller}
			maxlength={1000}
		/>
	</form>

	{#snippet footer()}
		<Button variant="outline" onclick={() => (requestDialogOpen = false)}>cancel</Button>
		<Button
			type="submit"
			form="new-grant-request-form"
			variant="primary"
			wobble="interact"
			loading={submitting}
			disabled={!grantLinks.trim()}
		>
			submit request
		</Button>
	{/snippet}
</Dialog>

<style>
	.header-part {
		padding-top: 24px;
		padding-bottom: 18px;
	}

	.top-nav {
		margin-bottom: 12px;
	}

	.title-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.notice {
		margin-top: 16px;
	}

	.section-block + .section-block {
		margin-top: 28px;
	}

	.section-block h2 {
		font-size: 1.2rem;
		margin-bottom: 12px;
	}

	.requests-list {
		display: grid;
		gap: 14px;
	}

	.req-card {
		display: grid;
		gap: 10px;
	}

	.req-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
	}

	.req-id-copy {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 9px;
		border: 1.5px solid var(--ui-border, #230b47);
		border-radius: 6px;
		background: var(--ui-surface, #fff8f0);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 1.02rem;
		line-height: 1.2;
		cursor: pointer;
		transition: background-color 0.12s ease;
	}

	.req-id-copy:hover {
		background: var(--ui-accent, #ffbfea);
	}

	.req-sub {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}

	.req-meta {
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.link-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 4px;
		font-size: 0.9rem;
		overflow-wrap: anywhere;
	}

	.note-block {
		padding-top: 8px;
		border-top: 1.5px dashed rgba(35, 11, 71, 0.14);
		display: grid;
		gap: 3px;
	}

	.note-block.is-fulfiller {
		background: rgba(255, 191, 234, 0.22);
		padding: 8px 10px;
		border-radius: 6px;
		border-top: 0;
	}

	.note-label {
		font-family: var(--ui-font-heading);
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.note-block p {
		white-space: pre-line;
		overflow-wrap: anywhere;
		font-size: 0.94rem;
	}

	.grant-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.grant-main {
		display: grid;
		gap: 4px;
	}

	.grant-head {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.grant-head h3 {
		font-size: 1.15rem;
	}

	.amount {
		font-family: var(--ui-font-heading);
		color: var(--ui-ink);
	}

	.note {
		color: var(--ui-muted);
		font-size: 0.92rem;
	}

	.dialog-form {
		display: grid;
		gap: 16px;
		min-width: min(440px, 80vw);
	}
</style>
