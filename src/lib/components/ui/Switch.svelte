<script lang="ts">
	import { rubberBand, trackPointerDrag } from './drag.ts';

	interface Props {
		checked?: boolean;
		label?: string;
		description?: string;
		size?: 'sm' | 'md' | 'lg';
		disabled?: boolean;
		id?: string;
		class?: string;
	}

	let {
		checked = $bindable(false),
		label = '',
		description = '',
		size = 'md',
		disabled = false,
		id: customId,
		class: className = ''
	}: Props = $props();

	const autoId = $props.id();
	const switchId = $derived(customId ?? autoId);

	let btnEl: HTMLButtonElement | undefined = $state();
	let dragging = $state(false);
	let dragX = $state(0);
	let dragRubberX = $state(0);
	let dragPreviewOn = $state(false);
	let suppressClick = false;

	function onPointerDown(e: PointerEvent) {
		if (disabled || (e.pointerType === 'mouse' && e.button !== 0) || !btnEl) return;
		const rect = btnEl.getBoundingClientRect();
		const travel = Math.max(1, rect.width - rect.height);
		const startX = e.clientX;
		const baseOffset = checked ? travel : 0;
		let activeDrag = false;
		let previewOn = checked;

		trackPointerDrag(
			(mv) => {
				const dx = mv.clientX - startX;
				if (!activeDrag && Math.abs(dx) >= 3) {
					activeDrag = true;
					dragging = true;
				}
				if (activeDrag) {
					const raw = baseOffset + dx;
					const clamped = Math.max(0, Math.min(travel, raw));
					const over = raw < 0 ? raw : raw > travel ? raw - travel : 0;
					dragX = clamped;
					dragRubberX = rubberBand(over, 6, 0.05);
					previewOn = clamped >= travel * 0.5;
					dragPreviewOn = previewOn;
				}
			},
			() => {
				if (activeDrag) {
					checked = previewOn;
					dragging = false;
					dragRubberX = 0;
					suppressClick = true;
					setTimeout(() => (suppressClick = false), 0);
				}
			}
		);
	}
</script>

<div class="ui-switch-row {className}" class:is-disabled={disabled}>
	<button
		bind:this={btnEl}
		id={switchId}
		type="button"
		role="switch"
		aria-checked={checked}
		aria-labelledby={label ? `${switchId}-label` : undefined}
		aria-label={label ? undefined : 'Toggle'}
		aria-describedby={description ? `${switchId}-desc` : undefined}
		{disabled}
		class="ui-switch ui-switch-{size}"
		class:is-on={dragging ? dragPreviewOn : checked}
		class:is-dragging={dragging}
		style:--drag-x="{dragX}px"
		style:--drag-rubber-x="{dragRubberX}px"
		onpointerdown={onPointerDown}
		onclick={() => {
			if (suppressClick) {
				suppressClick = false;
				return;
			}
			checked = !checked;
		}}
	>
		<span class="ui-thumb" aria-hidden="true"></span>
	</button>

	{#if label || description}
		<label class="ui-copy" for={switchId}>
			{#if label}<span class="ui-label" id="{switchId}-label">{label}</span>{/if}
			{#if description}<span class="ui-desc" id="{switchId}-desc">{description}</span>{/if}
		</label>
	{/if}
</div>

<style>
	.ui-switch-row {
		display: inline-flex;
		align-items: flex-start;
		gap: 12px;
		font-family: var(--ui-font, inherit);
	}

	.ui-switch-row.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.ui-switch {
		position: relative;
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		flex: none;
		padding: 3px;
		background: var(--ui-surface-muted, #f1e6dc);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		border-radius: 9999px;
		background-clip: padding-box;
		cursor: pointer;
		touch-action: none;
		-webkit-tap-highlight-color: transparent;
		user-select: none;
		transition: background-color 0.16s ease;
	}

	@media (pointer: coarse) {
		.ui-switch::after {
			content: '';
			position: absolute;
			inset: -10px -8px;
		}
	}

	.ui-switch.is-on {
		background: var(--ui-accent, #ffbfea);
		border-color: var(--ui-selected-border, var(--ui-border, #2b0f54));
	}

	.ui-switch:disabled {
		cursor: not-allowed;
	}

	.ui-switch:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 3px;
	}

	.ui-switch-sm {
		--sw-w: 40px;
		--sw-h: 24px;
		width: var(--sw-w);
		height: var(--sw-h);
	}
	.ui-switch-md {
		--sw-w: 50px;
		--sw-h: 30px;
		width: var(--sw-w);
		height: var(--sw-h);
	}
	.ui-switch-lg {
		--sw-w: 60px;
		--sw-h: 36px;
		width: var(--sw-w);
		height: var(--sw-h);
	}

	.ui-thumb {
		--thumb-size: calc(var(--sw-h) - var(--ui-border-width, 2px) * 2 - 6px);
		width: var(--thumb-size);
		height: var(--thumb-size);
		background: var(--ui-thumb-off, var(--ui-border, #2b0f54));
		border-radius: 9999px;
		transform: translateX(0);
		transform-origin: left center;
		transition:
			transform 0.18s ease-out,
			scale 0.16s ease-out,
			background-color 0.16s ease;
		transition:
			transform 0.34s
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
			scale 0.32s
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
			background-color 0.16s ease;
	}

	.ui-switch.is-on .ui-thumb {
		background: var(--ui-accent-ink, #2b0f54);
		transform: translateX(calc(var(--sw-w) - var(--sw-h)));
		transform-origin: right center;
	}

	.ui-switch:active:not(:disabled) .ui-thumb {
		scale: 1.16 0.9;
		transition-duration: 0.18s, 0.09s, 0.16s;
		transition-timing-function: ease-out, ease-out, ease;
	}

	.ui-switch.is-dragging .ui-thumb {
		transform: translateX(calc(var(--drag-x, 0px) + var(--drag-rubber-x, 0px)));
		transform-origin: center center;
		scale: 1.16 0.9;
		transition:
			scale 0.09s ease-out,
			background-color 0.12s ease;
	}

	.ui-copy {
		display: grid;
		gap: 2px;
		cursor: pointer;
	}

	.is-disabled .ui-copy {
		cursor: not-allowed;
	}

	.ui-label {
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
		line-height: 1.3;
	}

	.ui-desc {
		font-size: 0.84rem;
		color: var(--ui-muted, #6b4718);
		line-height: 1.35;
	}
</style>
