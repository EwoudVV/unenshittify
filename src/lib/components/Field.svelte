<!--
	one question in a form: the label, an optional hint, the box, and what's wrong with it.
	the box is the rsvp email box: a hand-drawn outline that goes white while you type.
-->
<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Wobble from './Wobble.svelte';

	interface Props {
		name: string;
		label: string;
		value?: string;
		hint?: string;
		error?: string;
		type?: 'text' | 'url' | 'date' | 'number';
		multiline?: boolean;
		rows?: number;
		required?: boolean;
		/** what a box thats not required says next to its label. a project field can be empty now but needed to ship */
		later?: string;
		maxlength?: number;
		placeholder?: string;
		autocomplete?: HTMLInputAttributes['autocomplete'];
		inputmode?: HTMLInputAttributes['inputmode'];
		step?: string;
		min?: string;
	}

	let {
		name,
		label,
		value = '',
		hint,
		error,
		type = 'text',
		multiline = false,
		rows = 3,
		required = false,
		later = 'optional',
		maxlength,
		placeholder,
		autocomplete,
		inputmode,
		step,
		min
	}: Props = $props();

	const id = $derived(`field-${name}`);
	const describedBy = $derived(
		[hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="field-row">
	<label for={id}>
		{label}{#if !required}<span class="optional">({later})</span>{/if}
	</label>
	{#if hint}
		<p class="hint" id="{id}-hint">{hint}</p>
	{/if}
	<span class="box">
		<Wobble radius={12} />
		{#if multiline}
			<textarea
				{id}
				{name}
				{rows}
				{required}
				{maxlength}
				{placeholder}
				{value}
				aria-invalid={error ? true : undefined}
				aria-describedby={describedBy}></textarea>
		{:else}
			<input
				{id}
				{name}
				{type}
				{value}
				{required}
				{maxlength}
				{placeholder}
				{autocomplete}
				{inputmode}
				{step}
				{min}
				aria-invalid={error ? true : undefined}
				aria-describedby={describedBy}
			/>
		{/if}
	</span>
	{#if error}
		<p class="error" id="{id}-error">{error}</p>
	{/if}
</div>

<style>
	.field-row {
		display: grid;
		gap: 6px;
	}

	label {
		font-family: var(--font-heading);
	}

	/* a margin, not a space: the formatter drops spaces at the start of a tag */
	.optional {
		margin-left: 0.5ch;
		font-family: var(--font-body);
		color: var(--color-eyes);
	}

	.hint {
		font-size: 0.875rem;
		color: var(--color-eyes);
	}

	.box {
		position: relative;
		isolation: isolate;
		display: block;
		--fill: var(--color-perf);
	}

	.box:focus-within {
		--fill: #fff;
	}

	input,
	textarea {
		display: block;
		width: 100%;
		border: 0;
		background: none;
		/* 16px or more, or phones zoom in when you tap the box */
		font-size: 1rem;
	}

	input {
		height: 48px;
		padding: 0 16px;
	}

	textarea {
		padding: 12px 16px;
		resize: vertical;
		min-height: 48px;
	}

	input::placeholder,
	textarea::placeholder {
		color: var(--color-eyes);
		opacity: 1;
	}

	input:focus-visible,
	textarea:focus-visible {
		outline-offset: 6px;
	}

	.error {
		color: var(--color-eyes);
		background: var(--color-blush);
		justify-self: start;
		padding: 0 6px;
	}
</style>
