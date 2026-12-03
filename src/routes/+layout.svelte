<script lang="ts">
	import './layout.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href="/favicon.svg" />
	<!-- start loading the fonts right away, so the page doesn't flash in a normal font -->
	<link
		rel="preload"
		href="/fonts/pixellari.ttf"
		as="font"
		type="font/ttf"
		crossorigin="anonymous"
	/>
	<link
		rel="preload"
		href="/fonts/pirkkala.ttf"
		as="font"
		type="font/ttf"
		crossorigin="anonymous"
	/>
	<meta name="theme-color" content="#ffbfea" />
</svelte:head>

{@render children()}
