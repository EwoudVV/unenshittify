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
		--fill: var(--ui-accent, var(--color-blush));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-accent-ink, var(--color-ink));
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
		--fill: var(--ui-bg, var(--color-paper));
		color: var(--ui-ink, var(--color-ink));
	}

	.paper-button:hover {
		--fill: var(--ui-accent-hover, color-mix(in srgb, var(--color-blush), var(--color-ink) 12%));
		background: none;
	}

	.quiet:hover {
		--fill: var(--ui-surface-muted, var(--color-perf));
	}

	.paper-button:active {
		translate: 0 2px;
	}

	.paper-button:disabled {
		cursor: progress;
		--fill: var(--ui-surface-muted, var(--color-perf));
		color: var(--ui-muted, var(--color-eyes));
	}
</style>
