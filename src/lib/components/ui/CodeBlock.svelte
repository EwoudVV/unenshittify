<script lang="ts">
	import { outline } from '#lib/wobble.ts';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CHECK, ICON_COPY } from './builtin-icons.ts';

	interface Props {
		code: string;
		filename?: string;
		language?: string;
		lineNumbers?: boolean;
		torn?: boolean;
		class?: string;
	}

	let {
		code,
		filename = '',
		language = 'ts',
		lineNumbers = false,
		torn = false,
		class: className = ''
	}: Props = $props();

	let copied = $state(false);
	let boxW = $state(0);
	let boxH = $state(0);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const lines = $derived(code.replace(/\n$/, '').split('\n'));
	const tearPath = $derived(
		torn && boxW && boxH
			? outline(boxW, boxH, 211, 0, {
					jitter: 0,
					radius: 10,
					tear: 11,
					tearEdges: ['bottom']
				})
			: ''
	);

	$effect(() => {
		return () => clearTimeout(timer);
	});

	async function copyCode() {
		try {
			await navigator.clipboard?.writeText(code);
		} catch {
			// clipboard unavailable
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 1400);
	}
</script>

<div
	class="ui-codeblock {className}"
	class:is-torn={torn}
	class:has-drawn-tear={Boolean(tearPath)}
	bind:clientWidth={boxW}
	bind:clientHeight={boxH}
>
	{#if tearPath}
		<svg
			class="ui-code-tear"
			width={boxW}
			height={boxH}
			viewBox="0 0 {boxW} {boxH}"
			aria-hidden="true"
		>
			<path class="ui-code-fill" d={tearPath} />
			<path class="ui-code-stroke" d={tearPath} />
		</svg>
	{/if}

	<header class="ui-code-head">
		<div class="ui-code-meta">
			{#if filename}<span class="ui-code-file">{filename}</span>{/if}
			{#if language}<span class="ui-code-lang">{language}</span>{/if}
		</div>
		<button
			type="button"
			class="ui-code-copy"
			onclick={copyCode}
			aria-label={copied
				? 'Copied code to clipboard'
				: filename
					? `Copy ${filename} code to clipboard`
					: 'Copy code to clipboard'}
		>
			<SvgIcon def={copied ? ICON_CHECK : ICON_COPY} size={14} />
			<span>{copied ? 'Copied' : 'Copy'}</span>
		</button>
		<span class="ui-sr-only" role="status" aria-live="polite">
			{copied ? 'Copied to clipboard' : ''}
		</span>
	</header>

	<pre class="ui-code-pre"><code
			>{#each lines as line, i (i)}<span class="ui-code-line"
					>{#if lineNumbers}<span class="ui-code-ln" aria-hidden="true">{i + 1}</span>{/if}<span
						class="ui-code-text">{line || ' '}</span
					></span
				>{/each}</code
		></pre>
</div>

<style>
	.ui-codeblock {
		position: relative;
		isolation: isolate;
		width: 100%;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font, inherit);
		overflow: hidden;
	}

	.ui-codeblock.is-torn {
		padding-bottom: 12px;
	}

	.ui-codeblock.has-drawn-tear {
		background: transparent;
		border-color: transparent;
		overflow: visible;
	}

	.ui-code-tear {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		overflow: visible;
	}

	.ui-code-fill {
		fill: var(--ui-surface, #ffffff);
	}
	.ui-code-stroke {
		fill: none;
		stroke: var(--ui-border, #2b0f54);
		stroke-width: var(--ui-border-width, 2px);
		stroke-linejoin: round;
	}

	.ui-code-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 8px 12px;
		border-bottom: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 55%, transparent);
	}

	.ui-code-meta {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 0.8rem;
	}

	.ui-code-file {
		font-weight: 600;
	}

	.ui-code-lang {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.72rem;
		padding: 1px 6px;
		border-radius: 5px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		color: var(--ui-muted, #6b4718);
		background: var(--ui-bg, #fff5ed);
	}

	.ui-code-copy {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 9px;
		border-radius: var(--ui-radius-sm, 7px);
		border: 1.5px solid var(--ui-border, #2b0f54);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		font-size: 0.78rem;
		font-weight: 600;
		cursor: pointer;
	}

	.ui-code-copy:hover {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
	}

	.ui-code-copy:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	.ui-code-pre {
		margin: 0;
		padding: 12px 14px;
		overflow-x: auto;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.82rem;
		line-height: 1.5;
	}

	.ui-code-pre code {
		display: grid;
	}

	.ui-code-line {
		display: flex;
		gap: 12px;
	}

	.ui-code-ln {
		user-select: none;
		min-width: 2ch;
		text-align: right;
		color: var(--ui-muted, #6b4718);
		opacity: 0.6;
	}
</style>
