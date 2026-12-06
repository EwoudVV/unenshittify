<!--
	pick one of a few: real radio buttons, drawn as boxes you click. the picked one goes blush.
-->
<script lang="ts">
	import Wobble from './Wobble.svelte';

	interface Option {
		value: string;
		label: string;
		hint?: string;
	}

	interface Props {
		name: string;
		legend: string;
		options: Option[];
		value?: string;
		error?: string;
		required?: boolean;
		/** called when they pick, for forms that change with the choice */
		onpick?: (value: string) => void;
	}

	let {
		name,
		legend,
		options,
		value = $bindable(''),
		error,
		required = true,
		onpick
	}: Props = $props();
</script>

<fieldset aria-describedby={error ? `${name}-error` : undefined}>
	<legend>{legend}</legend>
	<div class="options">
		{#each options as option (option.value)}
			<label class="option" class:picked={value === option.value}>
				<Wobble radius={12} />
				<input
					type="radio"
					{name}
					value={option.value}
					{required}
					checked={value === option.value}
					onchange={() => {
						value = option.value;
						onpick?.(option.value);
					}}
				/>
				<span class="label">{option.label}</span>
				{#if option.hint}<span class="hint">{option.hint}</span>{/if}
			</label>
		{/each}
	</div>
	{#if error}
		<p class="error" id="{name}-error">{error}</p>
	{/if}
</fieldset>

<style>
	fieldset {
		display: grid;
		gap: 6px;
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	legend {
		font-family: var(--font-heading);
		margin-bottom: 6px;
	}

	.options {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 12px;
	}

	.option {
		position: relative;
		isolation: isolate;
		--fill: var(--color-perf);
		display: grid;
		gap: 2px;
		padding: 12px 16px;
		cursor: pointer;
	}

	.option:hover {
		--fill: #fff;
	}

	.option.picked {
		--fill: var(--color-blush);
	}

	/* the real radio stays for keyboards and screen readers, the box shows the choice */
	input {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
	}

	.option:has(input:focus-visible) {
		outline: 2px dashed var(--color-ink);
		outline-offset: 4px;
	}

	.label {
		font-family: var(--font-heading);
	}

	.hint {
		font-size: 0.875rem;
		color: var(--color-eyes);
	}

	.error {
		color: var(--color-eyes);
		background: var(--color-blush);
		justify-self: start;
		padding: 0 6px;
	}
</style>
