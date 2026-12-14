<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import Choices from '#lib/components/Choices.svelte';
	import {
		formatRolls,
		orderLabel,
		orderTotal,
		REGION_LABELS,
		regionForCountry,
		SHOP_PROBLEMS
	} from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Checkbox from '#ui/Checkbox.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import NumberStepper from '#ui/NumberStepper.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const shop = $derived(data.shop);
	const item = $derived(data.item);
	const uid = $props.id();

	const mine = $derived(form?.itemId === item.id ? form : null);

	const ADDRESS_FIELDS = [
		'addressLine1',
		'addressLine2',
		'city',
		'stateProvince',
		'zipCode',
		'country'
	] as const;
	type AddressField = (typeof ADDRESS_FIELDS)[number];

	const savedAddress = $derived<Record<AddressField, string>>({
		addressLine1: shop.address?.line1 ?? '',
		addressLine2: shop.address?.line2 ?? '',
		city: shop.address?.city ?? '',
		stateProvince: shop.address?.stateProvince ?? '',
		zipCode: shop.address?.zipCode ?? '',
		country: shop.address?.country ?? ''
	});
	const hasSavedAddress = $derived(
		Boolean(
			savedAddress.addressLine1.trim() &&
				savedAddress.city.trim() &&
				savedAddress.country.trim()
		)
	);

	const start = $derived<Record<AddressField, string>>(mine ? mine.values : savedAddress);
	const addressErrors = $derived<Record<string, string>>(mine?.addressErrors ?? {});
	let addressModeOverride = $state<'saved' | 'custom' | null>(null);
	const addressMode = $derived<'saved' | 'custom'>(
		addressModeOverride ??
			(Object.keys(addressErrors).length > 0 || !hasSavedAddress ? 'custom' : 'saved')
	);
	let customCountry = $derived(mine ? mine.values.country : savedAddress.country);
	const country = $derived(
		addressMode === 'saved' && hasSavedAddress ? savedAddress.country : customCountry
	);

	const oneLine = (get: (name: AddressField) => string) =>
		ADDRESS_FIELDS.map((name) => get(name).trim())
			.filter(Boolean)
			.join(', ');

	const openProjects = $derived(shop.partsProjects.filter((project) => project.left > 0));
	let projectId = $derived(mine?.values.projectId || String(openProjects[0]?.id ?? ''));
	const project = $derived(openProjects.find((p) => String(p.id) === projectId) ?? null);

	const minQty = $derived(Math.max(1, item.minItemQty ?? 1));
	const maxQty = $derived(
		item.kind === 'parts'
			? item.maxItemQty != null
				? Math.min(project?.left ?? 1, item.maxItemQty)
				: (project?.left ?? 1)
			: (item.maxItemQty ?? undefined)
	);

	function startQuantity(): number {
		const typed = Number(mine?.values.quantity) || 0;
		if (item.kind === 'parts') {
			const left = maxQty ?? 1;
			return Math.min(Math.max(typed || left, minQty), left);
		}
		const base = Math.max(typed || minQty, minQty);
		return maxQty != null ? Math.min(base, maxQty) : base;
	}
	let quantity = $derived(startQuantity());

	const variants = $derived(item.options.filter((option) => option.kind === 'variant'));
	const addons = $derived(item.options.filter((option) => option.kind === 'addon'));
	let variant = $derived(
		variants.find((option) => option.id === mine?.values.variant)?.id ?? variants[0]?.id ?? ''
	);
	let ticked = $derived<string[]>(mine?.addons ?? []);
	function tick(id: string, on: boolean) {
		ticked = on ? [...ticked, id] : ticked.filter((other) => other !== id);
	}

	const picked = $derived(
		item.options.filter((option) =>
			option.kind === 'variant' ? option.id === variant : ticked.includes(option.id)
		)
	);
	const extraText = (option: { extraRolls: string }) =>
		Number(option.extraRolls) > 0 ? `+${formatRolls(Number(option.extraRolls))}` : undefined;

	const cheapest = $derived(
		variants.reduce<(typeof variants)[number] | null>(
			(low, option) => (low && Number(low.extraRolls) <= Number(option.extraRolls) ? low : option),
			null
		)
	);
	const costsMore = $derived(
		item.options.some(
			(option) =>
				Number(option.extraRolls) >
				(option.kind === 'variant' ? Number(cheapest?.extraRolls ?? 0) : 0)
		)
	);

	const region = $derived(
		item.kind === 'physical' && country.trim() ? regionForCountry(country) : shop.region
	);
	const price = $derived(item.prices[region]);
	const total = $derived(price === null ? null : orderTotal(price, picked, quantity));
	const priceText = $derived.by(() => {
		if (price === null) return 'not sold in your region';
		if (item.kind === 'parts') return `${formatRolls(price)} per $1`;
		const lowest = formatRolls(orderTotal(price, cheapest ? [cheapest] : [], 1));
		return `${costsMore ? 'from ' : ''}${lowest}${item.kind === 'grant' ? ' each' : ''}`;
	});

	const blocked = $derived.by(() => {
		if (!shop.shopUnlocked) return 'shop is locked';
		if (total === null) return SHOP_PROBLEMS.not_sold_here;
		if (item.kind === 'physical' && addressMode === 'saved' && !hasSavedAddress) {
			return 'add a custom address first';
		}
		if (Math.round(total * 100) > Math.round(shop.rolls * 100))
			return `you have ${formatRolls(shop.rolls)}`;
		if (item.kind === 'parts' && !project) return SHOP_PROBLEMS.no_project;
		return null;
	});

	const dollars = (value: number) => `$${Number.isInteger(value) ? value : value.toFixed(2)}`;

	const what = $derived.by(() => {
		if (item.kind === 'parts')
			return `${dollars(quantity)} of parts money for ${project?.name ?? 'your project'}`;
		return orderLabel(item.name, quantity, item.kind, picked);
	});

	const hasLeftConfig = $derived(
		variants.length > 0 || addons.length > 0 || item.kind === 'physical' || item.kind === 'parts'
	);

	let formEl: HTMLFormElement | undefined = $state();
	let confirming = $state(false);
	let sending = $state(false);
	let shipsTo = $state('');
	let confirmed = false;

	const submit: SubmitFunction = ({ cancel, formData }) => {
		if (!confirmed) {
			cancel();
			shipsTo = item.kind === 'physical' ? oneLine((name) => String(formData.get(name) ?? '')) : '';
			confirming = true;
			return;
		}
		confirming = false;
		sending = true;
		return async ({ update }) => {
			await update({ reset: false });
			sending = false;
		};
	};

	function confirm() {
		confirmed = true;
		formEl?.requestSubmit();
		confirmed = false;
	}
</script>

<svelte:head>
	<title>{item.name} · shop · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="top-cover-wrap">
		<a href="/shop" class="cover-back-btn">
			<Icon name="arrow-left" size={14} />
			<span>back to shop</span>
		</a>
		<span class="cover-rolls-pill">your rolls: {formatRolls(shop.rolls)}</span>
		<div class="top-cover">
			<div class="cover-visual">
				{#if item.imageUrl}
					<img src={item.imageUrl} alt={item.name} loading="eager" decoding="async" />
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
					seed={77 + item.id}
				/>
			</div>
		</div>
	</div>

	<div class="part header-part">
		<div class="title-row">
			<h1>{item.name}</h1>
			<span class="price-pill" class:is-off={price === null}>{priceText}</span>
		</div>

		{#if item.description}
			<p class="item-desc">{item.description}</p>
		{/if}

		{#if !shop.shopUnlocked}
			<div class="notice">
				<Alert variant="accent">
					ask in <strong>#unenshittify-help</strong> for the shop to be unlocked after completing a
					build review, along with your project URL.
				</Alert>
			</div>
		{/if}

		{#if !shop.eligible}
			<div class="notice">
				<Alert variant="accent">
					only ysws eligible people can order. <a href="/account">your account page</a> shows what hack
					club auth says about you.
				</Alert>
			</div>
		{/if}

		{#if shop.eligible}
			{#if item.kind === 'parts' && openProjects.length === 0}
				<div class="notice">
					<Card paper seed={31} padding="md" wobble="always">
						<p class="note">
							{shop.partsProjects.length === 0
								? 'parts money opens once a hardware projects design review gets approved.'
								: 'youve got parts money for all of your approved bom. more opens when another design review gets approved.'}
						</p>
					</Card>
				</div>
			{:else if item.kind === 'physical' || price !== null}
				<form method="POST" action="?/order" class="shop-form" bind:this={formEl} use:enhance={submit}>
					<input type="hidden" name="itemId" value={item.id} />
					<input type="hidden" name="quantity" value={quantity} />

					<div class="shop-grid" class:is-single={!hasLeftConfig}>
						{#if hasLeftConfig}
							<div class="config-col">
								{#if variants.length > 0 || addons.length > 0}
									<Card paper seed={19} padding="md" wobble="interact">
										<div class="config-stack">
											{#if variants.length > 0}
												<Choices
													name="variant"
													legend="which one?"
													bind:value={variant}
													options={variants.map((option) => ({
														value: option.id,
														label: option.name,
														hint: extraText(option)
													}))}
												/>
											{/if}

											{#if addons.length > 0}
												<fieldset class="addons">
													<legend>add anything?</legend>
													{#each addons as option (option.id)}
														<Checkbox
															bind:checked={() => ticked.includes(option.id), (on) => tick(option.id, on)}
															label={option.name}
															description={extraText(option)}
															wobble="interact"
														/>
														{#if ticked.includes(option.id)}
															<input type="hidden" name="addon" value={option.id} />
														{/if}
													{/each}
												</fieldset>
											{/if}
										</div>
									</Card>
								{/if}

								{#if item.kind === 'physical'}
									<Card paper seed={23} padding="md" wobble="interact">
										<div class="config-stack">
											<Choices
												name="addressChoice"
												legend="shipping address"
												bind:value={() => addressMode, (v) => (addressModeOverride = v as 'saved' | 'custom')}
												options={[
													{
														value: 'saved',
														label: 'saved address (from hack club)',
														hint: hasSavedAddress
															? oneLine((n) => savedAddress[n])
															: 'no saved address in your account yet'
													},
													{
														value: 'custom',
														label: 'custom address',
														hint: 'enter a different address for this order'
													}
												]}
											/>

											{#if addressMode === 'saved'}
												{#if hasSavedAddress}
													<div class="ships-to">
														<p><span class="label">ships to</span> {oneLine((name) => savedAddress[name])}</p>
													</div>
													{#each ADDRESS_FIELDS as name (name)}
														<input type="hidden" {name} value={savedAddress[name]} />
													{/each}
												{:else}
													<p class="note">no saved address in your account yet — switch to custom address.</p>
												{/if}
											{:else}
												<fieldset class="address">
													<p class="hint">
														for this order only. just the team members who send prizes can see it.
													</p>
													<Input
														class="wide"
														name="addressLine1"
														label="street address"
														autocomplete="address-line1"
														value={start.addressLine1}
														error={addressErrors.addressLine1}
														required
														maxlength={200}
													/>
													<Input
														class="wide"
														name="addressLine2"
														label="apartment, unit or floor"
														autocomplete="address-line2"
														value={start.addressLine2}
														error={addressErrors.addressLine2}
														maxlength={200}
													/>
													<Input
														name="city"
														label="city"
														autocomplete="address-level2"
														value={start.city}
														error={addressErrors.city}
														required
														maxlength={100}
													/>
													<Input
														name="stateProvince"
														label="state or province"
														autocomplete="address-level1"
														value={start.stateProvince}
														error={addressErrors.stateProvince}
														maxlength={100}
													/>
													<Input
														name="zipCode"
														label="zip or postal code"
														autocomplete="postal-code"
														value={start.zipCode}
														error={addressErrors.zipCode}
														maxlength={20}
													/>
													<Input
														name="country"
														label="country"
														autocomplete="country-name"
														bind:value={customCountry}
														error={addressErrors.country}
														required
														maxlength={100}
													/>
												</fieldset>
											{/if}
										</div>
									</Card>
								{:else if item.kind === 'parts'}
									<Card paper seed={29} padding="md" wobble="interact">
										<Choices
											name="projectId"
											legend="which project is it for?"
											bind:value={projectId}
											options={openProjects.map((p) => ({
												value: String(p.id),
												label: p.name,
												hint: `${dollars(p.left)} of its ${dollars(p.bomTotal)} bom left`
											}))}
										/>
									</Card>
								{/if}
							</div>
						{/if}

						<div class="summary-col">
							<Card
								paper
								torn
								tornEdges={['top', 'right', 'bottom', 'left']}
								seed={31}
								padding="md"
								wobble="interact"
							>
								<div class="summary-stack">
									<div class="summary-head">
										<span class="summary-title">order summary</span>
										<span class="summary-region">{REGION_LABELS[region]}</span>
									</div>

									<div class="summary-stepper">
										<NumberStepper
											label={item.kind === 'parts' ? 'amount ($)' : 'count'}
											min={minQty}
											max={maxQty ?? Number.MAX_SAFE_INTEGER}
											bind:value={quantity}
											wobble="interact"
										/>
									</div>

									{#if picked.length > 0}
										<ul class="summary-options">
											{#each picked as opt (opt.id)}
												<li>
													<span>{opt.name}</span>
													{#if Number(opt.extraRolls) > 0}
														<span>+{formatRolls(Number(opt.extraRolls))}</span>
													{/if}
												</li>
											{/each}
										</ul>
									{/if}

									{#if mine}
										<Alert variant="danger">{mine.problem}</Alert>
									{/if}

									<div class="summary-total-row" id="{uid}-total" aria-live="polite">
										<span class="total-label">total</span>
										<span class="total-val">
											{total !== null ? formatRolls(total) : 'unavailable'}
										</span>
									</div>

									{#if blocked}
										<p class="blocked">{blocked}</p>
									{/if}

									<Button
										type="submit"
										variant="primary"
										wobble="interact"
										loading={sending}
										disabled={blocked !== null || !shop.shopUnlocked}
										aria-describedby="{uid}-total"
									>
										{sending ? 'ordering...' : 'order it'}<span class="sr-only">: {item.name}</span>
									</Button>
								</div>
							</Card>
						</div>
					</div>
				</form>

				<Dialog bind:open={confirming} title="spend {formatRolls(total ?? 0)} on {what}?" torn>
					<div class="confirm">
						{#if shipsTo}<p>it ships to {shipsTo}.</p>{/if}
						<p>you can cancel it while its waiting, and the rolls come back.</p>
					</div>
					{#snippet footer()}
						<Button variant="outline" onclick={() => (confirming = false)}>go back</Button>
						<Button variant="primary" wobble="interact" onclick={confirm}>
							yes, spend {formatRolls(total ?? 0)}
						</Button>
					{/snippet}
				</Dialog>
			{:else}
				<div class="notice">
					<Card paper seed={31} padding="md" wobble="always">
						<p class="note">this item isnt sold in your region right now.</p>
					</Card>
				</div>
			{/if}
		{/if}
	</div>
</div>

<style>
	.top-cover-wrap {
		position: relative;
		width: 100%;
	}

	.cover-back-btn {
		position: absolute;
		top: 24px;
		left: 20px;
		z-index: 6;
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
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.cover-back-btn:hover {
		background: var(--ui-surface, #ffffff);
		transform: translateY(-1px);
	}

	.cover-rolls-pill {
		position: absolute;
		top: 24px;
		right: 20px;
		z-index: 6;
		display: inline-flex;
		align-items: center;
		padding: 6px 12px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.88rem;
		line-height: 1.2;
		box-shadow: 0 2px 8px rgba(35, 11, 71, 0.14);
	}

	.top-cover {
		position: relative;
		width: 100%;
		aspect-ratio: 21 / 9;
		min-height: 200px;
		max-height: 310px;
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
		padding-bottom: 48px;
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
		padding-bottom: 32px;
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

	.price-pill {
		flex: none;
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		padding: 4px 10px;
		border-radius: 6px;
		color: var(--ui-ink);
		background: var(--ui-accent);
	}

	.price-pill.is-off {
		background: var(--ui-surface-muted);
		color: var(--ui-muted);
	}

	.item-desc {
		margin-top: 12px;
		white-space: pre-line;
		overflow-wrap: anywhere;
		max-width: 68ch;
		color: var(--ui-muted);
	}

	.notice {
		margin-top: 20px;
	}

	.shop-form {
		margin-top: 24px;
	}

	.shop-grid {
		display: grid;
		gap: 20px;
		align-items: start;
	}

	@media (min-width: 820px) {
		.shop-grid {
			grid-template-columns: minmax(0, 1.35fr) minmax(260px, 0.9fr);
		}

		.shop-grid.is-single {
			grid-template-columns: minmax(0, 420px);
		}
	}

	.config-col {
		display: grid;
		gap: 18px;
		min-width: 0;
	}

	.config-stack {
		display: grid;
		gap: 18px;
	}

	.summary-col {
		min-width: 0;
	}

	.summary-stack {
		display: grid;
		gap: 14px;
	}

	.summary-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.summary-title {
		font-family: var(--ui-font-heading);
		font-size: 1.05rem;
		color: var(--ui-ink);
	}

	.summary-region {
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.summary-options {
		list-style: none;
		margin: 0;
		padding: 10px 0;
		border-top: 1.5px dashed rgba(35, 11, 71, 0.2);
		border-bottom: 1.5px dashed rgba(35, 11, 71, 0.2);
		display: grid;
		gap: 6px;
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.summary-options li {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}

	.summary-total-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}

	.total-label {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	.total-val {
		font-family: var(--ui-font-heading);
		font-size: 1.25rem;
		background: var(--ui-accent);
		padding: 2px 8px;
		border-radius: 5px;
		color: var(--ui-ink);
	}

	.note,
	.hint,
	.blocked {
		color: var(--ui-muted);
		font-size: 0.9rem;
	}

	.address,
	.addons {
		display: grid;
		gap: 14px;
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	.addons {
		gap: 10px;
		overflow-wrap: anywhere;
	}

	legend {
		font-family: var(--ui-font-heading);
		margin-bottom: 8px;
	}

	.ships-to {
		display: grid;
		gap: 8px;
		justify-items: start;
		overflow-wrap: anywhere;
		font-size: 0.94rem;
	}

	.label {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	.confirm {
		display: grid;
		gap: 8px;
		font-size: 1rem;
		overflow-wrap: anywhere;
	}

	@media (min-width: 640px) {
		.address {
			grid-template-columns: 1fr 1fr;
		}

		.address .hint,
		.address :global(.wide) {
			grid-column: 1 / -1;
		}
	}
</style>
