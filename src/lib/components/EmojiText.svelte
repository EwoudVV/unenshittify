<script lang="ts">
	import { renderInlineEmojis } from '#lib/markdown.ts';

	interface Props {
		text: string;
		emojis?: Readonly<Record<string, string>>;
	}

	let { text, emojis = {} }: Props = $props();

	const html = $derived(renderInlineEmojis(text, emojis));
</script>

<span class="emoji-text">{@html html}</span>

<style>
	.emoji-text :global(.md-emoji) {
		display: inline-block;
		width: 1.2em;
		height: 1.2em;
		vertical-align: -0.22em;
		object-fit: contain;
	}
</style>
