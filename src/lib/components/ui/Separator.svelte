<script lang="ts">
	interface Props {
		orientation?: 'horizontal' | 'vertical';
		variant?: 'solid' | 'perforated';
		label?: string;
		decorative?: boolean;
		class?: string;
	}

	let {
		orientation = 'horizontal',
		variant = 'solid',
		label = '',
		decorative = false,
		class: className = ''
	}: Props = $props();

	const labelId = $props.id();

	// Smooth, subtly undulating hand-drawn curves with rounded caps
	const H_PATH =
		'M 3 7 C 46 5.2, 88 8.8, 134 6.6 C 180 4.6, 224 8.7, 272 6.8 C 292 6.0, 306 7.4, 317 6.8';
	const V_PATH =
		'M 7 3 C 5.2 28, 8.8 54, 6.7 82 C 4.8 110, 8.6 136, 6.8 164 C 5.9 180, 7.6 190, 7 197';
</script>

{#if orientation === 'vertical'}
	<div
		class="ui-sep ui-sep-v ui-sep-{variant} {className}"
		role={decorative ? 'none' : 'separator'}
		aria-orientation={decorative ? undefined : 'vertical'}
		aria-hidden={decorative ? 'true' : undefined}
	>
		<svg viewBox="0 0 14 200" preserveAspectRatio="none" aria-hidden="true">
			<path d={V_PATH} />
		</svg>
	</div>
{:else if label}
	<div
		class="ui-sep-labeled ui-sep-{variant} {className}"
		role={decorative ? 'none' : 'separator'}
		aria-orientation={decorative ? undefined : 'horizontal'}
		aria-labelledby={decorative ? undefined : labelId}
	>
		<svg class="ui-sep-wing" viewBox="0 0 320 14" preserveAspectRatio="none" aria-hidden="true">
			<path d={H_PATH} />
		</svg>
		<span id={labelId} class="ui-sep-label">{label}</span>
		<svg class="ui-sep-wing" viewBox="0 0 320 14" preserveAspectRatio="none" aria-hidden="true">
			<path d={H_PATH} />
		</svg>
	</div>
{:else}
	<div
		class="ui-sep ui-sep-h ui-sep-{variant} {className}"
		role={decorative ? 'none' : 'separator'}
		aria-orientation={decorative ? undefined : 'horizontal'}
		aria-hidden={decorative ? 'true' : undefined}
	>
		<svg viewBox="0 0 320 14" preserveAspectRatio="none" aria-hidden="true">
			<path d={H_PATH} />
		</svg>
	</div>
{/if}

<style>
	.ui-sep {
		flex: none;
		display: block;
	}

	.ui-sep-h {
		width: 100%;
		height: 12px;
	}

	.ui-sep-v {
		width: 12px;
		min-height: 24px;
		height: 100%;
		align-self: stretch;
	}

	.ui-sep svg,
	.ui-sep-wing {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.ui-sep path,
	.ui-sep-wing path {
		fill: none;
		stroke: var(--ui-border-soft, #d5c6bd);
		stroke-width: 2.2px;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.ui-sep-perforated path {
		stroke: var(--ui-border, #2b0f54);
		stroke-opacity: 0.48;
		stroke-dasharray: 6 9;
	}

	.ui-sep-labeled {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-sep-wing {
		flex: 1;
		min-width: 16px;
		height: 12px;
	}

	.ui-sep-label {
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--ui-muted, #6b4718);
		white-space: nowrap;
	}
</style>
