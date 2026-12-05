<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { hitTestNearestInGroup, trackPointerDrag } from './drag.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	const DEFAULT_PRESETS = ['#2b0f54', '#ffbfea', '#fff5ed', '#f1e6dc', '#6b4718'];

	interface Props {
		value?: string;
		label?: string;
		hint?: string;
		presets?: string[];
		showPresets?: boolean;
		disabled?: boolean;
		wobble?: WobbleMode;
		id?: string;
		class?: string;
	}

	let {
		value = $bindable('#ffbfea'),
		label = '',
		hint = '',
		presets = DEFAULT_PRESETS,
		showPresets = true,
		disabled = false,
		wobble = 'off',
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const colorId = $derived(customId ?? autoId);
	const wob = createWobbleState(() => wobble);
	let presetEls: (HTMLButtonElement | undefined)[] = $state([]);

	function onPresetPointerDown(color: string, e: PointerEvent) {
		if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
		wob.onpointerdown();
		value = color;
		trackPointerDrag(
			(mv) => {
				const idx = hitTestNearestInGroup(presetEls, mv.clientX, mv.clientY, 18);
				if (idx >= 0 && presets[idx] && value !== presets[idx]) {
					value = presets[idx];
				}
			},
			() => {}
		);
	}
</script>

<div class="ui-field {className}">
	{#if label}
		<label class="ui-label" for={colorId}>{label}</label>
	{/if}

	<div
		class="ui-color-row"
		class:is-disabled={disabled}
		class:has-wobble={wob.active}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 1.0 : 0.75} />
		{/if}
		<label class="ui-swatch-trigger" style:background-color={value} aria-label="Pick color">
			<input
				type="color"
				bind:value
				{disabled}
				onpointerdown={() => !disabled && wob.onpointerdown()}
			/>
		</label>

		<input
			id={colorId}
			type="text"
			class="ui-hex-input"
			bind:value
			maxlength={7}
			spellcheck="false"
			{disabled}
			placeholder="#000000"
			onpointerdown={() => !disabled && wob.onpointerdown()}
			onkeydown={() => wob.onkeydown(false)}
		/>
	</div>

	{#if showPresets && presets.length > 0}
		<div class="ui-presets" role="group" aria-label="Color presets">
			{#each presets as color, i (color)}
				<button
					bind:this={presetEls[i]}
					type="button"
					class="ui-preset-dot"
					class:is-active={value.toLowerCase() === color.toLowerCase()}
					style:background-color={color}
					{disabled}
					aria-label="Select {color}"
					onpointerdown={(e) => onPresetPointerDown(color, e)}
					onclick={() => (value = color)}
				></button>
			{/each}
		</div>
	{/if}

	{#if hint}
		<p class="ui-hint">{hint}</p>
	{/if}
</div>

<style>
	.ui-field {
		display: grid;
		gap: 8px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-color-row {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: flex;
		align-items: center;
		gap: 10px;
		height: 44px;
		padding: 0 10px 0 8px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
	}

	.ui-color-row.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-color-row.is-disabled {
		opacity: 0.55;
	}

	.ui-color-row:has(:focus-visible):not(.is-disabled) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-swatch-trigger {
		position: relative;
		width: 28px;
		height: 28px;
		flex: none;
		border-radius: 6px;
		border: 2px solid var(--ui-border, #2b0f54);
		cursor: pointer;
	}

	.ui-swatch-trigger input {
		position: absolute;
		inset: 0;
		opacity: 0;
		width: 100%;
		height: 100%;
		cursor: inherit;
	}

	.ui-hex-input {
		flex: 1;
		min-width: 0;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.95rem;
		font-weight: 600;
		outline: none;
	}

	.ui-presets {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		touch-action: none;
	}

	.ui-preset-dot {
		width: 24px;
		height: 24px;
		border-radius: 9999px;
		border: 2px solid var(--ui-border, #2b0f54);
		cursor: pointer;
		touch-action: none;
		transition: transform 0.1s ease;
	}

	.ui-preset-dot:hover:not(:disabled) {
		transform: scale(1.12);
	}

	.ui-preset-dot.is-active {
		outline: 2px solid var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-preset-dot:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.ui-hint {
		margin: 0;
		font-size: 0.82rem;
		color: var(--ui-muted, #6b4718);
	}
</style>
