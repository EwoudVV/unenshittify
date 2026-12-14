<script lang="ts">
	import EmojiText from './EmojiText.svelte';

	interface Props {
		text: string;
		emojis?: Readonly<Record<string, string>>;
		mentions?: Readonly<Record<string, string>>;
	}

	type Token =
		| { kind: 'text'; value: string }
		| { kind: 'link'; href: string; label: string }
		| { kind: 'mention'; label: string; tone?: 'user' | 'channel' | 'broadcast' };

	let { text, emojis = {}, mentions = {} }: Props = $props();

	const SLACK_TOKEN_RE =
		/<(https?:\/\/[^|>\s]+)(?:\|([^>]+))?>|<@([A-Z0-9]+)(?:\|([^>]+))?>|<#([A-Z0-9]+)(?:\|([^>]+))?>|<!(channel|here|everyone)(?:\|([^>]+))?>|<!subteam\^[A-Z0-9]+(?:\|([^>]+))?>|(https?:\/\/[^\s<>"')]+)|(^|[\s(])@([a-z0-9][a-z0-9._-]{1,31})\b/gi;

	const tokens = $derived.by<Token[]>(() => {
		const out: Token[] = [];
		let lastIndex = 0;
		for (const match of text.matchAll(SLACK_TOKEN_RE)) {
			const idx = match.index ?? 0;
			if (idx > lastIndex) {
				out.push({ kind: 'text', value: text.slice(lastIndex, idx) });
			}
			if (match[1]) {
				out.push({
					kind: 'link',
					href: match[1],
					label: match[2]?.trim() || match[1]
				});
			} else if (match[3]) {
				const uid = match[3];
				const resolved = mentions[uid];
				const label = resolved || (match[4]?.trim() ? `@${match[4].trim()}` : `@${uid}`);
				out.push({ kind: 'mention', label, tone: 'user' });
			} else if (match[5]) {
				out.push({
					kind: 'mention',
					label: `#${match[6]?.trim() || match[5]}`,
					tone: 'channel'
				});
			} else if (match[7]) {
				out.push({
					kind: 'mention',
					label: `@${match[7].toLowerCase()}`,
					tone: 'broadcast'
				});
			} else if (match[9] !== undefined || match[0].startsWith('<!subteam')) {
				out.push({
					kind: 'mention',
					label: match[9]?.trim() || '@group',
					tone: 'broadcast'
				});
			} else if (match[10]) {
				const raw = match[10].replace(/[.,!?;:]+$/, '');
				const trailing = match[10].slice(raw.length);
				out.push({ kind: 'link', href: raw, label: raw });
				if (trailing) out.push({ kind: 'text', value: trailing });
			} else if (match[12]) {
				if (match[11]) out.push({ kind: 'text', value: match[11] });
				out.push({ kind: 'mention', label: `@${match[12]}`, tone: 'user' });
			}
			lastIndex = idx + match[0].length;
		}
		if (lastIndex < text.length) {
			out.push({ kind: 'text', value: text.slice(lastIndex) });
		}
		return out;
	});
</script>

<span class="slack-msg-text">
	{#each tokens as tok, i (i)}
		{#if tok.kind === 'link'}
			<a class="slack-link" href={tok.href} target="_blank" rel="noreferrer">{tok.label}</a>
		{:else if tok.kind === 'mention'}
			<span
				class="slack-mention"
				class:is-channel={tok.tone === 'channel'}
				class:is-broadcast={tok.tone === 'broadcast'}
			>
				{tok.label}
			</span>
		{:else}
			<EmojiText text={tok.value} {emojis} />
		{/if}
	{/each}
</span>

<style>
	.slack-link {
		color: var(--ui-accent, #7c5cff);
		text-decoration: underline;
		text-underline-offset: 2px;
		word-break: break-word;
	}

	.slack-link:hover {
		opacity: 0.85;
	}

	.slack-mention {
		display: inline-block;
		padding: 0 5px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 14%, transparent);
		color: var(--ui-accent, #7c5cff);
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.88em;
	}

	.slack-mention.is-channel {
		background: color-mix(in srgb, #38bdf8 14%, transparent);
		color: #38bdf8;
	}

	.slack-mention.is-broadcast {
		background: color-mix(in srgb, #f59e0b 16%, transparent);
		color: #f59e0b;
	}
</style>
