<!--
	the questions about a shop item, for adding one and for editing it (/fulfillment/items).
	the names match parseItemForm in shop.ts, and the picture is a real file input named "picture"
-->
<script lang="ts">
	import type { ShopRegion } from '@prisma/client';
	import { onDestroy, tick } from 'svelte';
	import { MAX_SCREENSHOT_BYTES } from '#lib/ships.ts';
	import {
		isPrice,
		ITEM_KINDS,
		KIND_LABELS,
		MAX_OPTIONS,
		OPTION_NAME_MAX,
		optionField,
		type OptionKind,
		REGION_LABELS,
		SHOP_REGIONS
	} from '#lib/shop.ts';
	import Button from '#ui/Button.svelte';
	import Checkbox from '#ui/Checkbox.svelte';
	import Input from '#ui/Input.svelte';
	import { createWobbleState } from '#ui/wobble.svelte.ts';
	import Choices from './Choices.svelte';
	import Field from './Field.svelte';
	import Wobble from './Wobble.svelte';

	interface Props {
		values: Record<string, string | undefined>;
		errors: Record<string, string | undefined>;
		/** the picture it has now, when editing */
		imageUrl?: string | null;
		/** optional id for the file input so an external cover button can trigger it */
		pictureInputId?: string;
		/** optional callback when a local preview URL changes */
		onPreviewChange?: (url: string) => void;
	}

	let {
		values,
		errors,
		imageUrl = null,
		pictureInputId = 'item-picture-input',
		onPreviewChange
	}: Props = $props();
	const text = (name: string) => values[name] ?? '';

	// what they pick, so the price hint and the hidden isActive input follow it. both start from
	// the values, and start over when the server sends the form back
	let kind = $derived(text('kind'));
	let isActive = $derived(text('isActive') === 'on');

	// the prices as typed, so the fill button can copy one into the empty regions. they start from
	// the values, and start over when the server sends the form back
	let prices = $derived(
		Object.fromEntries(SHOP_REGIONS.map((region) => [region, text(`price_${region}`)])) as Record<
			ShopRegion,
			string
		>
	);
	// the first price typed, in the order the fields show, and the regions still without one
	const firstPrice = $derived(
		SHOP_REGIONS.map((region) => prices[region].trim()).find((price) => price !== '') ?? ''
	);
	const emptyRegions = $derived(SHOP_REGIONS.filter((region) => prices[region].trim() === ''));
	/** most items cost the same everywhere, so this copies the first price into every blank region */
	async function fillEmpty() {
		const filled = emptyRegions[0];
		prices = Object.fromEntries(
			SHOP_REGIONS.map((region) => [region, prices[region].trim() || firstPrice])
		) as Record<ShopRegion, string>;
		// the button goes away once nothing is empty, so focus goes to the first field it filled
		// instead of falling back to the top of the page
		await tick();
		document.getElementById(`price-${filled}`)?.focus();
	}

	// the option rows as typed, so rows can be added and removed. like the prices they start from
	// the values, and start over when the server sends the form back. each row carries its own
	// errors, so they stay next to the right row when a row above it goes away
	type OptionRow = {
		key: string;
		id: string;
		name: string;
		extra: string;
		nameError?: string;
		extraError?: string;
	};
	function rowsFrom(kind: OptionKind): OptionRow[] {
		const rows: OptionRow[] = [];
		const field = (index: number, part: 'id' | 'name' | 'extra') => optionField(kind, index, part);
		for (let index = 0; values[field(index, 'name')] !== undefined; index++) {
			rows.push({
				key: `${kind}-${index}`,
				id: text(field(index, 'id')),
				name: text(field(index, 'name')),
				extra: text(field(index, 'extra')),
				nameError: errors[field(index, 'name')],
				extraError: errors[field(index, 'extra')]
			});
		}
		return rows;
	}
	let optionRows = $derived({ variant: rowsFrom('variant'), addon: rowsFrom('addon') });
	const OPTION_LISTS: { kind: OptionKind; legend: string; one: string; add: string }[] = [
		{ kind: 'variant', legend: 'variants (they pick one)', one: 'variant', add: 'add a variant' },
		{ kind: 'addon', legend: 'add-ons (they pick any)', one: 'add-on', add: 'add an add-on' }
	];

	// new rows get keys the rows from the server never have
	let added = 0;
	async function addRow(kind: OptionKind) {
		const key = `${kind}-new-${added++}`;
		optionRows = {
			...optionRows,
			[kind]: [...optionRows[kind], { key, id: '', name: '', extra: '' }]
		};
		// straight into the new row's name
		await tick();
		document.getElementById(`option-${key}-name`)?.focus();
	}
	async function removeRow(kind: OptionKind, key: string) {
		optionRows = { ...optionRows, [kind]: optionRows[kind].filter((row) => row.key !== key) };
		// the button they pressed is gone, so focus goes to the add button, not the top of the page
		await tick();
		document.getElementById(`option-${kind}-add`)?.focus();
	}
	function editRow(kind: OptionKind, key: string, change: Partial<OptionRow>) {
		optionRows = {
			...optionRows,
			[kind]: optionRows[kind].map((row) => (row.key === key ? { ...row, ...change } : row))
		};
	}

	// KIND_LABELS reads "physical: bought and shipped by ...", so the part before the colon is the name
	const kinds = ITEM_KINDS.map((value) => {
		const [label, ...rest] = KIND_LABELS[value].split(': ');
		return { value, label, hint: rest.join(': ') || undefined };
	});

	// a little preview of the picked picture. over 8 mb gets caught here, before a slow upload
	let preview = $state('');
	let pickProblem = $state('');
	// what the server said about the last picture. picking another one clears it
	let sentProblem = $derived(errors.picture);
	function showPreview(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		if (preview) URL.revokeObjectURL(preview);
		preview = '';
		sentProblem = undefined;
		const file = input.files?.[0];
		if (!file) {
			onPreviewChange?.('');
			return;
		}
		if (file.size > MAX_SCREENSHOT_BYTES) {
			pickProblem = `${file.name} is over 8 mb. make it smaller and pick again`;
			input.value = '';
			onPreviewChange?.('');
			return;
		}
		pickProblem = '';
		preview = URL.createObjectURL(file);
		onPreviewChange?.(preview);
	}
	onDestroy(() => {
		if (preview) URL.revokeObjectURL(preview);
	});
	// the picker wobbles when pressed, like the kit's buttons
	const pickWobble = createWobbleState(() => 'interact');
	const pictureError = $derived(pickProblem || sentProblem);
</script>

<Field name="name" label="name" value={text('name')} error={errors.name} required maxlength={120} />

<Field
	name="description"
	label="description"
	hint="makers see this in the shop"
	value={text('description')}
	error={errors.description}
	multiline
	rows={4}
	required
	maxlength={2000}
/>

<Choices
	name="kind"
	legend="what kind is it?"
	bind:value={() => kind, (value) => (kind = value)}
	error={errors.kind}
	options={kinds}
/>

<div>
	<Checkbox
		bind:checked={() => isActive, (on) => (isActive = on)}
		label="on in the shop"
		description="makers can see and order it while its on. leave it off to get a drop ready."
		wobble="interact"
	/>
	{#if isActive}<input type="hidden" name="isActive" value="on" />{/if}
</div>

<fieldset
	class="prices"
	aria-describedby={errors.prices ? 'prices-hint prices-error' : 'prices-hint'}
>
	<legend>price in rolls</legend>
	<p class="hint" id="prices-hint">
		{#if kind === 'parts'}set 1 everywhere for 1 roll per $1.{/if}
		leave a region blank and it cant be bought there. 1 roll is about $1.
	</p>
	{#if errors.prices}<p class="error" id="prices-error" role="alert">{errors.prices}</p>{/if}
	<div class="regions">
		{#each SHOP_REGIONS as region (region)}
			<div class="region">
				<label for="price-{region}">{REGION_LABELS[region]}</label>
				<Input
					id="price-{region}"
					name="price_{region}"
					inputmode="decimal"
					suffix="rolls"
					maxlength={10}
					bind:value={() => prices[region], (value) => (prices = { ...prices, [region]: value })}
					error={errors[`price_${region}`]}
				/>
			</div>
		{/each}
	</div>
	<!-- only a price the server takes, so a typo doesnt get copied into every region -->
	{#if isPrice(firstPrice) && emptyRegions.length > 0}
		<div class="fill">
			<Button variant="outline" wobble="interact" onclick={fillEmpty}>
				fill {emptyRegions.length === 1
					? 'the empty region'
					: `the ${emptyRegions.length} empty regions`} with {firstPrice}
				{firstPrice === '1' ? 'roll' : 'rolls'}
			</Button>
		</div>
	{/if}
</fieldset>

<!-- parts money is a dollar amount, so it has no options. if some get sent anyway the server says
	so, and then the rows stay up so they can be removed -->
{#if kind !== 'parts' || errors.options}
	<fieldset
		class="options"
		aria-describedby={errors.options ? 'options-hint options-error' : 'options-hint'}
	>
		<legend>options</legend>
		<p class="hint" id="options-hint">
			optional. the extra rolls go on top of the price, the same in every region. blank means no
			extra.
		</p>
		{#if errors.options}
			<p class="error" id="options-error" role="alert">{errors.options}</p>
		{/if}
		{#each OPTION_LISTS as list (list.kind)}
			{@const rows = optionRows[list.kind]}
			{@const listError = errors[`${list.kind}s`]}
			<fieldset
				class="option-list"
				aria-describedby={listError ? `option-${list.kind}-error` : undefined}
			>
				<legend>{list.legend}</legend>
				{#if listError}
					<p class="error" id="option-{list.kind}-error" role="alert">{listError}</p>
				{/if}
				{#each rows as row, index (row.key)}
					<div class="option">
						<!-- the id the server gave it, so an edit keeps it the same option -->
						<input type="hidden" name={optionField(list.kind, index, 'id')} value={row.id} />
						<div class="option-field">
							<label for="option-{row.key}-name">
								name <span class="sr-only">of {list.one} {index + 1}</span>
							</label>
							<Input
								id="option-{row.key}-name"
								name={optionField(list.kind, index, 'name')}
								maxlength={OPTION_NAME_MAX}
								bind:value={() => row.name, (value) => editRow(list.kind, row.key, { name: value })}
								error={row.nameError}
							/>
						</div>
						<div class="option-field">
							<label for="option-{row.key}-extra">
								extra <span class="sr-only">rolls for {list.one} {index + 1}</span>
							</label>
							<!-- top aligned, so an error under the box doesnt push the button down -->
							<div class="with-remove">
								<div class="extra">
									<Input
										id="option-{row.key}-extra"
										name={optionField(list.kind, index, 'extra')}
										inputmode="decimal"
										suffix="rolls"
										placeholder="0"
										maxlength={10}
										bind:value={
											() => row.extra, (value) => editRow(list.kind, row.key, { extra: value })
										}
										error={row.extraError}
									/>
								</div>
								<Button
									variant="outline"
									wobble="interact"
									onclick={() => removeRow(list.kind, row.key)}
								>
									remove <span class="sr-only">{list.one} {index + 1}</span>
								</Button>
							</div>
						</div>
					</div>
				{/each}
				{#if rows.length < MAX_OPTIONS}
					<div>
						<Button
							id="option-{list.kind}-add"
							variant="outline"
							wobble="interact"
							onclick={() => addRow(list.kind)}
						>
							{list.add}
						</Button>
					</div>
				{:else}
					<p class="hint">thats {MAX_OPTIONS}, the most an item can have.</p>
				{/if}
			</fieldset>
		{/each}
	</fieldset>
{/if}

<fieldset class="picture">
	<legend>picture</legend>
	{#if imageUrl}
		<img src={imageUrl} alt="what it shows now" />
	{/if}
	<!-- a real file input, not the kit's FileInput: that one has no name, so the browser
		wouldnt send the file. it sits see-through on top of its label, drawn like the kit's
		outline button -->
	<label
		class="files"
		class:has-wobble={pickWobble.active}
		onpointerdown={pickWobble.onpointerdown}
	>
		{#if pickWobble.active}<Wobble radius={10} jitter={1} />{/if}
		<span>{imageUrl || preview ? 'pick a different picture' : 'pick a picture'}</span>
		<input
			id={pictureInputId}
			type="file"
			name="picture"
			accept="image/png,image/jpeg,image/webp"
			required={!imageUrl}
			onchange={showPreview}
			onkeydown={(event) => {
				if (event.key === 'Enter' || event.key === ' ') pickWobble.onkeydown(false);
			}}
			aria-describedby={pictureError ? 'picture-hint picture-error' : 'picture-hint'}
			aria-invalid={pictureError ? 'true' : undefined}
		/>
	</label>
	<p class="hint" id="picture-hint">
		png, jpg or webp, under 8 mb.{#if imageUrl}{' '}leave it and the picture stays the same.{/if}
	</p>
	{#if preview}<img src={preview} alt="what you picked, not saved yet" />{/if}
	{#if pictureError}<p class="error" id="picture-error" role="alert">{pictureError}</p>{/if}
</fieldset>

<style>
	.hint {
		color: var(--ui-muted);
	}

	/* like the kit's own field errors */
	.error {
		color: var(--ui-danger);
	}

	fieldset {
		display: grid;
		gap: 10px;
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	/* 16px and no fake bold, like the field labels */
	legend {
		font-size: 1rem;
		margin-bottom: 6px;
	}

	/* top aligned, so an error under one box doesnt push down the one next to it */
	.regions {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		align-items: start;
		gap: 16px;
	}

	.region {
		display: grid;
		gap: 6px;
	}

	.fill {
		margin-top: 16px;
	}

	/* the two lists sit a bit apart, so it reads which rows belong to which */
	.options {
		gap: 20px;
	}

	.option-list {
		gap: 16px;
	}

	/* one row: the name, then the extra with its remove button. side by side when theres room */
	.option {
		display: grid;
		align-items: start;
		gap: 12px 16px;
	}

	/* min-width 0 all the way down, so the row fits the card instead of pushing the remove
	   button past its edge */
	.option-field {
		display: grid;
		gap: 6px;
		min-width: 0;
	}

	.with-remove {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		min-width: 0;
	}

	.extra {
		flex: 1;
		min-width: 0;
	}

	/* on its own the kits input is as wide as 20 letters, which is wider than this column */
	.extra :global(input) {
		width: 100%;
	}

	@media (min-width: 640px) {
		.option {
			grid-template-columns: minmax(0, 1fr) minmax(0, 15rem);
		}
	}

	.picture {
		justify-items: start;
	}

	.picture img {
		width: 160px;
		max-width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		border: var(--ui-border-width) solid var(--ui-border);
		border-radius: var(--ui-radius);
		background: var(--ui-surface-muted);
	}

	/* drawn like the kit's outline button, which cant hold a file input */
	.files {
		position: relative;
		isolation: isolate;
		--fill: transparent;
		--wobble-stroke: var(--ui-border);
		--line: var(--ui-border-width);
		--wobble-inset: calc(-0.5 * var(--ui-border-width));
		display: inline-flex;
		align-items: center;
		height: 42px;
		padding: 0 18px;
		background: var(--fill);
		background-clip: padding-box;
		border: var(--ui-border-width) solid var(--wobble-stroke);
		border-radius: var(--ui-radius);
		cursor: pointer;
	}

	.files:hover {
		--fill: var(--ui-surface-muted);
	}

	.files.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.files input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	.files:has(input:focus-visible) {
		outline: 2px dashed var(--ui-ring);
		outline-offset: 3px;
	}
</style>
