<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { firstEnabledIndex, lastEnabledIndex, nextEnabledIndex } from './a11y.ts';
	import { hitTestNearestInGroup, projectSlidingPill, trackPointerDrag } from './drag.ts';
	import Icon, { type PixelIconName } from './Icon.svelte';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	export interface ToggleOption {
		value: string;
		label: string;
		icon?: PixelIconName;
		iconOnly?: boolean;
		disabled?: boolean;
	}

	interface Props {
		value?: string | string[];
		options: ToggleOption[];
		type?: 'single' | 'multiple';
		label?: string;
		size?: 'sm' | 'md' | 'lg';
		disabled?: boolean;
		wobble?: WobbleMode;
		class?: string;
	}

	let {
		value = $bindable<string | string[]>(''),
		options,
		type = 'single',
		label = '',
		size = 'md',
		disabled = false,
		wobble = 'off',
		class: className = ''
	}: Props = $props();

	const labelId = $props.id();
	const wob = createWobbleState(() => wobble);
	let groupEl: HTMLDivElement | undefined = $state();
	let btnEls: (HTMLButtonElement | undefined)[] = $state([]);

	let dragging = $state(false);
	let pendingSingle = $state<string | null>(null);
	let pendingMulti = $state<string[] | null>(null);
	let pillX = $state(0);
	let pillY = $state(0);
	let pillW = $state(0);
	let pillH = $state(0);
	let hasPill = $state(false);
	let suppressClick = false;

	const isOptDisabled = (idx: number) => Boolean(disabled || options[idx]?.disabled);
	const singleTabIndexTarget = $derived.by(() => {
		if (type !== 'single') return -1;
		const idx = options.findIndex((o, i) => o.value === value && !isOptDisabled(i));
		if (idx >= 0) return idx;
		return firstEnabledIndex(options.length, isOptDisabled);
	});

	function currentMulti(): string[] {
		return Array.isArray(value) ? value : value ? [value] : [];
	}

	function updateMultiList(list: string[], val: string, pressed: boolean): string[] {
		const has = list.includes(val);
		if (pressed && !has) return [...list, val];
		if (!pressed && has) return list.filter((v) => v !== val);
		return list;
	}

	function isPressed(val: string): boolean {
		return Array.isArray(value) ? value.includes(val) : value === val;
	}

	function isVisualPressed(val: string): boolean {
		if (type === 'multiple') {
			return pendingMulti !== null ? pendingMulti.includes(val) : isPressed(val);
		}
		return dragging && pendingSingle !== null ? pendingSingle === val : isPressed(val);
	}

	function setMultiValue(val: string, pressed: boolean) {
		value = updateMultiList(currentMulti(), val, pressed);
	}

	function toggle(val: string) {
		if (type === 'multiple') {
			setMultiValue(val, !isPressed(val));
		} else {
			value = val;
		}
	}

	function syncRestPill() {
		if (type !== 'single' || dragging) return;
		const idx = options.findIndex((o) => o.value === value);
		const el = idx >= 0 ? btnEls[idx] : undefined;
		if (!el) {
			hasPill = false;
			return;
		}
		pillX = el.offsetLeft;
		pillY = el.offsetTop;
		pillW = el.offsetWidth;
		pillH = el.offsetHeight;
		hasPill = pillW > 0 && pillH > 0;
	}

	$effect(() => {
		void value;
		void options;
		void size;
		void type;
		if (!dragging) syncRestPill();
	});

	$effect(() => {
		if (!groupEl || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => {
			if (!dragging) syncRestPill();
		});
		ro.observe(groupEl);
		return () => ro.disconnect();
	});

	function onItemPointerDown(index: number, opt: ToggleOption, e: PointerEvent) {
		if (disabled || opt.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
		wob.onpointerdown();
		suppressClick = true;

		if (type === 'multiple') {
			dragging = true;
			const base = currentMulti();
			const targetState = !base.includes(opt.value);
			pendingMulti = updateMultiList(base, opt.value, targetState);

			trackPointerDrag(
				(mv) => {
					const idx = hitTestNearestInGroup(btnEls, mv.clientX, mv.clientY, Infinity);
					if (idx < 0) return;
					const hit = options[idx];
					if (hit && !disabled && !hit.disabled) {
						pendingMulti = updateMultiList(pendingMulti ?? base, hit.value, targetState);
					}
				},
				(endEvt) => {
					const commitList = pendingMulti;
					pendingMulti = null;
					dragging = false;
					if (endEvt.type !== 'pointercancel' && commitList !== null) {
						value = commitList;
					}
					setTimeout(() => (suppressClick = false), 0);
				}
			);
			return;
		}

		// Single mode: tap slides cleanly via CSS; dragging >= 3px glides 1:1 and commits on release
		const startX = e.clientX;
		const startY = e.clientY;
		const btnEl = btnEls[index];
		const rect = groupEl?.getBoundingClientRect();
		const downLocalX = groupEl && rect ? startX - (rect.left + groupEl.clientLeft) : 0;
		const startCenter = btnEl ? btnEl.offsetLeft + btnEl.offsetWidth / 2 : downLocalX;
		const grabCenterOffsetX = downLocalX - startCenter;

		pendingSingle = opt.value;
		let activeDrag = false;

		trackPointerDrag(
			(mv) => {
				if (
					!activeDrag &&
					(Math.abs(mv.clientX - startX) >= 3 || Math.abs(mv.clientY - startY) >= 3)
				) {
					activeDrag = true;
					dragging = true;
				}
				if (activeDrag && groupEl) {
					const proj = projectSlidingPill(
						groupEl,
						btnEls,
						mv.clientX,
						mv.clientY,
						grabCenterOffsetX
					);
					if (!proj) return;
					pillX = proj.x;
					pillY = proj.y;
					pillW = proj.w;
					pillH = proj.h;
					hasPill = true;
					const hit = options[proj.nearestIdx];
					if (hit && !disabled && !hit.disabled) {
						pendingSingle = hit.value;
					}
				}
			},
			(endEvt) => {
				const commitVal = pendingSingle;
				pendingSingle = null;
				if (activeDrag) {
					dragging = false;
				}
				if (endEvt.type !== 'pointercancel' && commitVal !== null && value !== commitVal) {
					value = commitVal;
				}
				syncRestPill();
				setTimeout(() => (suppressClick = false), 0);
			}
		);
	}

	function onItemKeyDown(index: number, e: KeyboardEvent) {
		let targetIdx = -1;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
			targetIdx = nextEnabledIndex(options.length, index, 1, isOptDisabled);
		} else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
			targetIdx = nextEnabledIndex(options.length, index, -1, isOptDisabled);
		} else if (e.key === 'Home') {
			targetIdx = firstEnabledIndex(options.length, isOptDisabled);
		} else if (e.key === 'End') {
			targetIdx = lastEnabledIndex(options.length, isOptDisabled);
		} else if (e.key === ' ' || e.key === 'Enter') {
			wob.onkeydown(true);
			return;
		} else {
			return;
		}

		e.preventDefault();
		if (targetIdx >= 0) {
			if (type === 'single') {
				wob.onkeydown(false);
				value = options[targetIdx].value;
			}
			btnEls[targetIdx]?.focus();
		}
	}
</script>

<div class="ui-field {className}">
	{#if label}
		<span id={labelId} class="ui-label">{label}</span>
	{/if}

	<div
		bind:this={groupEl}
		class="ui-toggle-group ui-tg-{size}"
		class:is-dragging={dragging}
		class:is-single={type === 'single'}
		role={type === 'single' ? 'radiogroup' : 'group'}
		aria-labelledby={label ? labelId : undefined}
		aria-label={label ? undefined : 'Options'}
	>
		{#if type === 'single' && hasPill}
			<span
				class="ui-tg-indicator"
				class:has-wobble={wob.active}
				style:--pill-x="{pillX}px"
				style:--pill-y="{pillY}px"
				style:--pill-w="{pillW}px"
				style:--pill-h="{pillH}px"
				aria-hidden="true"
			>
				{#if wob.active}
					<Wobble radius={7} jitter={wobble === 'interact' ? 0.95 : 0.7} />
				{/if}
			</span>
		{/if}

		{#each options as opt, i (opt.value)}
			{@const pressed = isPressed(opt.value)}
			{@const visualPressed = isVisualPressed(opt.value)}
			{@const showBtnWobble = type === 'multiple' && visualPressed && wob.active}
			<button
				bind:this={btnEls[i]}
				type="button"
				class="ui-tg-btn"
				class:is-pressed={visualPressed}
				class:has-wobble={showBtnWobble}
				role={type === 'single' ? 'radio' : undefined}
				aria-checked={type === 'single' ? pressed : undefined}
				aria-pressed={type === 'multiple' ? pressed : undefined}
				aria-label={opt.iconOnly ? opt.label : undefined}
				title={opt.iconOnly ? opt.label : undefined}
				tabindex={type === 'single' ? (i === singleTabIndexTarget ? 0 : -1) : undefined}
				disabled={disabled || opt.disabled}
				onpointerdown={(e) => onItemPointerDown(i, opt, e)}
				onclick={() => {
					if (suppressClick) {
						suppressClick = false;
						return;
					}
					toggle(opt.value);
				}}
				onkeydown={(e) => onItemKeyDown(i, e)}
				onkeyup={wob.onkeyup}
			>
				{#if showBtnWobble}
					<Wobble radius={7} jitter={wobble === 'interact' ? 0.95 : 0.7} />
				{/if}
				<span class="ui-tg-label">
					{#if opt.icon}
						<Icon name={opt.icon} size={size === 'sm' ? 16 : size === 'lg' ? 20 : 18} />
					{/if}
					{#if !opt.iconOnly}
						{opt.label}
					{/if}
				</span>
			</button>
		{/each}
	</div>
</div>

<style>
	.ui-field {
		display: grid;
		gap: 6px;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-toggle-group {
		position: relative;
		isolation: isolate;
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 4px;
		width: fit-content;
		background: var(--ui-surface-muted, #f1e6dc);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		touch-action: none;
		user-select: none;
	}

	.ui-tg-indicator {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 0;
		isolation: isolate;
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-selected-border, var(--ui-border, #2b0f54));
		--line: 1.5px;
		--wobble-inset: -0.75px;
		width: var(--pill-w, 0px);
		height: var(--pill-h, 0px);
		transform: translate3d(var(--pill-x, 0px), var(--pill-y, 0px), 0);
		background: var(--fill);
		border-radius: var(--ui-radius-sm, 7px);
		box-shadow: inset 0 0 0 1.5px var(--wobble-stroke);
		pointer-events: none;
		transition:
			transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
			width 0.2s cubic-bezier(0.22, 1, 0.36, 1),
			height 0.2s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.ui-tg-indicator.has-wobble {
		background: transparent;
		box-shadow: none;
	}

	.ui-toggle-group.is-dragging .ui-tg-indicator {
		transition: none;
	}

	.ui-tg-btn {
		position: relative;
		z-index: 1;
		isolation: isolate;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
		--fill: transparent;
		--wobble-stroke: transparent;
		--line: 1.5px;
		--wobble-inset: -0.75px;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: inherit;
		font-weight: 600;
		border-radius: var(--ui-radius-sm, 7px);
		cursor: pointer;
		touch-action: none;
		transition:
			background-color 0.14s ease,
			color 0.14s ease,
			transform 0.14s ease;
	}

	.ui-toggle-group.is-dragging .ui-tg-btn {
		transition: none;
	}

	.ui-tg-label {
		position: relative;
		z-index: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
		gap: 6px;
	}

	.ui-tg-sm .ui-tg-btn {
		height: 28px;
		padding: 0 10px;
		font-size: 0.82rem;
	}
	.ui-tg-md .ui-tg-btn {
		height: 34px;
		padding: 0 14px;
		font-size: 0.9rem;
	}
	.ui-tg-lg .ui-tg-btn {
		height: 40px;
		padding: 0 18px;
		font-size: 0.98rem;
	}

	.ui-tg-btn:hover:not(:disabled):not(.is-pressed) {
		background: var(--ui-surface-hover, #f5dbe7);
	}

	.ui-tg-btn.is-pressed {
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-selected-border, var(--ui-border, #2b0f54));
		background: var(--fill);
		color: var(--ui-accent-ink, #2b0f54);
		box-shadow: inset 0 0 0 1.5px var(--wobble-stroke);
	}

	.ui-toggle-group.is-single .ui-tg-btn.is-pressed {
		background: transparent;
		box-shadow: none;
	}

	.ui-tg-btn.is-pressed.has-wobble {
		background: transparent;
		box-shadow: none;
	}

	.ui-tg-btn:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-tg-btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}
</style>
