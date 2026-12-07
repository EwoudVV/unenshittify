<!--
	pick one of a few: the kit's RadioGroup, real radio buttons drawn as cards. options with a
	hint stack up, short ones sit in a row. the picked one goes pink.
-->
<script lang="ts">
	import RadioGroup from '#ui/RadioGroup.svelte';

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

	const cards = $derived(
		options.map((option) => ({
			value: option.value,
			label: option.label,
			description: option.hint
		}))
	);

	// the kit's RadioGroup has no `required`, so it goes on its radios here. the browser then
	// asks for a pick before sending, like before
	let box: HTMLDivElement | undefined = $state();
	$effect(() => {
		if (!box) return;
		void cards;
		for (const radio of box.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
			radio.required = required;
		}
	});

	// only a pick sets this, not a new value from the page
	function pick(next: string) {
		value = next ?? '';
		if (next) onpick?.(next);
	}
</script>

<div bind:this={box}>
	<RadioGroup
		{name}
		label={legend}
		bind:value={() => value, pick}
		options={cards}
		{error}
		variant="card"
		orientation={options.some((option) => option.hint) ? 'vertical' : 'horizontal'}
		wobble="interact"
	/>
</div>
