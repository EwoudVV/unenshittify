<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHECK, ICON_CHEVRON_DOWN } from './builtin-icons.ts';
	import { firstEnabledIndex, joinIds, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	export interface SelectOption {
		value: string;
		label: string;
		disabled?: boolean;
	}

	interface Props {
		value?: string;
		options: SelectOption[];
		placeholder?: string;
		label?: string;
		hint?: string;
		error?: string;
		size?: 'sm' | 'md' | 'lg';
		disabled?: boolean;
		required?: boolean;
		wobble?: WobbleMode;
		id?: string;
		class?: string;
	}

	let {
		value = $bindable(''),
		options,
		placeholder = 'Select an option...',
		label = '',
		hint = '',
		error = '',
		size = 'md',
		disabled = false,
		required = false,
		wobble = 'off',
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const selectId = $derived(customId ?? autoId);

	let open = $state(false);
	let highlighted = $state(-1);
	let rootEl: HTMLDivElement | undefined = $state();
	let triggerEl: HTMLButtonElement | undefined = $state();
	let listboxEl: HTMLUListElement | undefined = $state();
	let menuW = $state(0);
	let menuH = $state(0);
	const wob = createWobbleState(() => wobble);

	let typeaheadBuffer = '';
	let typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

	const labelId = $derived(label ? `${selectId}-label` : undefined);
	const valueId = $derived(`${selectId}-value`);
	const describedBy = $derived(
		joinIds(error ? `${selectId}-error` : hint ? `${selectId}-hint` : undefined)
	);
	const activeOptionId = $derived(
		open && highlighted >= 0 && options[highlighted] ? `${selectId}-opt-${highlighted}` : undefined
	);

	const selectedOption = $derived(options.find((o) => o.value === value));
	const tearPath = $derived(
		menuW && menuH ? outline(menuW, menuH, 42, 0, { jitter: 0, radius: 10, tear: 14 }) : ''
	);

	function isOptionDisabled(index: number): boolean {
		return Boolean(options[index]?.disabled);
	}

	function openMenu() {
		if (disabled) return;
		open = true;
		const idx = options.findIndex((o) => o.value === value && !o.disabled);
		highlighted = idx >= 0 ? idx : firstEnabledIndex(options.length, isOptionDisabled);
	}

	function toggle() {
		if (disabled) return;
		if (open) {
			open = false;
		} else {
			openMenu();
		}
	}

	function choose(opt: SelectOption) {
		if (opt.disabled) return;
		value = opt.value;
		open = false;
		triggerEl?.focus();
	}

	function findTypeaheadIndex(query: string, start: number): number {
		for (let offset = 0; offset < options.length; offset++) {
			const idx = (start + offset) % options.length;
			const opt = options[idx];
			if (!opt.disabled && opt.label.toLowerCase().startsWith(query)) {
				return idx;
			}
		}
		return -1;
	}

	function onKeyDown(e: KeyboardEvent) {
		if (disabled) return;
		if (e.key === 'Escape') {
			if (open) {
				e.preventDefault();
				e.stopPropagation();
				open = false;
				triggerEl?.focus();
			}
			return;
		}
		if (e.key === 'Tab') {
			if (open) open = false;
			return;
		}
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			wob.onkeydown(true);
			if (!open) {
				openMenu();
			} else if (highlighted >= 0 && options[highlighted] && !options[highlighted].disabled) {
				choose(options[highlighted]);
			}
			return;
		}
		if (e.key === 'Home') {
			e.preventDefault();
			wob.onkeydown(false);
			if (!open) open = true;
			highlighted = firstEnabledIndex(options.length, isOptionDisabled);
			return;
		}
		if (e.key === 'End') {
			e.preventDefault();
			wob.onkeydown(false);
			if (!open) open = true;
			highlighted = lastEnabledIndex(options.length, isOptionDisabled);
			return;
		}
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			wob.onkeydown(false);
			if (!open) {
				openMenu();
				return;
			}
			const dir = e.key === 'ArrowDown' ? 1 : -1;
			const next = nextEnabledIndex(options.length, highlighted, dir, isOptionDisabled);
			if (next >= 0) highlighted = next;
			return;
		}
		if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
			e.preventDefault();
			clearTimeout(typeaheadTimer);
			const char = e.key.toLowerCase();
			typeaheadBuffer += char;
			typeaheadTimer = setTimeout(() => {
				typeaheadBuffer = '';
			}, 500);
			const start = open && highlighted >= 0 ? (highlighted + 1) % options.length : 0;
			let match = findTypeaheadIndex(typeaheadBuffer, start);
			if (match < 0 && typeaheadBuffer.length > 1) {
				typeaheadBuffer = char;
				match = findTypeaheadIndex(typeaheadBuffer, start);
			}
			if (match >= 0) {
				if (!open) open = true;
				highlighted = match;
			}
		}
	}

	$effect(() => {
		if (!open || highlighted < 0 || !listboxEl) return;
		const optEl = listboxEl.querySelector<HTMLElement>(
			`#${CSS.escape(`${selectId}-opt-${highlighted}`)}`
		);
		optEl?.scrollIntoView({ block: 'nearest' });
	});

	$effect(() => {
		if (!open) return;
		const onDocClick = (e: MouseEvent) => {
			if (rootEl && !rootEl.contains(e.target as Node)) open = false;
		};
		document.addEventListener('mousedown', onDocClick);
		return () => {
			document.removeEventListener('mousedown', onDocClick);
			clearTimeout(typeaheadTimer);
		};
	});
</script>

<div class="ui-field {className}" bind:this={rootEl}>
	{#if label}
		<label id={labelId} class="ui-label" for={selectId}>
			{label}
			{#if required}<span class="ui-req" aria-hidden="true">*</span>{/if}
		</label>
	{/if}

	<div class="ui-select-wrap">
		<button
			bind:this={triggerEl}
			id={selectId}
			type="button"
			role="combobox"
			aria-expanded={open}
			aria-haspopup="listbox"
			aria-controls="{selectId}-listbox"
			aria-activedescendant={activeOptionId}
			aria-labelledby={labelId ? `${labelId} ${valueId}` : undefined}
			aria-describedby={describedBy}
			aria-required={required || undefined}
			aria-invalid={error ? 'true' : undefined}
			{disabled}
			class="ui-select-trigger ui-select-{size}"
			class:is-invalid={Boolean(error)}
			class:is-open={open}
			class:has-wobble={wob.active}
			onpointerdown={wob.onpointerdown}
			onclick={toggle}
			onkeydown={onKeyDown}
			onkeyup={wob.onkeyup}
		>
			{#if wob.active}
				<Wobble radius={10} jitter={wobble === 'interact' ? 1.0 : 0.75} />
			{/if}
			<span id={valueId} class="ui-select-text" class:is-placeholder={!selectedOption}>
				{selectedOption ? selectedOption.label : placeholder}
			</span>
			<span class="ui-chevron" aria-hidden="true">
				<SvgIcon def={ICON_CHEVRON_DOWN} size={16} />
			</span>
		</button>

		{#if open}
			<!-- Static torn-bottom toilet paper sheet (no wobble animation, no dashed perforation) -->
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
					id="{selectId}-listbox"
					class="ui-listbox"
					role="listbox"
					tabindex="-1"
					aria-labelledby={labelId}
					aria-label={labelId ? undefined : placeholder}
				>
					{#each options as opt, i (opt.value)}
						<li role="none">
							<button
								id="{selectId}-opt-{i}"
								type="button"
								tabindex="-1"
								role="option"
								aria-selected={opt.value === value}
								aria-disabled={opt.disabled ? 'true' : undefined}
								disabled={opt.disabled}
								class="ui-option"
								class:is-selected={opt.value === value}
								class:is-highlighted={i === highlighted}
								onmouseenter={() => {
									if (!opt.disabled) highlighted = i;
								}}
								onclick={() => choose(opt)}
							>
								<span>{opt.label}</span>
								{#if opt.value === value}
									<span class="ui-check" aria-hidden="true">
										<SvgIcon def={ICON_CHECK} size={14} />
									</span>
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</div>

	{#if error}
		<p class="ui-msg ui-msg-error" id="{selectId}-error" role="alert">{error}</p>
	{:else if hint}
		<p class="ui-msg ui-msg-hint" id="{selectId}-hint">{hint}</p>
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

	.ui-select-wrap {
		position: relative;
	}

	.ui-select-trigger {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 0 12px;
		background: var(--fill);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 0.16s ease-out,
			background-color 0.15s ease,
			border-color 0.15s ease,
			box-shadow 0.15s ease;
		transition:
			transform 0.32s
				linear(
					0,
					0.143 8.3%,
					0.415 16.7%,
					0.672 25%,
					0.858 33.3%,
					0.969 41.7%,
					1.022 50%,
					1.038 58.3%,
					1.035 66.7%,
					1.025 75%,
					1.015 83.3%,
					1.007 91.7%,
					1
				),
			background-color 0.15s ease,
			border-color 0.15s ease,
			box-shadow 0.15s ease;
	}

	.ui-select-trigger:active:not(:disabled) {
		transform: scale(0.985, 0.96);
		transition-duration: 0.08s, 0.15s, 0.15s, 0.15s;
		transition-timing-function: ease-out, ease, ease, ease;
	}

	.ui-select-sm {
		height: 36px;
		font-size: 0.875rem;
	}
	.ui-select-md {
		height: 44px;
		font-size: 1rem;
	}
	.ui-select-lg {
		height: 52px;
		font-size: 1.075rem;
	}

	.ui-select-trigger.is-open,
	.ui-select-trigger:focus-visible {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-focus-border, var(--ui-border, #2b0f54));
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent, #ffbfea) 40%, transparent);
	}

	.ui-select-trigger:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-select-trigger.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-select-trigger.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-select-trigger:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.ui-select-text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.ui-select-text.is-placeholder {
		color: var(--ui-muted, #6b4718);
	}

	.ui-chevron {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		flex: none;
		transition: transform 0.15s ease;
	}

	.ui-select-trigger.is-open .ui-chevron {
		transform: rotate(180deg);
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
		max-height: min(240px, 50dvh);
		overflow-y: auto;
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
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
		font-size: 0.95rem;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	@media (max-width: 640px), (pointer: coarse) {
		.ui-select-sm {
			font-size: 16px;
		}
		.ui-select-md {
			font-size: max(16px, 1rem);
		}
		.ui-select-lg {
			font-size: max(16px, 1.075rem);
		}
		.ui-option {
			font-size: max(16px, 0.95rem);
		}
	}

	@media (pointer: coarse) {
		.ui-select-sm,
		.ui-select-md {
			min-height: 44px;
		}
		.ui-option {
			min-height: 44px;
			padding: 10px 12px;
		}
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
