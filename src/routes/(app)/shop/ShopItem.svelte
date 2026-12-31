<!--
	one thing in the shop: its picture, its price and the form to order it. the form changes with
	the kind: where it ships for physical things, how many for grants, and which project and how
	much for parts money. items with options ask which one and what to add first. ordering spends
	rolls, so the kit's dialog asks first
-->
<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import Choices from '#lib/components/Choices.svelte';
	import {
		formatRolls,
		orderLabel,
		orderTotal,
		regionForCountry,
		SHOP_PROBLEMS
	} from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import Checkbox from '#ui/Checkbox.svelte';
	import Dialog from '#ui/Dialog.svelte';
	import Input from '#ui/Input.svelte';
	import NumberStepper from '#ui/NumberStepper.svelte';
	import type { ActionData, PageData } from './$types';

	type Shop = NonNullable<PageData['shop']>;

	interface Props {
		item: Shop['items'][number];
		shop: Shop;
		/** what came back when ordering this item didnt go through, else null */
		failed: NonNullable<ActionData> | null;
	}

	let { item, shop, failed }: Props = $props();

	const uid = $props.id();

	// only changes when this item gets an answer, so another item failing leaves this form alone
	const mine = $derived(failed && 'values' in failed && failed.values ? failed : null);

	// physical things: where it goes. what they typed if their order didnt go through, else the
	// address they gave when they shipped. same names as the ship form
	const ADDRESS_FIELDS = [
		'addressLine1',
		'addressLine2',
		'city',
		'stateProvince',
		'zipCode',
		'country'
	] as const;
	type AddressField = (typeof ADDRESS_FIELDS)[number];

	const start = $derived<Record<AddressField, string>>(
		mine
			? mine.values
			: {
					addressLine1: shop.address?.line1 ?? '',
					addressLine2: shop.address?.line2 ?? '',
					city: shop.address?.city ?? '',
					stateProvince: shop.address?.stateProvince ?? '',
					zipCode: shop.address?.zipCode ?? '',
					country: shop.address?.country ?? ''
				}
	);
	const addressErrors = $derived<Record<string, string>>(mine?.addressErrors ?? {});
	// the fields only open when theres no full address yet, something in it needs fixing, or
	// they ask to change it. otherwise it says where it goes
	let editing = $derived(
		!(start.addressLine1.trim() && start.city.trim() && start.country.trim()) ||
			Object.keys(addressErrors).length > 0
	);
	// a physical thing goes where the address says, so the price follows the country they type
	let country = $derived(start.country);

	const oneLine = (get: (name: AddressField) => string) =>
		ADDRESS_FIELDS.map((name) => get(name).trim())
			.filter(Boolean)
			.join(', ');

	// parts money: the hardware projects with some of their approved bom left
	const openProjects = $derived(shop.partsProjects.filter((project) => project.left > 0));
	let projectId = $derived(mine?.values.projectId || String(openProjects[0]?.id ?? ''));
	const project = $derived(openProjects.find((p) => String(p.id) === projectId) ?? null);

	// how many grants, or how many dollars of parts money (the rest of the bom to start with)
	function startQuantity(): number {
		const typed = Number(mine?.values.quantity) || 0;
		const minQty = Math.max(1, item.minItemQty ?? 1);
		if (item.kind === 'grant') {
			const base = Math.max(typed || minQty, minQty);
			return item.maxItemQty != null ? Math.min(base, item.maxItemQty) : base;
		}
		if (item.kind === 'parts') {
			const left = project?.left ?? 1;
			return Math.min(Math.max(typed || left, minQty), left);
		}
		return minQty;
	}
	let quantity = $derived(startQuantity());

	// the options: exactly one variant (the first to start with) and any add-ons. after an order
	// that didnt go through they come back the way they were picked
	const variants = $derived(item.options.filter((option) => option.kind === 'variant'));
	const addons = $derived(item.options.filter((option) => option.kind === 'addon'));
	let variant = $derived(
		variants.find((option) => option.id === mine?.values.variant)?.id ?? variants[0]?.id ?? ''
	);
	let ticked = $derived<string[]>(mine?.addons ?? []);
	function tick(id: string, on: boolean) {
		ticked = on ? [...ticked, id] : ticked.filter((other) => other !== id);
	}
	// what they picked right now, for the total. the server checks it against the item again
	const picked = $derived(
		item.options.filter((option) =>
			option.kind === 'variant' ? option.id === variant : ticked.includes(option.id)
		)
	);
	const extraText = (option: { extraRolls: string }) =>
		Number(option.extraRolls) > 0 ? `+${formatRolls(Number(option.extraRolls))}` : undefined;

	// with options that cost extra, the price up top is where it starts: the cheapest variant
	// and no add-ons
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

	const region = $derived(item.kind === 'physical' ? regionForCountry(country) : shop.region);
	const price = $derived(item.prices[region]);
	const total = $derived(price === null ? null : orderTotal(price, picked, quantity));
	const priceText = $derived.by(() => {
		if (price === null) return 'not sold in your region';
		if (item.kind === 'parts') return `${formatRolls(price)} per $1`;
		const lowest = formatRolls(orderTotal(price, cheapest ? [cheapest] : [], 1));
		return `${costsMore ? 'from ' : ''}${lowest}${item.kind === 'grant' ? ' each' : ''}`;
	});

	// why the button is off. compared in cents, so 0.1 + 0.2 doesnt look like too much
	const blocked = $derived.by(() => {
		if (total === null) return SHOP_PROBLEMS.not_sold_here;
		if (Math.round(total * 100) > Math.round(shop.rolls * 100))
			return `you have ${formatRolls(shop.rolls)}`;
		if (item.kind === 'parts' && !project) return SHOP_PROBLEMS.no_project;
		return null;
	});

	const dollars = (value: number) => `$${Number.isInteger(value) ? value : value.toFixed(2)}`;

	// what the dialog asks about, with the options they picked
	const what = $derived.by(() => {
		if (item.kind === 'parts')
			return `${dollars(quantity)} of parts money for ${project?.name ?? 'your project'}`;
		return orderLabel(item.name, quantity, item.kind, picked);
	});

	let formEl: HTMLFormElement | undefined = $state();
	let confirming = $state(false);
	let sending = $state(false);
	// the address the dialog shows, read from the form the moment they press order
	let shipsTo = $state('');
	// only true while the dialog's yes sends the form, so that send goes through
	let confirmed = false;

	const submit: SubmitFunction = ({ cancel, formData }) => {
		if (!confirmed) {
			// spending rolls: ask first, the dialog's yes sends it again
			cancel();
			shipsTo = item.kind === 'physical' ? oneLine((name) => String(formData.get(name) ?? '')) : '';
			confirming = true;
			return;
		}
		confirming = false;
		sending = true;
		return async ({ update }) => {
			// a placed order goes on to your orders. if it didnt go through, what they typed stays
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

<section class="part item">
	<div class="top">
		{#if item.imageUrl}
			<img class="picture" src={item.imageUrl} alt="" loading="lazy" decoding="async" />
		{/if}
		<div class="about">
			<h2>{item.name}</h2>
			<p class="price" class:off={price === null}>{priceText}</p>
			<p class="description">{item.description}</p>
		</div>
	</div>

	<!-- no form for people who cant order. the notice at the top says why -->
	{#if shop.eligible && item.kind === 'parts' && openProjects.length === 0}
		<p class="note">
			{shop.partsProjects.length === 0
				? 'parts money opens once a hardware projects design review gets approved.'
				: 'youve got parts money for all of your approved bom. more opens when another design review gets approved.'}
		</p>
	{:else if shop.eligible && (item.kind === 'physical' || price !== null)}
		<form method="POST" action="?/order" class="order" bind:this={formEl} use:enhance={submit}>
			<input type="hidden" name="itemId" value={item.id} />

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
						<!-- the kit's Checkbox has no name or value, so a ticked one sends this -->
						{#if ticked.includes(option.id)}
							<input type="hidden" name="addon" value={option.id} />
						{/if}
					{/each}
				</fieldset>
			{/if}

			{#if item.kind === 'physical'}
				<input type="hidden" name="quantity" value="1" />
				{#if editing}
					<fieldset class="address">
						<legend>where should it go?</legend>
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
							bind:value={country}
							error={addressErrors.country}
							required
							maxlength={100}
						/>
					</fieldset>
				{:else}
					<div class="ships-to">
						<p><span class="label">ships to</span> {oneLine((name) => start[name])}</p>
						<Button variant="outline" wobble="interact" onclick={() => (editing = true)}>
							change the address <span class="sr-only">for {item.name}</span>
						</Button>
					</div>
					{#each ADDRESS_FIELDS as name (name)}
						<input type="hidden" {name} value={start[name]} />
					{/each}
				{/if}
			{:else if item.kind === 'grant'}
				<NumberStepper
					label="how many"
					min={Math.max(1, item.minItemQty ?? 1)}
					max={item.maxItemQty ?? undefined}
					bind:value={quantity}
					wobble="interact"
				/>
				<input type="hidden" name="quantity" value={quantity} />
			{:else}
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
				<NumberStepper
					label="how much, in $"
					min={Math.max(1, item.minItemQty ?? 1)}
					max={item.maxItemQty != null ? Math.min(project?.left ?? 1, item.maxItemQty) : (project?.left ?? 1)}
					bind:value={quantity}
					wobble="interact"
				/>
				<input type="hidden" name="quantity" value={quantity} />
			{/if}

			{#if mine}
				<Alert variant="danger">{mine.problem}</Alert>
			{/if}

			<div class="buy">
				<Button
					type="submit"
					variant="primary"
					wobble="interact"
					loading={sending}
					disabled={blocked !== null}
					aria-describedby="{uid}-total"
				>
					{sending ? 'ordering...' : 'order it'}<span class="sr-only">: {item.name}</span>
				</Button>
				<p class="total" id="{uid}-total" aria-live="polite">
					{#if total !== null}<span class="sum">{formatRolls(total)}</span>{/if}
					{#if blocked}<span class="blocked">{blocked}</span>{/if}
				</p>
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
	{/if}
</section>

<style>
	.item {
		min-width: 0;
		overflow-x: clip;
	}

	.top {
		display: grid;
		gap: 20px;
	}

	.picture {
		display: block;
		width: 100%;
		max-width: min(100%, 320px);
		aspect-ratio: 1;
		object-fit: cover;
		border: var(--ui-border-width) solid var(--ui-border);
		border-radius: var(--ui-radius);
		background: var(--ui-surface-muted);
	}

	.about {
		display: grid;
		gap: 12px;
		justify-items: start;
		min-width: 0;
	}

	h2 {
		font-size: clamp(1.35rem, 5vw, 2rem);
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	/* the price in the pink highlighter, like your rolls up top */
	.price {
		font-family: var(--ui-font-heading);
		background: var(--ui-accent);
		padding: 0 6px;
	}

	.price.off {
		background: none;
		padding: 0;
		color: var(--ui-muted);
	}

	/* keeps the shopkeepers line breaks */
	.description {
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.note,
	.hint,
	.blocked {
		color: var(--ui-muted);
	}

	.note {
		margin-top: 24px;
	}

	.order {
		display: grid;
		gap: 24px;
		margin-top: 32px;
	}

	.address,
	.addons {
		display: grid;
		gap: 16px;
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	/* the checkboxes sit closer, like the hackatime list on the ship form */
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
		gap: 12px;
		justify-items: start;
		overflow-wrap: anywhere;
	}

	.label {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	.buy {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
	}

	.total {
		display: grid;
	}

	.sum {
		font-family: var(--ui-font-heading);
	}

	/* the kit's dialog text is a bit smaller, but these pixel fonts are sharpest at 16px */
	.confirm {
		display: grid;
		gap: 8px;
		font-size: 1rem;
		overflow-wrap: anywhere;
	}

	.item :global(button),
	.item :global(a) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	.item :global(button) {
		transition: transform 280ms ease-out;
		transition: transform 340ms
			linear(0, 0.35 12%, 0.78 24%, 1.04 40%, 1.06 48%, 0.99 66%, 1.01 80%, 1);
	}

	.item :global(button:active:not(:disabled)) {
		transform: scale(0.96, 0.94);
		transition: transform 90ms ease-out;
	}

	@media (max-width: 639px), (pointer: coarse) {
		.item :global(button),
		.item :global(.ui-check),
		.item :global(.choice) {
			min-height: 44px;
		}

		.order :global(input:not([type='checkbox']):not([type='radio'])),
		.order :global(textarea),
		.order :global(select) {
			font-size: max(16px, 1rem);
		}
	}

	@media (max-width: 639px) {
		.buy {
			flex-direction: column;
			align-items: stretch;
		}

		.buy :global(button) {
			width: 100%;
		}
	}

	@media (min-width: 640px) {
		.top:has(.picture) {
			grid-template-columns: 176px minmax(0, 1fr);
			align-items: start;
		}

		.address {
			grid-template-columns: 1fr 1fr;
		}

		.address .hint,
		.address :global(.wide) {
			grid-column: 1 / -1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.item :global(button) {
			transition: none;
		}

		.item :global(button:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .item :global(button) {
		transition: none;
	}

	:global([data-ui-motion='reduced']) .item :global(button:active:not(:disabled)) {
		transform: none;
	}
</style>
