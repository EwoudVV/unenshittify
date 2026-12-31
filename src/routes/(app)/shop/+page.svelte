<script lang="ts">
	import type { ShopRegion } from '@prisma/client';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { cubicOut } from 'svelte/easing';
	import { fade, scale } from 'svelte/transition';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import ShopDitherList from '#lib/components/ShopDitherList.svelte';
	import { paperTexture } from '#lib/paper.ts';
	import { formatRolls, REGION_LABELS, SHOP_REGIONS } from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import FileInput from '#ui/FileInput.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Select from '#ui/Select.svelte';
	import Textarea from '#ui/Textarea.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let selectedRegionOverride = $state<ShopRegion | null>(null);
	const selectedRegion = $derived(selectedRegionOverride ?? data.shop?.region ?? 'row');
	let hoveredBanner = $state<'grant' | 'requests' | null>(null);
	let liveRollsOverride = $state<number | null>(null);
	const currentRolls = $derived(liveRollsOverride ?? data.shop?.rolls ?? 0);

	// Hardware grant overlay state
	let grantDialogOpen = $state(false);
	let grantProjectId = $state('');
	let grantAmount = $state('');
	let grantNote = $state('');
	let grantFiles = $state<File[]>([]);
	let submittingGrant = $state(false);

	const approvedDesignProjects = $derived(data.shop?.partsProjects ?? []);
	const projectOptions = $derived(
		approvedDesignProjects.map((p) => ({
			value: String(p.id),
			label: p.name
		}))
	);

	$effect(() => {
		if (!grantProjectId && approvedDesignProjects.length > 0) {
			grantProjectId = String(approvedDesignProjects[0].id);
		}
	});

	$effect(() => {
		liveRollsOverride = data.shop?.rolls ?? null;
	});

	$effect(() => {
		if (form && 'grantError' in form && form.grantError) {
			grantDialogOpen = true;
		}
	});

	async function refreshLiveBalance() {
		if (!data.shop) return;
		try {
			const res = await fetch('/api/shop/balance', { cache: 'no-store' });
			if (!res.ok) return;
			const body = (await res.json()) as { rolls?: number };
			if (typeof body.rolls === 'number' && Number.isFinite(body.rolls)) {
				liveRollsOverride = body.rolls;
				const typed = Number(grantAmount);
				if (grantAmount !== '' && Number.isFinite(typed) && typed > body.rolls) {
					grantAmount = body.rolls > 0 ? String(body.rolls) : '';
				}
			}
		} catch {
			// Ignore transient network errors; server-side transaction still enforces balance.
		}
	}

	$effect(() => {
		if (!grantDialogOpen || !data.shop) return;
		void refreshLiveBalance();
		const timer = setInterval(() => void refreshLiveBalance(), 3000);
		const onFocus = () => void refreshLiveBalance();
		window.addEventListener('focus', onFocus);
		return () => {
			clearInterval(timer);
			window.removeEventListener('focus', onFocus);
		};
	});

	const regionOptions = SHOP_REGIONS.map((region) => ({
		value: region,
		label: REGION_LABELS[region]
	}));

	async function handleRegionChange(next: string) {
		const region = next as ShopRegion;
		selectedRegionOverride = region;
		const fd = new FormData();
		fd.append('region', region);
		try {
			await fetch('?/setRegion', { method: 'POST', body: fd });
		} catch {
			// Best-effort persistence; local state already updated.
		}
	}

	const grantAmountNum = $derived(Number(grantAmount) || 0);
	const grantOverBalance = $derived(grantAmountNum > currentRolls);
	const grantRemainingRolls = $derived(
		Math.max(0, Math.round((currentRolls - grantAmountNum) * 100) / 100)
	);

	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.remove();
			}
		};
	}

	function handleGrantAmountInput(raw: string) {
		if (raw === '') {
			grantAmount = '';
			return;
		}
		const maxRolls = currentRolls;
		const num = Number(raw);
		if (Number.isFinite(num) && num > maxRolls) {
			grantAmount = maxRolls > 0 ? String(maxRolls) : '';
			return;
		}
		grantAmount = raw;
	}

	function openGrantDialog() {
		if (!grantProjectId && approvedDesignProjects.length > 0) {
			grantProjectId = String(approvedDesignProjects[0].id);
		}
		sheetDragY = 0;
		grantDialogOpen = true;
		void refreshLiveBalance();
	}

	let sheetDragY = $state(0);
	let sheetDragging = $state(false);
	let dragStartY = 0;
	let grantModalEl = $state<HTMLDivElement | undefined>(undefined);

	function sheetDrag(node: HTMLElement) {
		const onStart = (e: TouchEvent) => {
			if (window.innerWidth > 720 || e.touches.length !== 1) return;
			if (grantModalEl && grantModalEl.scrollTop > 2) return;
			dragStartY = e.touches[0].clientY;
			sheetDragging = true;
		};
		const onMove = (e: TouchEvent) => {
			if (!sheetDragging || e.touches.length !== 1) return;
			const dy = e.touches[0].clientY - dragStartY;
			if (dy > 0) {
				sheetDragY = dy;
				if (dy > 6) e.preventDefault();
			} else {
				sheetDragY = 0;
			}
		};
		const onEnd = () => {
			if (!sheetDragging) return;
			sheetDragging = false;
			if (sheetDragY > 96) {
				grantDialogOpen = false;
			}
			sheetDragY = 0;
		};

		node.addEventListener('touchstart', onStart, { passive: true });
		node.addEventListener('touchmove', onMove, { passive: false });
		node.addEventListener('touchend', onEnd, { passive: true });
		node.addEventListener('touchcancel', onEnd, { passive: true });

		return {
			destroy() {
				node.removeEventListener('touchstart', onStart);
				node.removeEventListener('touchmove', onMove);
				node.removeEventListener('touchend', onEnd);
				node.removeEventListener('touchcancel', onEnd);
			}
		};
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (grantDialogOpen && e.key === 'Escape') {
			e.preventDefault();
			grantDialogOpen = false;
		}
	}}
/>

<svelte:head>
	<title>shop · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="title-header">
			<h1>shop</h1>
			{#if data.shop}
				<div class="header-controls">
					<span class="stat-pill is-rolls">
						your rolls: <strong>{formatRolls(currentRolls)}</strong>
					</span>
					<div class="region-select-wrap">
						<Select
							bind:value={() => selectedRegion, (v) => void handleRegionChange(v)}
							options={regionOptions}
							size="sm"
						/>
					</div>
					<Button
						variant="secondary"
						size="sm"
						onclick={() => void goto('/shop/orders')}
					>
						<span class="btn-with-icon">
							<Icon name="receipt" size={16} />
							<span>your orders</span>
						</span>
					</Button>
				</div>
			{/if}
		</div>

		{#if !data.shop}
			<p class="lede">log in to see the shop and spend your rolls.</p>
			<div class="actions">
				{#if data.loginOpen}
					<Button
						variant="primary"
						wobble="interact"
						onclick={() => (window.location.href = '/auth/login?next=/shop')}
					>
						log in with hack club
					</Button>
				{:else}
					<p class="note">logging in isnt open yet.</p>
				{/if}
			</div>
		{:else}
			<div class="shop-meta">
				<span class="shop-count">
					{data.shop.items.length} {data.shop.items.length === 1 ? 'item' : 'items'} · 1 roll is about $1
				</span>
			</div>

			{#if form && 'grantRequested' in form && form.grantRequested}
				<div class="notice">
					<Alert variant="success">
						hardware grant request submitted! you can track it on <a href="/shop/requests">grant requests</a>.
					</Alert>
				</div>
			{/if}

			<div
				class="grant-banner"
				role="presentation"
				onmouseenter={() => (hoveredBanner = 'grant')}
				onmouseleave={() => (hoveredBanner = null)}
			>
				<Card
					paper
					seed={42}
					padding="md"
					wobble={hoveredBanner === 'grant' ? 'always' : 'off'}
				>
					<div class="grant-card-inner">
						<div class="grant-left">
							<span class="grant-icon" aria-hidden="true">
								<Icon name="gift" size={24} />
							</span>
							<div class="grant-copy">
								<h2>hardware grant</h2>
								<p>
									<EmojiText text="Hardware grants for your projects :explosive-catto:" />
								</p>
							</div>
						</div>
						<Button variant="primary" size="sm" onclick={openGrantDialog}>
							Get Grant
						</Button>
					</div>
				</Card>
			</div>

			<div
				class="grant-banner"
				role="presentation"
				onmouseenter={() => (hoveredBanner = 'requests')}
				onmouseleave={() => (hoveredBanner = null)}
			>
				<Card
					paper
					seed={53}
					padding="md"
					wobble={hoveredBanner === 'requests' ? 'always' : 'off'}
				>
					<div class="grant-card-inner">
						<div class="grant-left">
							<span class="grant-icon is-secondary" aria-hidden="true">
								<Icon name="repeat" size={22} />
							</span>
							<div class="grant-copy">
								<h2>grant requests</h2>
								<p>need to merge grants or cancel an existing grant?</p>
							</div>
						</div>
						<Button
							variant="secondary"
							size="sm"
							onclick={() => void goto('/shop/requests')}
						>
							Grant Requests
						</Button>
					</div>
				</Card>
			</div>

			<p class="help-line">got an issue? ask in <strong>#unenshittify-help</strong></p>

			{#if !data.shop.eligible}
				<div class="notice">
					<Alert variant="accent">
						only ysws eligible people can order. <a href="/account">your account page</a> shows what hack
						club auth says about you.
					</Alert>
				</div>
			{/if}
		{/if}
	</div>

	{#if data.shop}
		<hr class="perf" />
		<div class="part shop-part">
			{#if data.shop.items.length > 0}
				<ShopDitherList items={data.shop.items} region={selectedRegion} />
			{:else}
				<EmptyState
					icon="store"
					title="nothing in the shop right now"
					description="new things drop every week, so check back soon."
				/>
			{/if}
		</div>
	{/if}
</div>

{#if data.shop && grantDialogOpen}
	<div class="grant-modal-backdrop ui-theme" use:portal transition:fade={{ duration: 160 }}>
		<button
			type="button"
			class="grant-backdrop-btn"
			aria-label="Close dialog"
			tabindex="-1"
			onclick={() => (grantDialogOpen = false)}
		></button>

		<div
			class="grant-split-modal"
			class:is-dragging={sheetDragging}
			bind:this={grantModalEl}
			role="dialog"
			aria-modal="true"
			aria-label="request a hardware grant"
			style:transform={sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined}
			transition:scale={{ start: 0.96, duration: 200, easing: cubicOut }}
		>
			<div class="grant-sheet-handle" aria-hidden="true" use:sheetDrag>
				<span></span>
			</div>

			<canvas
				class="grant-paper-bg"
				use:paperTexture={{
					seed: 707,
					tileWidth: 420,
					tileHeight: 525,
					centered: true
				}}
				aria-hidden="true"
			></canvas>

			<div class="grant-left-pane" use:sheetDrag>
				<div class="grant-left-inner">
					<div class="grant-visual-card">
						<div class="gvc-top">
							<div class="gvc-brand-wrap">
								<img src="/favicon.svg" alt="" class="gvc-logo" />
								<span class="gvc-brand">unenshittify</span>
							</div>
							<strong class="gvc-amount">
								{grantAmountNum > 0 ? `$${grantAmountNum.toFixed(2)}` : '$0.00'}
							</strong>
						</div>

						<div class="gvc-chip-row" aria-hidden="true">
							<svg class="gvc-emv-svg" viewBox="0 0 44 32" fill="none" xmlns="http://www.w3.org/2000/svg">
								<defs>
									<linearGradient id="emvGold" x1="0" y1="0" x2="44" y2="32" gradientUnits="userSpaceOnUse">
										<stop offset="0%" stop-color="#f9e28b" />
										<stop offset="50%" stop-color="#e5b84b" />
										<stop offset="100%" stop-color="#c48f2a" />
									</linearGradient>
								</defs>
								<rect x="1" y="1" width="42" height="30" rx="5" fill="url(#emvGold)" stroke="#8c6216" stroke-width="1.5" />
								<path d="M15 1v30M29 1v30M1 11h14M29 11h14M1 21h14M29 21h14M15 16h14" stroke="#7a5310" stroke-width="1.2" opacity="0.72" />
							</svg>
						</div>

						<div class="gvc-bottom">
							<div class="gvc-holder-block">
								<span class="gvc-label">cardholder</span>
								<strong class="gvc-holder">{data.shop.holderName}</strong>
							</div>
							<span class="gvc-chip">hardware grant</span>
						</div>
					</div>

					<p class="grant-left-note">
						Your card will be issued via
						<a href="https://hcb.hackclub.com/" target="_blank" rel="noopener noreferrer">HCB</a>
						and delivered by email or in your <a href="/shop/orders">orders</a> section. It works
						internationally, and all receipts and invoices must be uploaded to HCB. You can also
						reimburse yourself later.
					</p>
				</div>

				<div class="grant-dither-seam" aria-hidden="true">
					<DitherEdge
						side="right"
						bgColor="transparent"
						color="var(--ui-surface, #fff8f0)"
						midColor="var(--grant-seam-mid, #532985)"
						cellSize={4}
						rows={24}
						layers={5}
						seed={91}
					/>
				</div>
			</div>

			<div class="grant-right-pane">
				<div class="grant-right-content">
					<div class="grant-modal-head">
						<h2>request a hardware grant</h2>
						<button
							type="button"
							class="grant-close-btn"
							aria-label="Close"
							onclick={() => (grantDialogOpen = false)}
						>
							<Icon name="close" size={16} />
						</button>
					</div>

					{#if approvedDesignProjects.length === 0}
						<div class="grant-dialog-body">
							<Alert variant="accent">
								you dont have any hardware projects with an approved design review yet.
							</Alert>
							<div class="grant-modal-foot">
								<Button variant="outline" onclick={() => (grantDialogOpen = false)}>close</Button>
							</div>
						</div>
					{:else}
						<form
							id="grant-request-form"
							method="POST"
							action="?/requestGrant"
							enctype="multipart/form-data"
							class="grant-dialog-body"
							use:enhance={({ formData }) => {
								formData.delete('cartScreenshot');
								for (const file of grantFiles) {
									formData.append('cartScreenshot', file);
								}
								submittingGrant = true;
								return async ({ result, update }) => {
									submittingGrant = false;
									await update();
									if (result.type === 'success') {
										grantDialogOpen = false;
										grantAmount = '';
										grantNote = '';
										grantFiles = [];
									}
								};
							}}
						>
							<input type="hidden" name="projectId" value={grantProjectId} />

							{#if form && 'grantError' in form && form.grantError}
								<Alert variant="danger">{form.grantError}</Alert>
							{/if}

							<Select
								label="project (approved design review)"
								options={projectOptions}
								bind:value={grantProjectId}
								required
							/>

							<Input
								name="amountUsd"
								type="number"
								step="0.01"
								min="1"
								max={currentRolls}
								label="amount (usd · $1 = 1 roll)"
								placeholder="e.g. 25.00"
								disabled={currentRolls <= 0}
								error={grantOverBalance
									? `exceeds your balance (${formatRolls(currentRolls)})`
									: ''}
								hint={!grantOverBalance
									? grantAmountNum > 0
										? `${formatRolls(grantAmountNum)} · ${formatRolls(grantRemainingRolls)} left after`
										: `available: ${formatRolls(currentRolls)}`
									: ''}
								bind:value={() => grantAmount, handleGrantAmountInput}
								required
							/>

							<FileInput
								label="cart screenshots"
								accept="image/png,image/jpeg,image/webp"
								multiple
								bind:files={grantFiles}
								required
							/>

							<Textarea
								name="noteToFulfiller"
								label="note to fulfiller (optional)"
								placeholder="anything helpful about your cart, shipping, or parts..."
								rows={3}
								bind:value={grantNote}
								maxlength={1000}
							/>

							<div class="grant-modal-foot">
								<Button variant="outline" onclick={() => (grantDialogOpen = false)}>cancel</Button>
								<Button
									type="submit"
									variant="primary"
									loading={submittingGrant}
									disabled={!grantProjectId || grantAmountNum <= 0 || grantOverBalance || grantFiles.length === 0}
								>
									request grant
								</Button>
							</div>
						</form>
					{/if}
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	.ui-theme {
		min-width: 0;
		overflow-x: clip;
	}

	.header-part {
		padding-top: 24px;
		padding-bottom: 18px;
	}

	.title-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.title-header h1 {
		font-size: clamp(1.85rem, 7.5vw, 2.75rem);
	}

	@media (min-width: 640px) {
		.title-header h1 {
			font-size: 3.5rem;
		}
	}

	.header-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.region-select-wrap {
		min-width: 155px;
	}

	.header-controls :global(button),
	.grant-banner :global(button),
	.actions :global(button),
	.grant-close-btn,
	.grant-modal-foot :global(button) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 280ms ease-out;
		transition: transform 340ms
			linear(0, 0.35 12%, 0.78 24%, 1.04 40%, 1.06 48%, 0.99 66%, 1.01 80%, 1);
	}

	.header-controls :global(button:active:not(:disabled)),
	.grant-banner :global(button:active:not(:disabled)),
	.actions :global(button:active:not(:disabled)),
	.grant-close-btn:active,
	.grant-modal-foot :global(button:active:not(:disabled)) {
		transform: scale(0.96, 0.94);
		transition: transform 90ms ease-out;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.shop-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 14px;
		margin-top: 8px;
	}

	.shop-count {
		font-size: 0.92rem;
		color: var(--ui-muted);
	}

	.stat-pill {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 2px 9px;
		border-radius: 5px;
		background: var(--ui-surface-muted, #f1e6dc);
		font-size: 0.86rem;
		color: var(--ui-ink);
	}

	.stat-pill.is-rolls {
		background: var(--ui-accent);
	}

	.stat-pill strong {
		font-family: var(--ui-font-heading);
		font-weight: 400;
	}

	.shop-part {
		padding-top: 20px;
	}

	.actions {
		margin-top: 24px;
	}

	.note {
		color: var(--ui-muted);
	}

	.notice {
		margin-top: 16px;
	}

	.grant-banner {
		margin-top: 16px;
	}

	.grant-card-inner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 14px 18px;
	}

	.grant-left {
		display: flex;
		align-items: center;
		gap: 14px;
		min-width: 0;
	}

	.grant-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		flex: none;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-ink, #2b0f54);
	}

	.grant-icon.is-secondary {
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.help-line {
		margin-top: 12px;
		font-size: 0.9rem;
		color: var(--ui-muted);
	}

	.help-line strong {
		font-family: var(--ui-font-heading);
		font-weight: 400;
		color: var(--ui-ink);
	}

	.grant-copy {
		display: grid;
		gap: 3px;
		min-width: 0;
	}

	.grant-copy h2 {
		font-size: 1.15rem;
		line-height: 1.15;
		color: var(--ui-ink);
	}

	.grant-copy p {
		font-size: 0.94rem;
		color: var(--ui-muted);
	}

	.grant-modal-backdrop {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 20px;
		background: rgba(35, 11, 71, 0.48);
		backdrop-filter: blur(4px);
	}

	.grant-backdrop-btn {
		position: absolute;
		inset: 0;
		border: 0;
		background: transparent;
		cursor: default;
	}

	.grant-split-modal {
		position: relative;
		z-index: 1;
		display: grid;
		grid-template-columns: minmax(360px, 1.08fr) minmax(0, 1.12fr);
		width: min(960px, 95vw);
		min-height: 520px;
		max-height: 90vh;
		overflow: hidden;
		--grant-seam-mid: #532985;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: 16px;
		background: var(--ui-surface, #fff8f0);
		box-shadow: 0 22px 60px rgba(24, 6, 48, 0.38);
		transition: transform 280ms ease-out;
		transition: transform 340ms
			linear(0, 0.35 12%, 0.78 24%, 1.04 40%, 1.06 48%, 0.99 66%, 1.01 80%, 1);
	}

	.grant-split-modal.is-dragging {
		transition: none;
	}

	.grant-sheet-handle {
		display: none;
	}

	:global([data-ui-mode='dark']) .grant-split-modal {
		--grant-seam-mid: #221738;
	}

	:global([data-ui-mode='dark']) .grant-left-pane {
		background:
			radial-gradient(circle at 25% 20%, rgba(255, 191, 234, 0.12), transparent 58%),
			radial-gradient(circle at 75% 82%, rgba(124, 77, 178, 0.16), transparent 55%),
			linear-gradient(to right, #180832 0%, #1e0a3c 55%, #291352 84%, #291352 100%);
	}

	.grant-left-pane {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 36px 116px 36px 36px;
		background:
			radial-gradient(circle at 25% 20%, rgba(255, 191, 234, 0.16), transparent 60%),
			radial-gradient(circle at 75% 82%, rgba(124, 77, 178, 0.24), transparent 55%),
			#1e0a3c;
		color: #fff5ed;
	}

	.grant-left-inner {
		position: relative;
		z-index: 3;
		width: 100%;
		max-width: 340px;
		display: grid;
		gap: 16px;
	}

	.grant-visual-card {
		width: 100%;
		aspect-ratio: 1.586 / 1;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: 18px 20px;
		border: 2px solid rgba(255, 191, 234, 0.55);
		border-radius: 14px;
		background:
			linear-gradient(135deg, rgba(255, 191, 234, 0.14) 0%, transparent 48%),
			linear-gradient(155deg, #3c1b6b 0%, #240c47 100%);
		box-shadow:
			0 16px 34px rgba(10, 2, 24, 0.48),
			inset 0 1px 0 rgba(255, 255, 255, 0.14);
	}

	.gvc-chip-row {
		display: flex;
		align-items: center;
	}

	.gvc-emv-svg {
		width: 38px;
		height: 28px;
		display: block;
		filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.35));
	}

	.grant-left-note {
		font-size: 0.8rem;
		line-height: 1.45;
		color: rgba(255, 245, 237, 0.78);
	}

	.grant-left-note a {
		color: #ffbfea;
		text-decoration: underline;
		text-underline-offset: 2px;
		border-radius: 3px;
		padding: 0 2px;
		transition:
			color 0.12s ease,
			background-color 0.12s ease;
	}

	.grant-left-note a:hover,
	.grant-left-note a:focus-visible {
		color: #1e0a3c;
		background: #ffbfea;
	}

	.grant-left-note::selection,
	.grant-left-note a::selection {
		color: #1e0a3c;
		background: #ffbfea;
	}

	.gvc-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.gvc-brand-wrap {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.gvc-logo {
		width: 24px;
		height: 24px;
		object-fit: contain;
		flex: none;
	}

	.gvc-brand {
		font-family: var(--ui-font-heading);
		font-size: 0.98rem;
		letter-spacing: 0.02em;
		color: #fff5ed;
	}

	.gvc-label {
		display: block;
		font-size: 0.68rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: rgba(255, 245, 237, 0.6);
	}

	.gvc-bottom {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 12px;
	}

	.gvc-holder-block {
		flex: 1 1 auto;
		display: grid;
		gap: 3px;
		min-width: 0;
	}

	.gvc-holder {
		font-family: var(--ui-font-heading);
		font-weight: 400;
		font-size: 0.94rem;
		line-height: 1.2;
		color: #fff5ed;
		overflow-wrap: anywhere;
		white-space: normal;
	}

	.gvc-amount {
		font-family: var(--ui-font-heading);
		font-weight: 400;
		font-size: 1.25rem;
		color: #ffbfea;
		flex: none;
	}

	.gvc-chip {
		font-size: 0.7rem;
		letter-spacing: 0.03em;
		padding: 2px 8px;
		border-radius: 999px;
		background: rgba(255, 191, 234, 0.16);
		color: #ffbfea;
		flex: none;
	}

	.grant-dither-seam {
		position: absolute;
		top: 0;
		bottom: 0;
		right: -2px;
		z-index: 1;
		display: flex;
		align-items: stretch;
		pointer-events: none;
		line-height: 0;
	}

	.grant-dither-seam :global(.ui-dither-edge) {
		margin: 0;
		height: 100%;
	}

	.grant-right-pane {
		position: relative;
		overflow-y: auto;
		background: transparent;
	}

	.grant-paper-bg {
		position: absolute;
		inset: 0;
		z-index: 2;
		width: 100%;
		height: 100%;
		display: block;
		pointer-events: none;
		opacity: 0.85;
		-webkit-mask-image: linear-gradient(
			to right,
			transparent 0%,
			transparent 38%,
			rgba(0, 0, 0, 0.35) 44%,
			#000 50%,
			#000 100%
		);
		mask-image: linear-gradient(
			to right,
			transparent 0%,
			transparent 38%,
			rgba(0, 0, 0, 0.35) 44%,
			#000 50%,
			#000 100%
		);
	}

	.grant-right-content {
		position: relative;
		z-index: 3;
		padding: 32px 34px;
		display: grid;
		gap: 18px;
	}

	.grant-modal-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.grant-modal-head h2 {
		font-size: 1.35rem;
		line-height: 1.15;
		color: var(--ui-ink);
	}

	.grant-close-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 30px;
		height: 30px;
		border: 2px solid var(--ui-border, #230b47);
		border-radius: 6px;
		background: var(--ui-surface, #fff8f0);
		color: var(--ui-ink);
		cursor: pointer;
	}

	.grant-dialog-body {
		display: grid;
		gap: 14px;
	}

	.grant-modal-foot {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
		margin-top: 4px;
	}

	@media (max-width: 768px) {
		.shop-part {
			padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px));
		}
	}

	@media (max-width: 720px) {
		.grant-modal-backdrop {
			align-items: flex-end;
			padding: 0;
			overscroll-behavior: contain;
		}

		.grant-split-modal {
			display: flex;
			flex-direction: column;
			width: 100%;
			min-height: 0;
			max-height: 92dvh;
			overflow-y: auto;
			-webkit-overflow-scrolling: touch;
			overscroll-behavior: contain;
			border-radius: 18px 18px 0 0;
			border-bottom: 0;
			border-left: 0;
			border-right: 0;
		}

		.grant-sheet-handle {
			position: sticky;
			top: 0;
			z-index: 10;
			display: flex;
			align-items: center;
			justify-content: center;
			padding: 10px 0 6px;
			background: #1e0a3c;
			flex: none;
			touch-action: none;
		}

		.grant-sheet-handle span {
			width: 42px;
			height: 4px;
			border-radius: 999px;
			background: rgba(255, 191, 234, 0.55);
		}

		.grant-left-pane {
			padding: 10px 20px 20px;
			flex: none;
		}

		.grant-left-inner {
			max-width: 100%;
			gap: 12px;
		}

		.grant-visual-card {
			max-width: 300px;
			margin-inline: auto;
			padding: 14px 16px;
		}

		.grant-dither-seam {
			display: none;
		}

		.grant-right-pane {
			overflow-y: visible;
			flex: 1 0 auto;
		}

		.grant-paper-bg {
			display: none;
		}

		.grant-right-content {
			padding: 20px 18px max(24px, env(safe-area-inset-bottom, 0px));
			background: var(--ui-surface, #fff8f0);
		}

		.grant-close-btn {
			width: 44px;
			height: 44px;
			flex: none;
		}

		.grant-modal-foot {
			display: flex;
			gap: 10px;
		}

		.grant-modal-foot :global(button) {
			flex: 1 1 0;
			min-height: 44px;
		}
	}

	@media (max-width: 639px), (pointer: coarse) {
		.header-controls :global(button),
		.grant-banner :global(button),
		.actions :global(button),
		.grant-close-btn,
		.grant-modal-foot :global(button) {
			min-height: 44px;
		}

		.header-controls :global(select),
		.grant-dialog-body :global(input:not([type='checkbox']):not([type='radio'])),
		.grant-dialog-body :global(textarea),
		.grant-dialog-body :global(select) {
			font-size: max(16px, 1rem);
		}
	}

	@media (max-width: 540px) {
		.header-controls {
			width: 100%;
		}

		.stat-pill.is-rolls {
			min-height: 36px;
		}

		.region-select-wrap {
			min-width: 0;
			flex: 1 1 140px;
		}

		.header-controls :global(button) {
			flex: 1 1 100%;
		}

		.grant-card-inner {
			flex-direction: column;
			align-items: stretch;
		}

		.grant-banner :global(button) {
			width: 100%;
		}

		.grant-copy p {
			overflow-wrap: anywhere;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.header-controls :global(button),
		.grant-banner :global(button),
		.actions :global(button),
		.grant-close-btn,
		.grant-modal-foot :global(button),
		.grant-split-modal {
			transition: none;
		}

		.header-controls :global(button:active:not(:disabled)),
		.grant-banner :global(button:active:not(:disabled)),
		.actions :global(button:active:not(:disabled)),
		.grant-close-btn:active,
		.grant-modal-foot :global(button:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .header-controls :global(button),
	:global([data-ui-motion='reduced']) .grant-banner :global(button),
	:global([data-ui-motion='reduced']) .actions :global(button),
	:global([data-ui-motion='reduced']) .grant-close-btn,
	:global([data-ui-motion='reduced']) .grant-modal-foot :global(button),
	:global([data-ui-motion='reduced']) .grant-split-modal {
		transition: none;
	}

	:global([data-ui-motion='reduced']) .header-controls :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .grant-banner :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .actions :global(button:active:not(:disabled)),
	:global([data-ui-motion='reduced']) .grant-close-btn:active,
	:global([data-ui-motion='reduced']) .grant-modal-foot :global(button:active:not(:disabled)) {
		transform: none;
	}
</style>
