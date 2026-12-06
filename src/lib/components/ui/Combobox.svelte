<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHECK, ICON_CLOSE } from './builtin-icons.ts';
	import { firstEnabledIndex, joinIds, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	export interface ComboboxOption {
		value: string;
		label: string;
		disabled?: boolean;
	}

	interface Props {
		value?: string | string[];
		options: ComboboxOption[];
		multiple?: boolean;
		placeholder?: string;
		label?: string;
		hint?: string;
		error?: string;
		clearable?: boolean;
		disabled?: boolean;
		required?: boolean;
		wobble?: WobbleMode;
		id?: string;
		class?: string;
	}

	let {
		value = $bindable<string | string[]>(''),
		options,
		multiple = false,
		placeholder = 'Search options...',
		label = '',
		hint = '',
		error = '',
		clearable = true,
		disabled = false,
		required = false,
		wobble = 'off',
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const comboId = $derived(customId ?? autoId);

	let open = $state(false);
	let query = $state('');
	let highlighted = $state(-1);
	let rootEl: HTMLDivElement | undefined = $state();
	let inputEl: HTMLInputElement | undefined = $state();
	let listboxEl: HTMLUListElement | undefined = $state();
	let menuW = $state(0);
	let menuH = $state(0);
	const wob = createWobbleState(() => wobble);

	const selectedValues = $derived(
		multiple ? (Array.isArray(value) ? value : value ? [value] : []) : []
	);
	const selectedSingle = $derived(!multiple ? options.find((o) => o.value === value) : undefined);

	const filteredOptions = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return options;
		return options.filter((o) => o.label.toLowerCase().includes(q));
	});

	const labelId = $derived(label ? `${comboId}-label` : undefined);
	const describedBy = $derived(
		joinIds(error ? `${comboId}-error` : hint ? `${comboId}-hint` : undefined)
	);
	const activeOptionId = $derived(
		open && highlighted >= 0 && filteredOptions[highlighted]
			? `${comboId}-opt-${highlighted}`
			: undefined
	);

	const tearPath = $derived(
		menuW && menuH ? outline(menuW, menuH, 42, 0, { jitter: 0, radius: 10, tear: 14 }) : ''
	);

	function isSelected(val: string): boolean {
		return multiple ? selectedValues.includes(val) : value === val;
	}

	function isFilteredDisabled(index: number): boolean {
		return Boolean(filteredOptions[index]?.disabled);
	}

	function openMenu() {
		if (disabled) return;
		open = true;
		const idx = filteredOptions.findIndex((o) => !o.disabled && isSelected(o.value));
		highlighted = idx >= 0 ? idx : firstEnabledIndex(filteredOptions.length, isFilteredDisabled);
	}

	function choose(opt: ComboboxOption) {
		if (opt.disabled) return;
		if (multiple) {
			const cur = selectedValues;
			value = cur.includes(opt.value) ? cur.filter((v) => v !== opt.value) : [...cur, opt.value];
			query = '';
			inputEl?.focus();
		} else {
			value = opt.value;
			query = '';
			open = false;
			inputEl?.focus();
		}
	}

	function removeChip(val: string) {
		if (disabled || !multiple) return;
		value = selectedValues.filter((v) => v !== val);
		inputEl?.focus();
	}

	function clearValue() {
		value = multiple ? [] : '';
		query = '';
		inputEl?.focus();
	}

	function onKeyDown(e: KeyboardEvent) {
		if (disabled) return;
		if (!e.metaKey && !e.ctrlKey && !e.altKey) {
			wob.onkeydown(false);
		}
		if (e.key === 'Escape') {
			if (open) {
				e.preventDefault();
				e.stopPropagation();
				open = false;
				inputEl?.focus();
			}
			return;
		}
		if (e.key === 'Tab') {
			if (open) open = false;
			return;
		}
		if (e.key === 'Backspace' && multiple && !query && selectedValues.length > 0) {
			value = selectedValues.slice(0, -1);
			return;
		}
		if (open && !query && (e.key === 'Home' || e.key === 'End') && filteredOptions.length > 0) {
			e.preventDefault();
			highlighted =
				e.key === 'Home'
					? firstEnabledIndex(filteredOptions.length, isFilteredDisabled)
					: lastEnabledIndex(filteredOptions.length, isFilteredDisabled);
			return;
		}
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!open) {
				openMenu();
				return;
			}
			const list = filteredOptions;
			if (!list.length) return;
			const dir = e.key === 'ArrowDown' ? 1 : -1;
			const next = nextEnabledIndex(list.length, highlighted, dir, isFilteredDisabled);
			if (next >= 0) highlighted = next;
			return;
		}
		if (e.key === 'Enter' && open && highlighted >= 0 && filteredOptions[highlighted]) {
			e.preventDefault();
			choose(filteredOptions[highlighted]);
		}
	}

	function onFocusOut(e: FocusEvent) {
		if (!open || !rootEl) return;
		const nextTarget = e.relatedTarget as Node | null;
		if (nextTarget && !rootEl.contains(nextTarget)) {
			open = false;
		}
	}

	$effect(() => {
		if (!open || highlighted < 0 || !listboxEl) return;
		const optEl = listboxEl.querySelector<HTMLElement>(
			`#${CSS.escape(`${comboId}-opt-${highlighted}`)}`
		);
		optEl?.scrollIntoView({ block: 'nearest' });
	});

	$effect(() => {
		if (!open) return;
		const onDocClick = (e: MouseEvent) => {
			if (rootEl && !rootEl.contains(e.target as Node)) open = false;
		};
		document.addEventListener('mousedown', onDocClick);
		return () => document.removeEventListener('mousedown', onDocClick);
	});
</script>

<div class="ui-field {className}" bind:this={rootEl} onfocusout={onFocusOut}>
	{#if label}
		<label id={labelId} class="ui-label" for={comboId}>
			{label}
			{#if required}<span class="ui-req" aria-hidden="true">*</span>{/if}
		</label>
	{/if}

	<div class="ui-combo-wrap">
		<div
			class="ui-combo-box"
			class:is-open={open}
			class:is-invalid={Boolean(error)}
			class:is-disabled={disabled}
			class:has-wobble={wob.active}
		>
			{#if wob.active}
				<Wobble radius={10} jitter={wobble === 'interact' ? 1.0 : 0.75} />
			{/if}

			{#if multiple}
				{#each selectedValues as val (val)}
					{@const item = options.find((o) => o.value === val)}
					<span class="ui-combo-chip">
						<span>{item ? item.label : val}</span>
						{#if !disabled}
							<button
								type="button"
								class="ui-combo-x"
								onpointerdown={wob.onpointerdown}
								onclick={() => removeChip(val)}
								aria-label="Remove {item ? item.label : val}"
							>
								<SvgIcon def={ICON_CLOSE} size={13} />
							</button>
						{/if}
					</span>
				{/each}
			{/if}

			<input
				bind:this={inputEl}
				id={comboId}
				type="text"
				role="combobox"
				aria-autocomplete="list"
				aria-haspopup="listbox"
				aria-expanded={open}
				aria-controls="{comboId}-listbox"
				aria-activedescendant={activeOptionId}
				aria-describedby={describedBy}
				aria-required={required || undefined}
				aria-invalid={error ? 'true' : undefined}
				autocomplete="off"
				{disabled}
				placeholder={!multiple && selectedSingle ? selectedSingle.label : placeholder}
				bind:value={query}
				onfocus={openMenu}
				oninput={openMenu}
				onpointerdown={() => !disabled && wob.onpointerdown()}
				onkeydown={onKeyDown}
			/>

			{#if clearable && !disabled && (query || (multiple ? selectedValues.length > 0 : Boolean(value)))}
				<button
					type="button"
					class="ui-clear-btn"
					onpointerdown={wob.onpointerdown}
					onclick={clearValue}
					aria-label="Clear selection"
				>
					<SvgIcon def={ICON_CLOSE} size={14} />
				</button>
			{/if}
		</div>

		{#if open}
			<!-- Static torn-bottom toilet paper sheet matching Select.svelte -->
			<div
				class="ui-tp-sheet"
				class:drawn={Boolean(tearPath)}
				bind:clientWidth={menuW}
				bind:clientHeight={menuH}
			>
				{#if tearPath}
					<svg
						class="ui-tp-outline"
						width={menuW}
						height={menuH}
						viewBox="0 0 {menuW} {menuH}"
						aria-hidden="true"
					>
						<path d={tearPath} />
					</svg>
				{/if}
				<ul
					bind:this={listboxEl}
					id="{comboId}-listbox"
					class="ui-listbox"
					role="listbox"
					tabindex="-1"
					aria-multiselectable={multiple || undefined}
					aria-labelledby={labelId}
					aria-label={labelId ? undefined : placeholder}
				>
					{#if filteredOptions.length === 0}
						<li class="ui-empty">No matches for "{query}"</li>
					{:else}
						{#each filteredOptions as opt, i (opt.value)}
							<li role="none">
								<button
									id="{comboId}-opt-{i}"
									type="button"
									tabindex="-1"
									role="option"
									aria-selected={isSelected(opt.value)}
									aria-disabled={opt.disabled ? 'true' : undefined}
									disabled={opt.disabled}
									class="ui-option"
									class:is-selected={isSelected(opt.value)}
									class:is-highlighted={i === highlighted}
									onmouseenter={() => {
										if (!opt.disabled) highlighted = i;
									}}
									onclick={() => choose(opt)}
								>
									<span>{opt.label}</span>
									{#if isSelected(opt.value)}
										<span class="ui-check" aria-hidden="true">
											<SvgIcon def={ICON_CHECK} size={14} />
										</span>
									{/if}
								</button>
							</li>
						{/each}
					{/if}
				</ul>
			</div>
		{/if}
	</div>

	{#if error}
		<p class="ui-msg ui-msg-error" id="{comboId}-error" role="alert">{error}</p>
	{:else if hint}
		<p class="ui-msg ui-msg-hint" id="{comboId}-hint">{hint}</p>
	{/if}
</div>

<style>
	.ui-field {
		display: grid;
		gap: 6px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-req {
		color: var(--ui-danger, #c62828);
	}

	.ui-combo-wrap {
		position: relative;
	}

	.ui-combo-box {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 6px 10px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
	}

	.ui-combo-box.is-open,
	.ui-combo-box:focus-within {
		--wobble-stroke: var(--ui-focus-border, var(--ui-border, #2b0f54));
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent, #ffbfea) 40%, transparent);
	}

	.ui-combo-box:has(:focus-visible):not(.is-disabled) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-combo-box.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-combo-box.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-combo-box.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.ui-combo-chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 2px 6px 2px 9px;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		border: 1.5px solid var(--ui-selected-border, var(--ui-border, #2b0f54));
		border-radius: var(--ui-radius-pill, 9999px);
		font-size: 0.8rem;
		font-weight: 600;
	}

	.ui-combo-x,
	.ui-clear-btn {
		border: 0;
		background: transparent;
		color: inherit;
		font-size: 1rem;
		line-height: 1;
		padding: 0 3px;
		cursor: pointer;
	}

	input {
		flex: 1;
		min-width: 110px;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		font-size: 0.95rem;
		outline: none;
	}

	input::placeholder {
		color: var(--ui-muted, #6b4718);
		opacity: 0.85;
	}

	.ui-tp-sheet {
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		right: 0;
		z-index: 40;
		isolation: isolate;
		padding: 5px 5px 19px;
		background: var(--ui-surface, #ffffff);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius, 10px);
		filter: drop-shadow(0 10px 22px rgba(0, 0, 0, 0.2));
	}

	.ui-tp-sheet.drawn {
		background: none;
		border-color: transparent;
	}

	.ui-tp-outline {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-tp-outline path {
		fill: var(--ui-surface, #ffffff);
		stroke: var(--ui-border, #2b0f54);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-listbox {
		margin: 0;
		padding: 0;
		list-style: none;
		max-height: 210px;
		overflow-y: auto;
	}

	.ui-empty {
		padding: 10px 12px;
		font-size: 0.88rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-option {
		width: 100%;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		text-align: left;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 10px;
		border-radius: var(--ui-radius-sm, 7px);
		font-size: 0.94rem;
		cursor: pointer;
	}

	.ui-option.is-highlighted {
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.ui-option.is-selected {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-weight: 600;
	}

	.ui-option:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.ui-check {
		font-weight: 700;
	}

	.ui-msg {
		margin: 0;
		font-size: 0.82rem;
	}
	.ui-msg-hint {
		color: var(--ui-muted, #6b4718);
	}
	.ui-msg-error {
		color: var(--ui-danger, #c62828);
		font-weight: 600;
	}
</style>
