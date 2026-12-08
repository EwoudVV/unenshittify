<!--
	one question in a form: the label, an optional hint, the box, and what's wrong with it.
	the box is the kit's Input or Textarea. it boils while you type in it, like the rsvp email box.
	the label is drawn here, not by the kit, so the optional note can sit in it as a badge.
-->
<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Badge from '#ui/Badge.svelte';
	import Input from '#ui/Input.svelte';
	import Textarea from '#ui/Textarea.svelte';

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
	// the kit points at its own error. the hint stays up top, so it gets pointed at too
	const hintId = $derived(hint ? `${id}-hint` : undefined);
	// the kit's Input leaves 'date' out of its types, but hands any type to the real input
	const inputType = $derived(type as 'text' | 'url' | 'number');

	let focused = $state(false);
</script>

<div class="field-row">
	<label for={id}>
		{label}
		{#if !required}<Badge size="sm">{later}</Badge>{/if}
	</label>
	{#if hint}
		<p class="hint" id={hintId}>{hint}</p>
	{/if}
	{#if multiline}
		<Textarea
			{id}
			{name}
			{rows}
			{required}
			{maxlength}
			{placeholder}
			{value}
			{error}
			aria-describedby={hintId}
			wobble={focused ? 'always' : 'off'}
			onfocus={() => (focused = true)}
			onblur={() => (focused = false)}
		/>
	{:else}
		<Input
			{id}
			{name}
			type={inputType}
			{value}
			{required}
			{maxlength}
			{placeholder}
			{autocomplete}
			{inputmode}
			{step}
			{min}
			{error}
			aria-describedby={hintId}
			wobble={focused ? 'always' : 'off'}
			onfocus={() => (focused = true)}
			onblur={() => (focused = false)}
		/>
	{/if}
</div>

<style>
	.field-row {
		display: grid;
		gap: 6px;
	}

	/* pixel fonts stay sharp at 16px and have no real bold, so no smaller sizes or fake bold */
	label {
		justify-self: start;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
		font-size: 1rem;
	}

	.hint {
		font-size: 1rem;
		color: var(--ui-muted, #6b4718);
	}
</style>
