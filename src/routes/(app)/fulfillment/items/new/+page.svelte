<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import type { ShopRegion } from '@prisma/client';
	import { onDestroy, tick } from 'svelte';
	import EmojiInlineInput from '#lib/components/EmojiInlineInput.svelte';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { MAX_SCREENSHOT_BYTES } from '#lib/ships.ts';
	import {
		ITEM_KINDS,
		KIND_LABELS,
		MAX_OPTIONS,
		OPTION_NAME_MAX,
		REGION_LABELS,
		SHOP_REGIONS,
		formatRolls,
		isPrice,
		optionField,
		type OptionKind
	} from '#lib/shop.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import DropdownMenu, { type DropdownMenuItem } from '#ui/DropdownMenu.svelte';
	import Icon from '#ui/Icon.svelte';
	import Switch from '#ui/Switch.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type OptionRow = {
		key: string;
		id: string;
		name: string;
		extra: string;
	};

	function extractOptions(
		source: Record<string, string | undefined>,
		kind: OptionKind
	): OptionRow[] {
		const rows: OptionRow[] = [];
		for (let i = 0; source[optionField(kind, i, 'name')] !== undefined; i++) {
			rows.push({
				key: `${kind}-${i}-${source[optionField(kind, i, 'id')] ?? ''}`,
				id: source[optionField(kind, i, 'id')] ?? '',
				name: source[optionField(kind, i, 'name')] ?? '',
				extra: source[optionField(kind, i, 'extra')] ?? ''
			});
		}
		return rows;
	}

	function extractPrices(source: Record<string, string | undefined>): Record<ShopRegion, string> {
		return Object.fromEntries(
			SHOP_REGIONS.map((region) => [region, source[`price_${region}`] ?? ''])
		) as Record<ShopRegion, string>;
	}

	const baseValues = $derived((form?.values ?? data.values) as Record<string, string | undefined>);
	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);

	let draftName = $derived(baseValues.name ?? '');
	let draftDescription = $derived(baseValues.description ?? '');
	let draftKind = $derived(baseValues.kind || 'physical');
	let draftActive = $derived(baseValues.isActive === 'on');
	let draftMinQty = $derived(baseValues.minItemQty ?? '1');
	let draftMaxQty = $derived(baseValues.maxItemQty ?? '');
	let draftPrices = $derived<Record<ShopRegion, string>>(extractPrices(baseValues));
	let draftVariants = $derived<OptionRow[]>(extractOptions(baseValues, 'variant'));
	let draftAddons = $derived<OptionRow[]>(extractOptions(baseValues, 'addon'));

	let editingField = $state<'name' | 'description' | 'minQty' | 'maxQty' | null>(null);
	let minQtyInputVal = $state('');
	let maxQtyInputVal = $state('');
	let editingRegion = $state<ShopRegion | null>(null);
	let regionInputVal = $state('');

	let editingOptionPart = $state<{
		kind: OptionKind;
		key: string;
		part: 'name' | 'extra';
		value: string;
	} | null>(null);
	let addingOption = $state<{ kind: OptionKind; value: string } | null>(null);

	let pictureInputEl: HTMLInputElement | undefined = $state();
	let coverPreview = $state('');
	let pickProblem = $state('');
	let sending = $state(false);

	onDestroy(() => {
		if (coverPreview) URL.revokeObjectURL(coverPreview);
	});

	const kindShort = $derived(
		(KIND_LABELS[draftKind as keyof typeof KIND_LABELS] ?? draftKind).split(': ')[0]
	);

	const kindMenuItems = $derived<DropdownMenuItem[]>(
		ITEM_KINDS.map((k) => {
			const [label] = KIND_LABELS[k].split(': ');
			return {
				id: k,
				label,
				icon: k === draftKind ? 'check' : undefined
			};
		})
	);

	const firstPrice = $derived(
		SHOP_REGIONS.map((region) => draftPrices[region].trim()).find((p) => p !== '') ?? ''
	);
	const emptyRegions = $derived(SHOP_REGIONS.filter((region) => draftPrices[region].trim() === ''));

	const errorList = $derived(
		[pickProblem, ...Object.values(errors)].filter((msg): msg is string => Boolean(msg))
	);

	function commitName(nextValue: string) {
		draftName = nextValue.trim();
		editingField = null;
	}

	function commitDescription(nextValue: string) {
		draftDescription = nextValue.trim();
		editingField = null;
	}

	function selectKind(nextKind: string) {
		if ((ITEM_KINDS as readonly string[]).includes(nextKind)) {
			draftKind = nextKind;
		}
	}

	async function startRegionEdit(region: ShopRegion) {
		editingRegion = region;
		regionInputVal = draftPrices[region] ?? '';
		await tick();
		const el = document.getElementById(`inline-price-${region}`) as HTMLInputElement | null;
		el?.focus();
		el?.select();
	}

	function commitRegionEdit(region: ShopRegion) {
		if (editingRegion !== region) return;
		draftPrices = { ...draftPrices, [region]: regionInputVal.trim() };
		editingRegion = null;
	}

	function fillEmptyRegions() {
		if (!isPrice(firstPrice) || emptyRegions.length === 0) return;
		draftPrices = Object.fromEntries(
			SHOP_REGIONS.map((region) => [region, draftPrices[region].trim() || firstPrice])
		) as Record<ShopRegion, string>;
	}

	async function startMinQtyEdit() {
		editingField = 'minQty';
		minQtyInputVal = draftMinQty;
		await tick();
		const el = document.getElementById('inline-min-qty') as HTMLInputElement | null;
		el?.focus();
		el?.select();
	}

	function commitMinQtyEdit() {
		if (editingField !== 'minQty') return;
		draftMinQty = minQtyInputVal.trim() || '1';
		editingField = null;
	}

	async function startMaxQtyEdit() {
		editingField = 'maxQty';
		maxQtyInputVal = draftMaxQty;
		await tick();
		const el = document.getElementById('inline-max-qty') as HTMLInputElement | null;
		el?.focus();
		el?.select();
	}

	function commitMaxQtyEdit() {
		if (editingField !== 'maxQty') return;
		draftMaxQty = maxQtyInputVal.trim();
		editingField = null;
	}

	async function startOptionPartEdit(kind: OptionKind, row: OptionRow, part: 'name' | 'extra') {
		addingOption = null;
		editingOptionPart = {
			kind,
			key: row.key,
			part,
			value: part === 'name' ? row.name : row.extra
		};
		await tick();
		const el = document.getElementById(`inline-opt-${row.key}-${part}`) as HTMLInputElement | null;
		el?.focus();
		el?.select();
	}

	function commitOptionPartEdit() {
		if (!editingOptionPart) return;
		const { kind, key, part, value } = editingOptionPart;
		const cleaned = value.trim();
		editingOptionPart = null;

		const list = kind === 'variant' ? [...draftVariants] : [...draftAddons];
		const idx = list.findIndex((r) => r.key === key);
		if (idx === -1) return;

		if (part === 'name') {
			if (!cleaned) return;
			list[idx] = { ...list[idx], name: cleaned };
		} else {
			list[idx] = { ...list[idx], extra: cleaned };
		}

		if (kind === 'variant') draftVariants = list;
		else draftAddons = list;
	}

	async function startAddOption(kind: OptionKind) {
		editingOptionPart = null;
		addingOption = { kind, value: '' };
		await tick();
		document.getElementById(`inline-add-${kind}`)?.focus();
	}

	function commitAddOption() {
		if (!addingOption) return;
		const { kind, value } = addingOption;
		const cleaned = value.trim();
		addingOption = null;
		if (!cleaned) return;

		const row: OptionRow = {
			key: `${kind}-new-${Date.now()}`,
			id: '',
			name: cleaned,
			extra: '0'
		};
		if (kind === 'variant') draftVariants = [...draftVariants, row];
		else draftAddons = [...draftAddons, row];
	}

	function removeOption(kind: OptionKind, key: string) {
		if (kind === 'variant') {
			draftVariants = draftVariants.filter((r) => r.key !== key);
		} else {
			draftAddons = draftAddons.filter((r) => r.key !== key);
		}
	}

	function onPicturePicked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		pickProblem = '';
		const file = input.files?.[0];
		if (!file) return;
		if (file.size > MAX_SCREENSHOT_BYTES) {
			pickProblem = `${file.name} is over 8 mb. make it smaller and pick again`;
			input.value = '';
			return;
		}
		if (coverPreview) URL.revokeObjectURL(coverPreview);
		coverPreview = URL.createObjectURL(file);
	}

	function optionExtraLabel(kind: OptionKind, extra: string): string {
		const num = Number(extra);
		if (!extra.trim() || !Number.isFinite(num) || num === 0) {
			return kind === 'variant' ? 'base price' : 'free';
		}
		return `+${formatRolls(num)}`;
	}
</script>

<svelte:head>
	<title>add an item · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<form
		id="new-item-form"
		method="POST"
		enctype="multipart/form-data"
		class="sr-only-form"
		use:enhance={() => {
			sending = true;
			return async ({ update }) => {
				await update({ reset: false });
				sending = false;
			};
		}}
	>
		<input type="hidden" name="name" value={draftName} />
		<input type="hidden" name="description" value={draftDescription} />
		<input type="hidden" name="kind" value={draftKind} />
		<input type="hidden" name="minItemQty" value={draftMinQty} />
		<input type="hidden" name="maxItemQty" value={draftMaxQty} />
		{#if draftActive}<input type="hidden" name="isActive" value="on" />{/if}
		{#each SHOP_REGIONS as region (region)}
			<input type="hidden" name="price_{region}" value={draftPrices[region]} />
		{/each}
		{#each draftVariants as row, index (row.key)}
			<input type="hidden" name={optionField('variant', index, 'id')} value={row.id} />
			<input type="hidden" name={optionField('variant', index, 'name')} value={row.name} />
			<input type="hidden" name={optionField('variant', index, 'extra')} value={row.extra} />
		{/each}
		{#each draftAddons as row, index (row.key)}
			<input type="hidden" name={optionField('addon', index, 'id')} value={row.id} />
			<input type="hidden" name={optionField('addon', index, 'name')} value={row.name} />
			<input type="hidden" name={optionField('addon', index, 'extra')} value={row.extra} />
		{/each}
		<input
			bind:this={pictureInputEl}
			type="file"
			name="picture"
			accept="image/png,image/jpeg,image/webp"
			tabindex="-1"
			onchange={onPicturePicked}
		/>
	</form>

	<div class="top-cover-wrap">
		<a href="/fulfillment/items" class="cover-back-btn">
			<Icon name="arrow-left" size={14} />
			<span>back to items</span>
		</a>

		<button
			type="button"
			class="top-cover"
			onclick={() => pictureInputEl?.click()}
			aria-label={coverPreview ? 'change item picture' : 'upload item picture'}
		>
			<div class="cover-visual">
				{#if coverPreview}
					<img src={coverPreview} alt={draftName || 'new item preview'} loading="eager" decoding="async" />
				{:else}
					<div class="media-fallback" aria-hidden="true">
						<span class="cover-empty-prompt">
							<Icon name="image-new" size={28} />
							<span>click to upload item picture</span>
						</span>
					</div>
				{/if}
			</div>

			{#if coverPreview}
				<div class="cover-upload-overlay" aria-hidden="true">
					<span class="cover-upload-pill">
						<Icon name="image-new" size={16} />
						<span>change picture</span>
					</span>
				</div>
			{/if}

			<div class="cover-seam">
				<DitherEdge
					side="bottom"
					bgColor="transparent"
					color="var(--ui-bg, #fff5ed)"
					cellSize={6}
					rows={18}
					layers={5}
					seed={91}
				/>
			</div>
		</button>
	</div>

	<div class="part header-part">
		<div class="meta-bar">
			<div class="meta-pills">
				<Badge variant="accent" size="sm">new item</Badge>

				<DropdownMenu
					label={kindShort}
					items={kindMenuItems}
					placement="bottom-start"
					size="sm"
					torn
					onSelect={(item) => selectKind(item.id)}
				/>

				<span class="orders-chip">
					<Icon name="store" size={13} />
					<span>click any field below to edit</span>
				</span>
			</div>
		</div>

		<div class="title-row">
			<div class="title-editable-wrap">
				{#if editingField === 'name'}
					<EmojiInlineInput
						tag="h1"
						class="inline-editing"
						value={draftName}
						oncommit={commitName}
						oncancel={() => (editingField = null)}
					/>
				{:else}
					<h1 class="editable-target">
						<button
							type="button"
							class="inline-edit-trigger"
							class:is-empty={!draftName}
							onclick={() => (editingField = 'name')}
							title="Click to name this item"
						>
							<span>
								{#if draftName}
									<EmojiText text={draftName} />
								{:else}
									untitled item — click to name...
								{/if}
							</span>
							<span class="hover-pencil" aria-hidden="true">
								<Icon name="pencil" size={16} />
							</span>
						</button>
					</h1>
				{/if}
			</div>

			<div class="active-switch-wrap">
				<Switch
					bind:checked={draftActive}
					label={draftActive ? 'live in shop' : 'turned off'}
					size="sm"
				/>
			</div>
		</div>

		<div class="desc-wrap">
			{#if editingField === 'description'}
				<EmojiInlineInput
					class="item-desc inline-editing"
					value={draftDescription}
					multiline
					oncommit={commitDescription}
					oncancel={() => (editingField = null)}
				/>
			{:else}
				<p class="item-desc editable-target">
					<button
						type="button"
						class="inline-edit-trigger"
						class:is-empty={!draftDescription}
						onclick={() => (editingField = 'description')}
						title="Click to add description"
					>
						<span>
							{#if draftDescription}
								<EmojiText text={draftDescription} />
							{:else}
								add a description for makers...
							{/if}
						</span>
						<span class="hover-pencil" aria-hidden="true">
							<Icon name="pencil" size={14} />
						</span>
					</button>
				</p>
			{/if}
		</div>

		{#if !data.uploadsOpen}
			<div class="notice">
				<Alert>picture uploads arent set up yet, so items cant be added. ask an admin.</Alert>
			</div>
		{/if}

		{#if errorList.length > 0}
			<div class="notice">
				<Alert variant="danger">
					{errorList[0]}
				</Alert>
			</div>
		{/if}

		<div class="item-grid">
			<div class="main-col">
				{#if draftKind === 'parts'}
					<Card paper seed={19} padding="md" wobble="interact">
						<div class="parts-note">
							<div class="section-head">
								<Icon name="sliders" size={16} />
								<h2>parts money</h2>
							</div>
							<p class="hint">
								makers pick one of their approved hardware projects and enter how many dollars of
								parts money they need. parts items dont use variants or add-ons.
							</p>
						</div>
					</Card>
				{:else}
					<div class="options-split">
						{#each [
							{
								kind: 'variant' as OptionKind,
								title: 'variants',
								icon: 'label' as const,
								subtitle: 'pick one · 0 = base',
								rows: draftVariants,
								seed: 19
							},
							{
								kind: 'addon' as OptionKind,
								title: 'add-ons',
								icon: 'gift' as const,
								subtitle: 'optional extras',
								rows: draftAddons,
								seed: 23
							}
						] as group (group.kind)}
							<Card paper seed={group.seed} padding="md" wobble="interact">
								<div class="card-stack">
									<div class="card-head-row">
										<div>
											<div class="section-head">
												<Icon name={group.icon} size={15} />
												<h2>{group.title}</h2>
											</div>
											<p class="hint">{group.subtitle}</p>
										</div>
										{#if group.rows.length < MAX_OPTIONS}
											<Button
												variant="outline"
												size="sm"
												wobble="interact"
												onclick={() => void startAddOption(group.kind)}
											>
												<Icon name="plus" size={13} />
												<span>add</span>
											</Button>
										{/if}
									</div>

									{#if group.rows.length === 0 && addingOption?.kind !== group.kind}
										<p class="empty-note">none yet — click add.</p>
									{:else}
										<ul class="option-rows">
											{#each group.rows as row (row.key)}
												{@const editingName =
													editingOptionPart?.kind === group.kind &&
													editingOptionPart.key === row.key &&
													editingOptionPart.part === 'name'}
												{@const editingExtra =
													editingOptionPart?.kind === group.kind &&
													editingOptionPart.key === row.key &&
													editingOptionPart.part === 'extra'}
												<li class="option-item-row">
													<div class="option-left">
														{#if editingName && editingOptionPart}
															<input
																id="inline-opt-{row.key}-name"
																class="bare-inline-input"
																type="text"
																maxlength={OPTION_NAME_MAX}
																bind:value={editingOptionPart.value}
																onblur={commitOptionPartEdit}
																onkeydown={(e) => {
																	if (e.key === 'Enter') {
																		e.preventDefault();
																		commitOptionPartEdit();
																	} else if (e.key === 'Escape') {
																		editingOptionPart = null;
																	}
																}}
															/>
														{:else}
															<button
																type="button"
																class="inline-text-btn"
																onclick={() => void startOptionPartEdit(group.kind, row, 'name')}
																title="Click to rename"
															>
																<span class="option-name"><EmojiText text={row.name} /></span>
																<span class="hover-pencil" aria-hidden="true">
																	<Icon name="pencil" size={12} />
																</span>
															</button>
														{/if}
													</div>

													<div class="option-right">
														{#if editingExtra && editingOptionPart}
															<input
																id="inline-opt-{row.key}-extra"
																class="bare-inline-price"
																type="text"
																inputmode="decimal"
																placeholder="0"
																maxlength={10}
																bind:value={editingOptionPart.value}
																onblur={commitOptionPartEdit}
																onkeydown={(e) => {
																	if (e.key === 'Enter') {
																		e.preventDefault();
																		commitOptionPartEdit();
																	} else if (e.key === 'Escape') {
																		editingOptionPart = null;
																	}
																}}
															/>
														{:else}
															<button
																type="button"
																class="inline-extra-btn"
																onclick={() => void startOptionPartEdit(group.kind, row, 'extra')}
																title="Click to change extra rolls (0 = base price)"
															>
																<span>{optionExtraLabel(group.kind, row.extra)}</span>
															</button>
														{/if}

														<button
															type="button"
															class="option-remove-btn"
															aria-label="remove {row.name}"
															onclick={() => removeOption(group.kind, row.key)}
														>
															<Icon name="trash" size={14} />
														</button>
													</div>
												</li>
											{/each}

											{#if addingOption?.kind === group.kind}
												<li class="option-item-row is-adding">
													<input
														id="inline-add-{group.kind}"
														class="bare-inline-input"
														type="text"
														placeholder="{group.kind} name..."
														maxlength={OPTION_NAME_MAX}
														bind:value={addingOption.value}
														onblur={commitAddOption}
														onkeydown={(e) => {
															if (e.key === 'Enter') {
																e.preventDefault();
																commitAddOption();
															} else if (e.key === 'Escape') {
																addingOption = null;
															}
														}}
													/>
												</li>
											{/if}
										</ul>
									{/if}
								</div>
							</Card>
						{/each}
					</div>
				{/if}
			</div>

			<aside class="pricing-col">
				<Card paper seed={29} padding="md" wobble="interact">
					<div class="card-stack">
						<div>
							<div class="section-head">
								<Icon name="coins" size={16} />
								<h2>price in rolls</h2>
							</div>
							<p class="hint">
								{#if draftKind === 'parts'}set 1 for 1 roll per $1.{/if}
								click a region to edit. blank means not sold there.
							</p>
						</div>

						<ul class="region-rows">
							{#each SHOP_REGIONS as region (region)}
								{@const raw = (draftPrices[region] ?? '').trim()}
								{@const parsed = Number(raw)}
								{@const formatted = raw !== '' && Number.isFinite(parsed) ? formatRolls(parsed) : null}
								<li>
									<span class="region-label">
										<Icon name="globe" size={13} />
										<span>{REGION_LABELS[region]}</span>
									</span>
									{#if editingRegion === region}
										<span class="inline-price-wrap">
											<input
												id="inline-price-{region}"
												class="bare-inline-price"
												type="text"
												inputmode="decimal"
												placeholder="not sold"
												maxlength={10}
												bind:value={regionInputVal}
												onblur={() => commitRegionEdit(region)}
												onkeydown={(e) => {
													if (e.key === 'Enter') {
														e.preventDefault();
														commitRegionEdit(region);
													} else if (e.key === 'Escape') {
														editingRegion = null;
													}
												}}
											/>
											<span class="inline-price-unit">rolls</span>
										</span>
									{:else}
										<button
											type="button"
											class="price-trigger"
											class:is-blank={!formatted}
											onclick={() => void startRegionEdit(region)}
											title="Click to edit {REGION_LABELS[region]} price"
										>
											<span>{formatted ?? 'not sold'}</span>
											<span class="hover-pencil" aria-hidden="true">
												<Icon name="pencil" size={12} />
											</span>
										</button>
									{/if}
								</li>
							{/each}
						</ul>

						{#if isPrice(firstPrice) && emptyRegions.length > 0}
							<Button
								variant="outline"
								size="sm"
								wobble="interact"
								onclick={fillEmptyRegions}
							>
								fill {emptyRegions.length === 1
									? 'the empty region'
									: `all ${emptyRegions.length} empty regions`} with {firstPrice}
								{firstPrice === '1' ? 'roll' : 'rolls'}
							</Button>
						{/if}

						<div class="limits-group">
							<div class="limit-row">
								<span class="region-label">
									<Icon name="sliders" size={13} />
									<span>min per order</span>
								</span>
								{#if editingField === 'minQty'}
									<span class="inline-price-wrap">
										<input
											id="inline-min-qty"
											class="bare-inline-price"
											type="text"
											inputmode="numeric"
											placeholder="1"
											maxlength={6}
											bind:value={minQtyInputVal}
											onblur={commitMinQtyEdit}
											onkeydown={(e) => {
												if (e.key === 'Enter') {
													e.preventDefault();
													commitMinQtyEdit();
												} else if (e.key === 'Escape') {
													editingField = null;
												}
											}}
										/>
										<span class="inline-price-unit">min</span>
									</span>
								{:else}
									<button
										type="button"
										class="price-trigger"
										onclick={() => void startMinQtyEdit()}
										title="Click to edit min quantity per order (default 1)"
									>
										<span>{draftMinQty.trim() || '1'} min</span>
										<span class="hover-pencil" aria-hidden="true">
											<Icon name="pencil" size={12} />
										</span>
									</button>
								{/if}
							</div>

							<div class="limit-row">
								<span class="region-label">
									<Icon name="sliders" size={13} />
									<span>max per order</span>
								</span>
								{#if editingField === 'maxQty'}
									<span class="inline-price-wrap">
										<input
											id="inline-max-qty"
											class="bare-inline-price"
											type="text"
											inputmode="numeric"
											placeholder="unlimited"
											maxlength={6}
											bind:value={maxQtyInputVal}
											onblur={commitMaxQtyEdit}
											onkeydown={(e) => {
												if (e.key === 'Enter') {
													e.preventDefault();
													commitMaxQtyEdit();
												} else if (e.key === 'Escape') {
													editingField = null;
												}
											}}
										/>
										<span class="inline-price-unit">max</span>
									</span>
								{:else}
									<button
										type="button"
										class="price-trigger"
										class:is-blank={!draftMaxQty.trim()}
										onclick={() => void startMaxQtyEdit()}
										title="Click to edit max quantity per order (leave blank for unlimited)"
									>
										<span>{draftMaxQty.trim() ? `${draftMaxQty.trim()} max` : 'unlimited'}</span>
										<span class="hover-pencil" aria-hidden="true">
											<Icon name="pencil" size={12} />
										</span>
									</button>
								{/if}
							</div>
						</div>

						<div class="create-actions">
							<Button
								type="submit"
								form="new-item-form"
								variant="primary"
								wobble="interact"
								loading={sending}
							>
								<Icon name="plus" size={15} />
								<span>{sending ? 'adding...' : 'add the item'}</span>
							</Button>
							<Button
								variant="outline"
								wobble="interact"
								onclick={() => void goto('/fulfillment/items')}
							>
								cancel
							</Button>
						</div>
					</div>
				</Card>
			</aside>
		</div>
	</div>
</div>

<style>
	.sr-only-form {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		pointer-events: none;
	}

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

	.top-cover {
		position: relative;
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		aspect-ratio: 21 / 9;
		min-height: 200px;
		max-height: 300px;
		overflow: hidden;
		background: var(--ui-surface-muted, #f1e6dc);
		cursor: pointer;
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

	.cover-empty-prompt {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
	}

	.cover-upload-overlay {
		position: absolute;
		inset: 0;
		z-index: 5;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(20, 10, 36, 0.34);
		opacity: 0;
		transition: opacity 0.15s ease;
	}

	.top-cover:hover .cover-upload-overlay,
	.top-cover:focus-visible .cover-upload-overlay {
		opacity: 1;
	}

	.cover-upload-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 14px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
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

	.meta-pills {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.orders-chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px 18px;
	}

	.title-editable-wrap {
		flex: 1 1 280px;
		min-width: 0;
	}

	.active-switch-wrap {
		flex: none;
	}

	.active-switch-wrap :global(.ui-switch-row) {
		flex-direction: row-reverse;
		align-items: center;
		gap: 10px;
	}

	h1 {
		font-size: 2rem;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	.desc-wrap {
		margin-top: 10px;
		max-width: 68ch;
	}

	.item-desc {
		white-space: pre-line;
		overflow-wrap: anywhere;
		color: var(--ui-muted);
	}

	.inline-edit-trigger {
		display: inline-flex;
		align-items: baseline;
		gap: 8px;
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		max-width: 100%;
	}

	.inline-edit-trigger.is-empty {
		color: var(--ui-muted);
		font-style: italic;
	}

	.hover-pencil {
		display: inline-flex;
		align-items: center;
		color: var(--ui-muted);
		opacity: 0;
		flex: none;
		transition: opacity 0.14s ease;
	}

	.inline-edit-trigger:hover .hover-pencil,
	.inline-edit-trigger:focus-visible .hover-pencil,
	.inline-text-btn:hover .hover-pencil,
	.inline-text-btn:focus-visible .hover-pencil,
	.price-trigger:hover .hover-pencil,
	.price-trigger:focus-visible .hover-pencil {
		opacity: 0.8;
	}

	.notice {
		margin-top: 16px;
	}

	.item-grid {
		display: grid;
		gap: 20px;
		align-items: start;
		margin-top: 24px;
	}

	@media (min-width: 860px) {
		.item-grid {
			grid-template-columns: minmax(0, 1.45fr) minmax(265px, 0.85fr);
		}
	}

	.main-col {
		display: grid;
		gap: 18px;
		min-width: 0;
	}

	.options-split {
		display: grid;
		gap: 18px;
		align-items: start;
	}

	@media (min-width: 640px) {
		.options-split {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.pricing-col {
		min-width: 0;
	}

	@media (min-width: 860px) {
		.pricing-col {
			position: sticky;
			top: 20px;
		}
	}

	.card-stack,
	.parts-note {
		display: grid;
		gap: 14px;
	}

	.card-head-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 10px;
	}

	.section-head {
		display: flex;
		align-items: center;
		gap: 7px;
	}

	h2 {
		font-size: 1.1rem;
		line-height: 1.2;
	}

	.hint,
	.empty-note {
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.empty-note {
		font-style: italic;
	}

	.option-rows,
	.region-rows {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 8px;
	}

	.option-item-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 7px 9px;
		border: 1px dashed color-mix(in srgb, var(--ui-border) 35%, transparent);
		border-radius: 7px;
	}

	.option-item-row:hover {
		background: color-mix(in srgb, var(--ui-surface-muted) 45%, transparent);
	}

	.option-left {
		flex: 1 1 auto;
		min-width: 0;
	}

	.option-right {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		flex: none;
	}

	.inline-text-btn {
		display: inline-flex;
		align-items: baseline;
		gap: 6px;
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		max-width: 100%;
	}

	.option-name {
		font-family: var(--ui-font-heading);
		overflow-wrap: anywhere;
	}

	.inline-extra-btn {
		padding: 2px 7px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 28%, transparent);
		border-radius: 6px;
		background: transparent;
		font-size: 0.8rem;
		color: var(--ui-muted);
		cursor: pointer;
	}

	.inline-extra-btn:hover {
		border-color: var(--ui-border);
		color: var(--ui-ink);
	}

	.bare-inline-input,
	.bare-inline-price {
		border: 0;
		border-bottom: 2px solid var(--ui-accent, #7c5cff);
		border-radius: 0;
		background: transparent;
		color: var(--ui-ink);
		font: inherit;
		padding: 1px 2px;
		outline: none;
	}

	.bare-inline-input {
		width: min(220px, 100%);
		font-family: var(--ui-font-heading);
	}

	.bare-inline-price {
		width: 68px;
		text-align: right;
		font-size: 0.85rem;
	}

	.inline-price-wrap {
		display: inline-flex;
		align-items: baseline;
		gap: 5px;
	}

	.inline-price-unit {
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.option-remove-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 4px;
		border: 0;
		border-radius: 5px;
		background: transparent;
		color: var(--ui-muted);
		cursor: pointer;
	}

	.option-remove-btn:hover {
		color: var(--ui-danger);
		background: color-mix(in srgb, var(--ui-danger) 10%, transparent);
	}

	.region-rows li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 34px;
		padding: 4px 0;
		border-bottom: 1px dashed color-mix(in srgb, var(--ui-border) 22%, transparent);
	}

	.region-rows li:last-child {
		border-bottom: 0;
	}

	.region-label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--ui-muted);
		font-size: 0.9rem;
	}

	.price-trigger {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 8px;
		border: 0;
		border-radius: 6px;
		background: transparent;
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
		color: var(--ui-ink);
		cursor: pointer;
	}

	.price-trigger:hover {
		background: color-mix(in srgb, var(--ui-surface-muted) 65%, transparent);
	}

	.price-trigger.is-blank {
		font-family: inherit;
		font-style: italic;
		color: var(--ui-muted);
	}

	.limits-group {
		display: grid;
		gap: 8px;
		padding-top: 12px;
		margin-top: 2px;
		border-top: 1px dashed color-mix(in srgb, var(--ui-border) 30%, transparent);
	}

	.limit-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.create-actions {
		display: grid;
		gap: 10px;
		padding-top: 8px;
		border-top: 1px dashed color-mix(in srgb, var(--ui-border) 30%, transparent);
	}

	.create-actions :global(button) {
		width: 100%;
		justify-content: center;
	}
</style>
