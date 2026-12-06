<script lang="ts">
	import type { PixelIconDef } from './builtin-icons.ts';

	interface Props {
		def: PixelIconDef;
		viewBox?: string;
		size?: number | string;
		label?: string;
		crisp?: boolean;
		class?: string;
	}

	let {
		def,
		viewBox = '0 0 24 24',
		size = '1em',
		label,
		crisp = true,
		class: className = ''
	}: Props = $props();

	let sizeAttr = $derived(typeof size === 'number' ? `${size}px` : size);
	let paths = $derived(typeof def === 'string' ? [def] : def);
</script>

<svg
	class="ui-icon {crisp ? 'is-crisp' : ''} {className}"
	{viewBox}
	width={sizeAttr}
	height={sizeAttr}
	fill="currentColor"
	focusable="false"
	role={label ? 'img' : undefined}
	aria-label={label || undefined}
	aria-hidden={label ? undefined : 'true'}
>
	{#each paths as entry, i (i)}
		{#if typeof entry === 'string'}
			<path d={entry} />
		{:else}
			<path d={entry[0]} opacity={entry[1]} />
		{/if}
	{/each}
</svg>

<style>
	.ui-icon {
		display: inline-block;
		flex-shrink: 0;
		vertical-align: middle;
	}

	.ui-icon.is-crisp {
		shape-rendering: crispEdges;
	}
</style>
