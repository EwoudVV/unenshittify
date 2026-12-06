<script lang="ts" module>
	// Shared across all mounted <Markdown> instances so dynamic Slack emoji resolution
	// deduplicates concurrent batch lookups and reuses resolved CDN URLs instantaneously.
	const clientEmojiCache = new Map<string, string | null>();
	const pendingBatches = new Map<string, Promise<void>>();
</script>

<script lang="ts">
	import 'katex/dist/katex.min.css';
	import './markdown.css';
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
