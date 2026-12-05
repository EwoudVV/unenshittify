<script module lang="ts">
	export {
		PIXELART_ICONS,
		PIXELART_ICON_NAMES,
		getIconPack,
		getIconViewBox,
		type PixelIconDef,
		type PixelIconName,
		type PixelIconPack,
		type PixelIconPath
	} from './pixelarticons.ts';
</script>

<script lang="ts">
	import { getIconViewBox, PIXELART_ICONS, type PixelIconName } from './pixelarticons.ts';

	interface Props {
		/** Pixel icon identifier across pixelarticons (unprefixed), memory (`memory:*`), and HackerNoon pixel (`pixel:*`). */
		name: PixelIconName;
		/** Rendered pixel width/height (multiples of 24 or 22 look crispest, or any CSS length). */
		size?: number | string;
		/** Accessible label; omit for purely decorative icons (`aria-hidden="true"`). */
		label?: string;
		/** Snap SVG edges to pixel grid with crispEdges rendering. */
		crisp?: boolean;
		class?: string;
	}

	let { name, size = '1em', label, crisp = true, class: className = '' }: Props = $props();

	const def = $derived(PIXELART_ICONS[name] ?? PIXELART_ICONS['info-box']);
	const paths = $derived(typeof def === 'string' ? [def] : def);
	const viewBox = $derived(getIconViewBox(name));
	const cssSize = $derived(typeof size === 'number' ? `${size}px` : size);
</script>

<svg
	class="ui-icon {className}"
	width={cssSize}
	height={cssSize}
	{viewBox}
	fill="currentColor"
	shape-rendering={crisp ? 'crispEdges' : undefined}
	aria-hidden={label ? undefined : 'true'}
	aria-label={label}
	role={label ? 'img' : undefined}
>
	{#each paths as p, i (i)}
		{#if typeof p === 'string'}
			<path d={p} />
		{:else}
			<path d={p[0]} opacity={p[1]} />
		{/if}
	{/each}
</svg>

<style>
	.ui-icon {
		display: inline-block;
		vertical-align: middle;
		flex: none;
	}
</style>
