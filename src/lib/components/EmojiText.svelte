<script lang="ts">
	import { onMount } from 'svelte';
	import { renderInlineEmojis } from '#lib/emojiRender.ts';
	import {
		extractEmojiNames,
		getCachedEmojiUrl,
		recordEmojis,
		resolveMissingEmojis,
		subscribeEmojiCache
	} from '#lib/emojiClient.ts';

	interface Props {
		text: string;
		emojis?: Readonly<Record<string, string>>;
	}

	let { text, emojis = {} }: Props = $props();

	let cacheRevision = $state(0);

	onMount(() => subscribeEmojiCache(() => (cacheRevision += 1)));

	$effect(() => {
		recordEmojis(emojis);
	});

	const referencedEmojis = $derived(extractEmojiNames(text));

	const mergedEmojis = $derived.by(() => {
		void cacheRevision;
		if (referencedEmojis.length === 0) return emojis;
		let merged: Record<string, string> | null = null;
		for (const name of referencedEmojis) {
			if (Object.hasOwn(emojis, name)) continue;
			const url = getCachedEmojiUrl(name);
			if (url) {
				merged ??= { ...emojis };
				merged[name] = url;
			}
		}
		return merged ?? emojis;
	});

	$effect(() => {
		if (referencedEmojis.length === 0) return;
		void resolveMissingEmojis(referencedEmojis, emojis);
	});

	const html = $derived(renderInlineEmojis(text, mergedEmojis));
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
