<!--
	the site's one kind of button: blush inside a hand-drawn outline, like rsvp.
	pass href for a link that looks like a button, or leave it out for a real <button>.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Wobble from './Wobble.svelte';

	interface Props {
		href?: string;
		type?: 'submit' | 'button';
		disabled?: boolean;
		/** a full page load instead of sveltekit's, for links to /auth */
		reload?: boolean;
		/** a quieter paper-colored one, for the second choice next to a main button */
		quiet?: boolean;
		children: Snippet;
	}

	let {
		href,
		type = 'submit',
		disabled = false,
		reload = false,
		quiet = false,
		children
	}: Props = $props();
</script>

{#if href}
	<a class="paper-button" class:quiet {href} data-sveltekit-reload={reload || undefined}>
		<Wobble radius={12} />{@render children()}
	</a>
{:else}
	<button class="paper-button" class:quiet {type} {disabled}>
		<Wobble radius={12} />{@render children()}
	</button>
{/if}

<style>
	.paper-button {
		position: relative;
		isolation: isolate;
		--fill: var(--color-blush);
		display: inline-flex;
		align-items: center;
		height: 48px;
		padding: 0 20px;
		font-family: var(--font-heading);
		font-size: 1rem;
		text-decoration: none;
		cursor: pointer;
	}

	.quiet {
		--fill: var(--color-paper);
	}

	.paper-button:hover {
		--fill: color-mix(in srgb, var(--color-blush), var(--color-ink) 12%);
		background: none;
	}

	.quiet:hover {
		--fill: var(--color-perf);
	}

	.paper-button:active {
		translate: 0 2px;
	}

	.paper-button:disabled {
		cursor: progress;
		--fill: var(--color-perf);
	}
</style>
