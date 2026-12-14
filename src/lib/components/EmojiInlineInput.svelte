<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import {
		type EmojiSuggestion,
		extractEmojiNames,
		fetchEmojiSuggestions,
		filterLocalEmojiPool,
		getCachedEmojiSuggestions,
		getCachedEmojiUrl,
		recordEmojis,
		resolveMissingEmojis,
		subscribeEmojiCache
	} from '#lib/emojiClient.ts';

	interface Props {
		tag?: 'h1' | 'p';
		class?: string;
		value: string;
		emojis?: Readonly<Record<string, string>>;
		multiline?: boolean;
		oncommit: (nextValue: string) => void;
		oncancel: () => void;
	}

	let {
		tag = 'p',
		class: className = '',
		value,
		emojis = {},
		multiline = false,
		oncommit,
		oncancel
	}: Props = $props();

	let shellEl: HTMLDivElement | undefined = $state();
	let editEl: HTMLElement | undefined = $state();
	let flyoutListEl: HTMLDivElement | undefined = $state();

	let cacheRevision = $state(0);
	let emojiOpen = $state(false);
	let emojiQuery = $state('');
	let emojiItems = $state<EmojiSuggestion[]>([]);
	let emojiIndex = $state(0);
	let emojiLoading = $state(false);
	let flyoutLeft = $state(0);
	let flyoutTop = $state(28);

	let activeColonRange: { node: Text; start: number; end: number } | null = null;
	let searchDebounce: ReturnType<typeof setTimeout> | undefined;
	let activeAbort: AbortController | null = null;
	let closed = false;

	function lookupEmoji(name: string): string | undefined {
		const lower = name.toLowerCase();
		if (Object.hasOwn(emojis, lower)) return emojis[lower];
		if (Object.hasOwn(emojis, name)) return emojis[name];
		return getCachedEmojiUrl(lower);
	}

	function createEmojiImg(name: string, url: string): HTMLImageElement {
		const img = document.createElement('img');
		img.src = url;
		img.alt = `:${name}:`;
		img.title = `:${name}:`;
		img.dataset.emoji = `:${name}:`;
		img.className = 'inline-emoji';
		img.contentEditable = 'false';
		img.draggable = false;
		return img;
	}

	function serializeNode(node: Node): string {
		if (node.nodeType === Node.TEXT_NODE) {
			return (node.textContent ?? '').replace(/\u200B/g, '');
		}
		if (node.nodeType !== Node.ELEMENT_NODE) return '';
		const el = node as HTMLElement;
		if (el.tagName === 'IMG' && el.dataset.emoji) {
			return el.dataset.emoji;
		}
		if (el.tagName === 'BR') return '\n';

		let out = '';
		const children = Array.from(el.childNodes);
		for (let i = 0; i < children.length; i++) {
			const child = children[i];
			if (
				child.nodeType === Node.ELEMENT_NODE &&
				((child as HTMLElement).tagName === 'DIV' || (child as HTMLElement).tagName === 'P')
			) {
				if (out && !out.endsWith('\n')) out += '\n';
				out += serializeNode(child);
				if (i < children.length - 1 && !out.endsWith('\n')) out += '\n';
			} else {
				out += serializeNode(child);
			}
		}
		return out;
	}

	function getSerializedValue(): string {
		if (!editEl) return '';
		return serializeNode(editEl)
			.replace(/\r/g, '')
			.replace(/\n$/, (m, _offset, str) => (str.endsWith('\n\n') ? '\n' : ''))
			.trim();
	}

	function hydrate(el: HTMLElement, text: string) {
		el.innerHTML = '';
		if (!text) return;
		const lines = text.split('\n');
		const tokenRe = /:([a-z0-9_+-]{1,64}):/gi;

		lines.forEach((line, lineIdx) => {
			if (lineIdx > 0) {
				el.appendChild(document.createElement('br'));
			}
			let last = 0;
			let match: RegExpExecArray | null;
			tokenRe.lastIndex = 0;
			while ((match = tokenRe.exec(line)) !== null) {
				const url = lookupEmoji(match[1]);
				if (!url) continue;
				if (match.index > last) {
					el.appendChild(document.createTextNode(line.slice(last, match.index)));
				}
				el.appendChild(createEmojiImg(match[1], url));
				last = match.index + match[0].length;
			}
			if (last < line.length) {
				el.appendChild(document.createTextNode(line.slice(last)));
			}
		});
	}

	function focusAtEnd(el: HTMLElement) {
		el.focus();
		const sel = window.getSelection();
		if (!sel) return;
		const range = document.createRange();
		range.selectNodeContents(el);
		range.collapse(false);
		sel.removeAllRanges();
		sel.addRange(range);
	}

	function replaceRangeWithEmoji(
		textNode: Text,
		start: number,
		end: number,
		name: string,
		url: string
	) {
		if (!editEl) return;
		const full = textNode.textContent ?? '';
		const before = full.slice(0, start);
		const after = full.slice(end);
		const parent = textNode.parentNode;
		if (!parent) return;

		const img = createEmojiImg(name, url);
		const afterNode = document.createTextNode(after ? after : ' ');

		if (before) {
			textNode.textContent = before;
			parent.insertBefore(img, textNode.nextSibling);
		} else {
			parent.replaceChild(img, textNode);
		}
		parent.insertBefore(afterNode, img.nextSibling);

		const sel = window.getSelection();
		if (sel) {
			const r = document.createRange();
			r.setStart(afterNode, after ? 0 : 1);
			r.collapse(true);
			sel.removeAllRanges();
			sel.addRange(r);
		}
	}

	function updateFlyoutPosition(range: Range) {
		if (!shellEl) return;
		const shellRect = shellEl.getBoundingClientRect();
		const caretRect = range.getBoundingClientRect();
		const flyoutWidth = Math.min(280, Math.max(210, shellRect.width));

		if (caretRect.width === 0 && caretRect.height === 0 && caretRect.top === 0) {
			flyoutLeft = 0;
			flyoutTop = shellRect.height + 6;
			return;
		}

		const rawLeft = caretRect.left - shellRect.left;
		const maxLeft = Math.max(0, shellRect.width - flyoutWidth);
		flyoutLeft = Math.max(0, Math.min(rawLeft, maxLeft));
		flyoutTop = caretRect.bottom - shellRect.top + 6;
	}

	async function runEmojiSearch(q: string) {
		const key = q.toLowerCase();
		if (!key) {
			emojiItems = filterLocalEmojiPool('');
			emojiIndex = 0;
			emojiLoading = false;
			return;
		}

		const cached = getCachedEmojiSuggestions(key);
		if (cached !== null) {
			emojiItems = cached;
			emojiIndex = 0;
			emojiLoading = false;
			return;
		}

		const optimistic = filterLocalEmojiPool(key);
		if (optimistic.length > 0) {
			emojiItems = optimistic;
			emojiIndex = 0;
		}

		activeAbort?.abort();
		const controller = new AbortController();
		activeAbort = controller;
		emojiLoading = true;
		try {
			const items = await fetchEmojiSuggestions(key, controller.signal);
			if (emojiQuery.toLowerCase() === key) {
				emojiItems = items;
				emojiIndex = 0;
			}
		} catch (err) {
			if ((err as Error)?.name === 'AbortError') return;
		} finally {
			if (activeAbort === controller) {
				emojiLoading = false;
			}
		}
	}

	function detectColonQuery() {
		if (!editEl) return;
		const sel = window.getSelection();
		if (!sel || !sel.isCollapsed || sel.rangeCount === 0) {
			emojiOpen = false;
			return;
		}
		const range = sel.getRangeAt(0);
		if (range.startContainer.nodeType !== Node.TEXT_NODE) {
			emojiOpen = false;
			return;
		}
		const textNode = range.startContainer as Text;
		const before = (textNode.textContent ?? '').slice(0, range.startOffset);

		const completed = before.match(/(?:^|\s):([a-z0-9_+-]{1,64}):$/i);
		if (completed) {
			const url = lookupEmoji(completed[1]);
			if (url) {
				const start = range.startOffset - completed[1].length - 2;
				replaceRangeWithEmoji(textNode, start, range.startOffset, completed[1], url);
				emojiOpen = false;
				return;
			}
		}

		const match = before.match(/(?:^|\s):([a-z0-9_+-]{0,32})$/i);
		if (!match) {
			emojiOpen = false;
			activeColonRange = null;
			return;
		}

		const query = match[1];
		activeColonRange = {
			node: textNode,
			start: range.startOffset - query.length - 1,
			end: range.startOffset
		};
		emojiQuery = query;
		emojiOpen = true;
		updateFlyoutPosition(range);

		clearTimeout(searchDebounce);
		if (getCachedEmojiSuggestions(query) !== null) {
			void runEmojiSearch(query);
		} else {
			const optimistic = filterLocalEmojiPool(query);
			if (optimistic.length > 0) {
				emojiItems = optimistic;
				emojiIndex = 0;
			}
			searchDebounce = setTimeout(() => void runEmojiSearch(query), 70);
		}
	}

	function selectEmoji(item: EmojiSuggestion) {
		if (!editEl || !activeColonRange) return;
		const { node, start, end } = activeColonRange;
		replaceRangeWithEmoji(node, start, end, item.name, item.imageUrl);
		emojiOpen = false;
		activeColonRange = null;
	}

	function scrollActiveEmojiIntoView() {
		const container = flyoutListEl;
		if (!container) return;
		const el = container.querySelector<HTMLElement>(`[data-emoji-idx="${emojiIndex}"]`);
		el?.scrollIntoView({ block: 'nearest' });
	}

	function handleInput() {
		detectColonQuery();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (emojiOpen) {
			if (e.key === 'ArrowDown') {
				e.preventDefault();
				if (emojiItems.length > 0) {
					emojiIndex = (emojiIndex + 1) % emojiItems.length;
					void tick().then(scrollActiveEmojiIntoView);
				}
				return;
			}
			if (e.key === 'ArrowUp') {
				e.preventDefault();
				if (emojiItems.length > 0) {
					emojiIndex = (emojiIndex - 1 + emojiItems.length) % emojiItems.length;
					void tick().then(scrollActiveEmojiIntoView);
				}
				return;
			}
			if (e.key === 'Enter' || e.key === 'Tab') {
				if (emojiItems.length > 0) {
					e.preventDefault();
					selectEmoji(emojiItems[emojiIndex] ?? emojiItems[0]);
					return;
				}
			}
			if (e.key === 'Escape') {
				e.preventDefault();
				emojiOpen = false;
				return;
			}
		}

		if (e.key === 'Escape') {
			e.preventDefault();
			closed = true;
			oncancel();
			return;
		}
		if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			if (closed) return;
			closed = true;
			oncommit(getSerializedValue());
		}
	}

	function handleBlur() {
		if (closed) return;
		closed = true;
		emojiOpen = false;
		oncommit(getSerializedValue());
	}

	onMount(() => {
		recordEmojis(emojis);
		const unsub = subscribeEmojiCache(() => {
			cacheRevision += 1;
		});

		if (editEl) {
			hydrate(editEl, value);
			focusAtEnd(editEl);
		}

		const missing = extractEmojiNames(value);
		if (missing.length > 0) {
			void resolveMissingEmojis(missing, emojis);
		}

		return unsub;
	});

	$effect(() => {
		void cacheRevision;
		if (!editEl) return;
		const current = getSerializedValue();
		const hasUnrendered =
			current.includes(':') &&
			extractEmojiNames(current).some(
				(n) => lookupEmoji(n) && !editEl!.querySelector(`img[data-emoji=":${n}:" i]`)
			);
		if (hasUnrendered) {
			hydrate(editEl, current);
			focusAtEnd(editEl);
		}
	});

	onDestroy(() => {
		clearTimeout(searchDebounce);
		activeAbort?.abort();
	});
</script>

<div class="emoji-inline-shell" bind:this={shellEl}>
	{#if tag === 'h1'}
		<!-- svelte-ignore a11y_missing_content -->
		<h1
			bind:this={editEl}
			class={className}
			contenteditable="plaintext-only"
			oninput={handleInput}
			onkeydown={handleKeydown}
			onblur={handleBlur}
		></h1>
	{:else}
		<p
			bind:this={editEl}
			class={className}
			contenteditable="plaintext-only"
			oninput={handleInput}
			onkeydown={handleKeydown}
			onblur={handleBlur}
		></p>
	{/if}

	{#if emojiOpen}
		<div
			class="emoji-flyout"
			role="listbox"
			aria-label="emoji suggestions"
			style:left="{flyoutLeft}px"
			style:top="{flyoutTop}px"
		>
			<div class="emoji-flyout-head">
				<span>emojis matching <code>:{emojiQuery}</code></span>
				{#if emojiLoading}
					<span class="emoji-loading">searching...</span>
				{/if}
			</div>
			{#if emojiItems.length === 0}
				<div class="emoji-empty">
					{emojiLoading ? 'loading emojis...' : `no emojis found for :${emojiQuery}`}
				</div>
			{:else}
				<div class="emoji-list" bind:this={flyoutListEl}>
					{#each emojiItems as item, idx (item.name)}
						<button
							type="button"
							role="option"
							aria-selected={idx === emojiIndex}
							data-emoji-idx={idx}
							class="emoji-opt"
							class:is-active={idx === emojiIndex}
							onmousedown={(e) => {
								e.preventDefault();
								selectEmoji(item);
							}}
							onmouseenter={() => (emojiIndex = idx)}
						>
							<img src={item.imageUrl} alt={item.name} loading="lazy" />
							<span class="emoji-name">:{item.name}:</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.emoji-inline-shell {
		position: relative;
		width: 100%;
	}

	.emoji-inline-shell :global(.inline-editing) {
		outline: none;
		border-bottom: 1.5px dashed var(--ui-border, #230b47);
		padding-bottom: 1px;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		margin: 0;
	}

	.emoji-inline-shell :global(.inline-emoji) {
		display: inline-block;
		width: 1.2em;
		height: 1.2em;
		vertical-align: -0.22em;
		object-fit: contain;
		margin: 0 1px;
		user-select: none;
	}

	.emoji-flyout {
		position: absolute;
		z-index: 60;
		width: min(290px, max(220px, 100%));
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		box-shadow: 0 8px 22px rgba(0, 0, 0, 0.28);
		overflow: hidden;
		font-family: var(--ui-font, 'pirkkala', sans-serif);
		font-size: 13px;
		font-weight: 400;
		line-height: 1.3;
		text-transform: none;
	}

	.emoji-flyout-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 10px;
		font-size: 11px;
		color: var(--ui-muted, #6d5b49);
		border-bottom: 1px solid var(--ui-border-soft, color-mix(in srgb, var(--ui-border, #230b47) 18%, transparent));
	}

	.emoji-loading {
		color: var(--ui-muted, #523d2d);
	}

	.emoji-empty {
		padding: 12px 10px;
		font-size: 12.5px;
		color: var(--ui-muted, #6d5b49);
	}

	.emoji-list {
		max-height: 220px;
		overflow-y: auto;
		padding: 4px;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.emoji-opt {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 5px 8px;
		border: 0;
		border-radius: 6px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		font-size: 13px;
		text-align: left;
		cursor: pointer;
	}

	.emoji-opt.is-active,
	.emoji-opt:hover {
		background: var(--ui-selected-bg, color-mix(in srgb, var(--ui-accent, #ffbfea) 25%, transparent));
		color: var(--ui-ink, #2b0f54);
	}

	.emoji-opt img {
		width: 18px;
		height: 18px;
		object-fit: contain;
		flex: 0 0 auto;
	}

	.emoji-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
