<script lang="ts" module>
	// Shared across all mounted <Markdown> instances so dynamic Slack emoji resolution
	// deduplicates concurrent batch lookups and reuses resolved CDN URLs instantaneously.
	const clientEmojiCache = new Map<string, string | null>();
	const pendingBatches = new Map<string, Promise<void>>();
</script>

<script lang="ts">
	import 'katex/dist/katex.min.css';
	import { ICON_CHECK, ICON_COPY } from '#ui/builtin-icons.ts';
	import {
		ensureMarkdownCodeLangs,
		extractSlackEmojiNames,
		renderMarkdown
	} from '#lib/markdown.ts';

	interface Props {
		source: string;
		emojis?: Readonly<Record<string, string>>;
		resolveEmojis?: boolean;
		allowHtml?: boolean;
		breaks?: boolean;
		class?: string;
	}

	let {
		source,
		emojis = {},
		resolveEmojis = true,
		allowHtml = false,
		breaks = false,
		class: className = ''
	}: Props = $props();

	const COPY_PATH = typeof ICON_COPY === 'string' ? ICON_COPY : '';
	const CHECK_PATH = typeof ICON_CHECK === 'string' ? ICON_CHECK : '';

	let proseEl: HTMLDivElement | undefined = $state();
	let cacheRevision = $state(0);
	let warmupRetries = 0;
	let langRevision = $state(0);

	const referencedEmojis = $derived.by(() => {
		if (!source || !source.includes(':')) return [] as string[];
		return extractSlackEmojiNames(source);
	});

	const mergedEmojis = $derived.by(() => {
		void cacheRevision;
		if (referencedEmojis.length === 0) return emojis;

		let merged: Record<string, string> | null = null;
		for (const name of referencedEmojis) {
			if (Object.hasOwn(emojis, name)) continue;
			const cached = clientEmojiCache.get(name);
			if (cached) {
				merged ??= { ...emojis };
				merged[name] = cached;
			}
		}
		return merged ?? emojis;
	});

	const html = $derived.by(() => {
		void langRevision;
		return renderMarkdown(source, {
			emojis: mergedEmojis,
			allowHtml,
			breaks
		});
	});

	$effect(() => {
		if (!source || (!source.includes('```') && !source.includes('~~~'))) return;
		let cancelled = false;
		void ensureMarkdownCodeLangs(source).then((loaded) => {
			if (!cancelled && loaded) langRevision++;
		});
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		if (!resolveEmojis || typeof fetch === 'undefined' || referencedEmojis.length === 0) return;

		const missing: string[] = [];
		for (const name of referencedEmojis) {
			if (Object.hasOwn(emojis, name)) continue;
			if (!clientEmojiCache.has(name)) {
				missing.push(name);
			}
		}
		if (missing.length === 0) return;

		const key = missing.slice().sort().join(',');
		let req = pendingBatches.get(key);
		if (!req) {
			req = (async () => {
				try {
					const res = await fetch(`/api/emojis?names=${encodeURIComponent(key)}`);
					if (!res.ok) return;
					const data = (await res.json()) as {
						emojis?: Record<string, string>;
						ready?: boolean;
					};
					const resolved = data.emojis ?? {};
					const ready = data.ready !== false || Object.keys(resolved).length > 0;
					for (const name of missing) {
						if (Object.hasOwn(resolved, name)) {
							clientEmojiCache.set(name, resolved[name]);
						} else if (ready) {
							clientEmojiCache.set(name, null);
						}
					}
					const retryDelays = [450, 800, 1500, 2500];
					if (!ready && warmupRetries < retryDelays.length) {
						const delayMs = retryDelays[warmupRetries++];
						// Background catalog sync is still warming up on cold boot; re-check once ready.
						setTimeout(() => {
							cacheRevision++;
						}, delayMs);
					}
				} catch {
					// Keep unresolved names uncached so transient network errors can retry later.
				} finally {
					pendingBatches.delete(key);
				}
			})();
			pendingBatches.set(key, req);
		}

		let cancelled = false;
		void req.then(() => {
			if (!cancelled) cacheRevision++;
		});
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		const root = proseEl;
		if (!root) return;

		const copyTimers = new WeakMap<HTMLButtonElement, ReturnType<typeof setTimeout>>();

		const copyText = async (text: string) => {
			if (navigator.clipboard?.writeText) {
				try {
					await navigator.clipboard.writeText(text);
					return;
				} catch {
					// Fall back to execCommand below when Clipboard API is restricted.
				}
			}
			const ta = document.createElement('textarea');
			ta.value = text;
			ta.setAttribute('readonly', '');
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			try {
				document.execCommand('copy');
			} catch {
				// ignore
			}
			document.body.removeChild(ta);
		};

		const onClick = (e: MouseEvent) => {
			const target = e.target instanceof Element ? e.target : null;
			const btn = target?.closest<HTMLButtonElement>('.md-code-copy');
			if (!btn || !root.contains(btn)) return;

			const block = btn.closest('.md-code');
			const rawCode = block?.querySelector('pre code')?.textContent ?? '';
			void copyText(rawCode);

			const prevTimer = copyTimers.get(btn);
			if (prevTimer) clearTimeout(prevTimer);

			const prevAria = btn.dataset.origAria ?? btn.getAttribute('aria-label') ?? 'Copy code';
			btn.dataset.origAria = prevAria;
			btn.dataset.copied = 'true';
			btn.title = 'Copied!';
			btn.setAttribute('aria-label', 'Copied code to clipboard');
			const pathEl = btn.querySelector('.md-code-ico path');
			if (pathEl && CHECK_PATH) pathEl.setAttribute('d', CHECK_PATH);

			const timer = setTimeout(() => {
				delete btn.dataset.copied;
				btn.title = 'Copy code';
				btn.setAttribute('aria-label', prevAria);
				if (pathEl && COPY_PATH) pathEl.setAttribute('d', COPY_PATH);
				copyTimers.delete(btn);
			}, 1500);
			copyTimers.set(btn, timer);
		};

		root.addEventListener('click', onClick);
		return () => root.removeEventListener('click', onClick);
	});
</script>

<div bind:this={proseEl} class="md-prose {className}">
	{@html html}
</div>

<style>
	.md-prose {
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font, inherit);
		line-height: 1.6;
		overflow-wrap: break-word;
	}

	.md-prose :global(> :first-child) {
		margin-top: 0;
	}

	.md-prose :global(> :last-child) {
		margin-bottom: 0;
	}

	.md-prose :global(h1),
	.md-prose :global(h2),
	.md-prose :global(h3),
	.md-prose :global(h4),
	.md-prose :global(h5),
	.md-prose :global(h6) {
		font-family: var(--ui-font-heading, inherit);
		line-height: 1.25;
		margin: 1.2em 0 0.5em;
		color: var(--ui-ink, #2b0f54);
	}

	.md-prose :global(h1) {
		font-size: 1.55rem;
		padding-bottom: 0.3em;
		border-bottom: 2px solid var(--ui-border-soft, #d5c6bd);
	}

	.md-prose :global(h2) {
		font-size: 1.28rem;
		padding-bottom: 0.25em;
		border-bottom: 1.5px dashed var(--ui-border-soft, #d5c6bd);
	}

	.md-prose :global(h3) {
		font-size: 1.08rem;
	}

	.md-prose :global(h4) {
		font-size: 0.96rem;
	}

	.md-prose :global(h5) {
		font-size: 0.88rem;
		letter-spacing: 0.02em;
	}

	.md-prose :global(h6) {
		font-size: 0.8rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ui-muted, #6b4718);
	}

	.md-prose :global(hr) {
		border: 0;
		border-top: 2px dashed var(--ui-border-soft, #d5c6bd);
		margin: 1.25em 0;
	}

	.md-prose :global(p),
	.md-prose :global(ul),
	.md-prose :global(ol),
	.md-prose :global(blockquote),
	.md-prose :global(pre),
	.md-prose :global(table) {
		margin: 0.65em 0;
	}

	.md-prose :global(ul),
	.md-prose :global(ol) {
		padding-left: 1.45em;
	}

	.md-prose :global(ul) {
		list-style-type: disc;
	}

	.md-prose :global(ul ul) {
		list-style-type: circle;
		margin: 0.25em 0;
	}

	.md-prose :global(ul ul ul) {
		list-style-type: square;
	}

	.md-prose :global(ol) {
		list-style-type: decimal;
	}

	.md-prose :global(ol ol),
	.md-prose :global(ul ol),
	.md-prose :global(ol ul) {
		margin: 0.25em 0;
	}

	.md-prose :global(li + li) {
		margin-top: 0.22em;
	}

	.md-prose :global(li:has(> input[type='checkbox'])) {
		list-style: none;
		margin-left: -1.1em;
	}

	.md-prose :global(li > input[type='checkbox']) {
		accent-color: var(--ui-accent, #ffbfea);
		margin-right: 0.45em;
		vertical-align: -0.1em;
	}

	.md-prose :global(a) {
		color: var(--ui-link, #2b0f54);
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.md-prose :global(del) {
		opacity: 0.68;
		text-decoration-thickness: 1.5px;
	}

	.md-prose :global(code) {
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.88em;
		padding: 0.12em 0.35em;
		border-radius: 5px;
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.md-prose :global(pre) {
		padding: 12px 14px;
		border-radius: 8px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface-muted, #f1e6dc);
		overflow-x: auto;
	}

	.md-prose :global(pre code) {
		padding: 0;
		background: transparent;
		font-size: 0.86rem;
		line-height: 1.55;
	}

	.md-prose :global(.md-code) {
		margin: 0.75em 0;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		overflow: hidden;
		contain: layout style;
	}

	.md-prose :global(.md-code pre.shiki) {
		margin: 0;
		padding: 14px 16px;
		border: 0;
		border-radius: 0;
		background: transparent !important;
		overflow-x: auto;
	}

	:global([data-ui-mode='dark']) .md-prose :global(pre.shiki),
	:global([data-ui-mode='dark']) .md-prose :global(pre.shiki span),
	:global(.dark) .md-prose :global(pre.shiki),
	:global(.dark) .md-prose :global(pre.shiki span) {
		color: var(--shiki-dark) !important;
	}

	.md-prose :global(.md-code-foot) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 5px 10px 5px 12px;
		border-top: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 55%, var(--ui-surface, #fff));
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.75rem;
		color: var(--ui-muted, #6b4718);
	}

	.md-prose :global(.md-code-lang) {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		font-weight: 700;
		color: var(--ui-ink, #2b0f54);
	}

	.md-prose :global(.md-lang-logo) {
		flex: none;
		display: block;
		border-radius: 4.5px;
		overflow: hidden;
	}

	.md-prose :global(.md-code-copy) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border-radius: var(--ui-radius-sm, 7px);
		border: 1.5px solid transparent;
		background: transparent;
		color: var(--ui-muted, #6b4718);
		cursor: pointer;
		transition:
			background-color 0.14s ease,
			border-color 0.14s ease,
			color 0.14s ease;
	}

	.md-prose :global(.md-code-copy:hover) {
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 80%, transparent);
		border-color: var(--ui-border-soft, #d5c6bd);
		color: var(--ui-ink, #2b0f54);
	}

	.md-prose :global(.md-code-copy:focus-visible) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.md-prose :global(.md-code-copy[data-copied='true']) {
		background: var(--ui-success-bg, color-mix(in srgb, #1b873f 14%, transparent));
		border-color: var(--ui-success, #1b873f);
		color: var(--ui-success, #1b873f);
	}

	.md-prose :global(blockquote) {
		padding: 0.45em 0.9em;
		border-left: 3px solid var(--ui-accent, #ffbfea);
		border-radius: 0 8px 8px 0;
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 45%, transparent);
		color: var(--ui-muted, #6b4718);
	}

	.md-prose :global(blockquote > :first-child) {
		margin-top: 0;
	}

	.md-prose :global(blockquote > :last-child) {
		margin-bottom: 0;
	}

	.md-prose :global(table) {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.92em;
	}

	.md-prose :global(th),
	.md-prose :global(td) {
		padding: 7px 11px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	.md-prose :global(th:not([align])),
	.md-prose :global(td:not([align])) {
		text-align: left;
	}

	.md-prose :global(th) {
		background: var(--ui-surface-muted, #f1e6dc);
		font-weight: 700;
	}

	.md-prose :global(tbody tr:nth-child(even)) {
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 38%, transparent);
	}

	.md-prose :global(img:not(.md-emoji)) {
		max-width: 100%;
		height: auto;
		border-radius: 8px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	.md-prose :global(.md-math-inline) {
		display: inline-block;
		max-width: 100%;
		max-height: 12em;
		vertical-align: baseline;
		overflow: hidden;
		contain: layout paint;
	}

	.md-prose :global(.md-math-display) {
		position: relative;
		margin: 0.85em 0;
		overflow-x: auto;
		overflow-y: hidden;
		contain: layout paint;
		padding: 2px 0;
	}

	.md-prose :global(.md-emoji) {
		display: inline-block;
		width: 1.25em;
		height: 1.25em;
		vertical-align: -0.24em;
		object-fit: contain;
	}
</style>
