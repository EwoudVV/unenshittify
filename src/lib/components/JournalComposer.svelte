<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import Markdown from '#lib/components/Markdown.svelte';
	import {
		JOURNAL_MAX_HOURS,
		JOURNAL_MIN_CHARS,
		JOURNAL_MIN_HOURS,
		countJournalChars,
		countJournalImages,
		isOneDecimalHours,
		requiredJournalImages
	} from '#lib/journal.ts';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import ToggleGroup from '#ui/ToggleGroup.svelte';
	import { tick } from 'svelte';

	interface JournalValues {
		title?: string;
		content?: string;
		timeLogged?: string;
		lapseUrl?: string;
	}

	interface EmojiSuggestion {
		name: string;
		imageUrl: string;
		aliasOf: string | null;
	}

	interface Props {
		projectId: number;
		action?: string;
		entryId?: number;
		submitLabel?: string;
		emojis?: Readonly<Record<string, string>>;
		initialValues?: JournalValues;
		errorMessage?: string;
		onSuccess?: () => void;
		onCancel?: () => void;
	}

	let {
		projectId,
		action = '?/addJournalEntry',
		entryId,
		submitLabel = 'save entry',
		emojis = {},
		initialValues = {},
		errorMessage = '',
		onSuccess,
		onCancel
	}: Props = $props();

	const isEditMode = $derived(entryId !== undefined);
	const draftKey = $derived(`unenshittify:journal-draft:${projectId}`);

	function clearDraft() {
		if (typeof window === 'undefined') return;
		try {
			window.localStorage.removeItem(draftKey);
		} catch {
			// ignore storage errors
		}
	}

	let title = $state('');
	let timeLogged = $state('1');
	let lapseUrl = $state('');
	let content = $state('');

	const timeLoggedStr = $derived(String(timeLogged ?? '').trim());
	const parsedHours = $derived(Number(timeLoggedStr));
	const hoursValid = $derived(
		isOneDecimalHours(timeLoggedStr) &&
			Number.isFinite(parsedHours) &&
			parsedHours >= JOURNAL_MIN_HOURS &&
			parsedHours <= JOURNAL_MAX_HOURS
	);
	const charCount = $derived(countJournalChars(content));
	const imageCount = $derived(countJournalImages(content));
	const reqImages = $derived(
		requiredJournalImages(hoursValid ? parsedHours : JOURNAL_MIN_HOURS)
	);
	const charsOk = $derived(charCount >= JOURNAL_MIN_CHARS);
	const imagesOk = $derived(imageCount >= reqImages);

	// Known emoji map (server-resolved + newly discovered via search)
	let discoveredEmojis = $state<Record<string, string>>({});
	const knownEmojis = $derived<Record<string, string>>({ ...emojis, ...discoveredEmojis });

	let initialized = false;
	$effect(() => {
		if (initialized) return;
		initialized = true;

		let draft: JournalValues | null = null;
		if (!isEditMode && typeof window !== 'undefined') {
			try {
				const raw = window.localStorage.getItem(draftKey);
				if (raw) draft = JSON.parse(raw) as JournalValues;
			} catch {
				// ignore malformed draft
			}
		}

		title = initialValues.title ?? draft?.title ?? '';
		timeLogged = initialValues.timeLogged ?? draft?.timeLogged ?? '1';
		lapseUrl = initialValues.lapseUrl ?? draft?.lapseUrl ?? '';
		content = initialValues.content ?? draft?.content ?? '';
	});

	// Persist unsubmitted draft across accidental refreshes (for new entries only)
	$effect(() => {
		if (!initialized || isEditMode || typeof window === 'undefined') return;
		const hasData = Boolean(
			title.trim() || content.trim() || lapseUrl.trim() || (timeLogged && timeLogged !== '1')
		);
		try {
			if (hasData) {
				window.localStorage.setItem(
					draftKey,
					JSON.stringify({ title, timeLogged, lapseUrl, content })
				);
			} else {
				window.localStorage.removeItem(draftKey);
			}
		} catch {
			// ignore quota/private-mode errors
		}
	});

	let editorMode = $state<'write' | 'preview'>('write');
	let saving = $state(false);
	let uploadingImage = $state(false);
	let uploadError = $state('');
	let isDragging = $state(false);

	let editorShellEl = $state<HTMLDivElement | undefined>(undefined);
	let editorEl = $state<HTMLDivElement | undefined>(undefined);
	let imageInputEl = $state<HTMLInputElement | undefined>(undefined);

	// Emoji autocomplete flyout state
	let emojiOpen = $state(false);
	let emojiQuery = $state('');
	let emojiItems = $state<EmojiSuggestion[]>([]);
	let emojiLoading = $state(false);
	let emojiIndex = $state(0);
	let flyoutLeft = $state(8);
	let flyoutTop = $state(48);
	let emojiBtnEls = $state<(HTMLButtonElement | undefined)[]>([]);
	let activeColonRange = $state<{ node: Text; start: number; end: number } | null>(null);
	const FETCH_LIMIT = 40;
	const DISPLAY_LIMIT = 14;
	const queryCache = new Map<string, EmojiSuggestion[]>();
	const localPool = new Map<string, EmojiSuggestion>();
	let searchDebounce: ReturnType<typeof setTimeout> | undefined;
	let activeAbort: AbortController | null = null;

	const modeOptions = [
		{ value: 'write', label: 'write', icon: 'pencil' as const },
		{ value: 'preview', label: 'preview', icon: 'eye' as const }
	];

	function createEmojiImg(name: string, url: string): HTMLImageElement {
		const img = document.createElement('img');
		img.className = 'inline-emoji';
		img.src = url;
		img.alt = `:${name}:`;
		img.title = `:${name}:`;
		img.dataset.emoji = `:${name}:`;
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
				const inner = serializeNode(child);
				out += inner;
				if (i < children.length - 1 && !out.endsWith('\n')) out += '\n';
			} else {
				out += serializeNode(child);
			}
		}
		return out;
	}

	function syncContentFromEditor() {
		if (!editorEl) return;
		content = serializeNode(editorEl).replace(/\n$/, (m, offset, str) =>
			str.endsWith('\n\n') ? '\n' : ''
		);
	}

	function hydrateEditor(el: HTMLDivElement, md: string) {
		el.innerHTML = '';
		if (!md) return;
		const lines = md.split('\n');
		const tokenRe = /:([a-z0-9_+-]{1,64}):/gi;

		lines.forEach((line, lineIdx) => {
			if (lineIdx > 0) {
				el.appendChild(document.createElement('br'));
			}
			let last = 0;
			let match: RegExpExecArray | null;
			tokenRe.lastIndex = 0;
			while ((match = tokenRe.exec(line)) !== null) {
				const name = match[1].toLowerCase();
				const url = knownEmojis[name];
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

	// Re-hydrate editor whenever switching back to write mode or when newly resolved emojis arrive
	$effect(() => {
		void knownEmojis;
		if (editorMode === 'write' && editorEl) {
			const current = serializeNode(editorEl);
			const hasUnrenderedEmoji =
				content.includes(':') &&
				Array.from(content.matchAll(/:([a-z0-9_+-]{1,64}):/gi)).some(
					(m) => knownEmojis[m[1].toLowerCase()] && !editorEl!.querySelector(`img[data-emoji=":${m[1]}:" i]`)
				);
			if (current !== content || hasUnrenderedEmoji) {
				hydrateEditor(editorEl, content);
			}
		}
	});

	// On mount/restore from localStorage, resolve any :emoji: tokens not yet in knownEmojis
	$effect(() => {
		if (!content.includes(':')) return;
		const missing = Array.from(
			new Set(
				Array.from(content.matchAll(/:([a-z0-9_+-]{1,64}):/gi))
					.map((m) => m[1].toLowerCase())
					.filter((name) => !knownEmojis[name])
			)
		);
		if (missing.length === 0) return;
		void fetch(`/api/emojis?names=${encodeURIComponent(missing.join(','))}`)
			.then((r) => (r.ok ? (r.json() as Promise<{ emojis?: Record<string, string> }>) : null))
			.then((data) => {
				if (!data?.emojis || Object.keys(data.emojis).length === 0) return;
				discoveredEmojis = { ...discoveredEmojis, ...data.emojis };
			})
			.catch(() => {});
	});

	function captureCaretRange(): Range | null {
		if (!editorEl) return null;
		const sel = window.getSelection();
		if (!sel || sel.rangeCount === 0) return null;
		const range = sel.getRangeAt(0);
		if (!editorEl.contains(range.commonAncestorContainer)) return null;
		return range.cloneRange();
	}

	function getDropCaretRange(e: DragEvent): Range | null {
		if (!editorEl) return null;
		const doc = document as Document & {
			caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
			caretRangeFromPoint?: (x: number, y: number) => Range | null;
		};
		let range: Range | null = null;
		if (typeof doc.caretPositionFromPoint === 'function') {
			const pos = doc.caretPositionFromPoint(e.clientX, e.clientY);
			if (pos && editorEl.contains(pos.offsetNode)) {
				range = document.createRange();
				range.setStart(pos.offsetNode, pos.offset);
				range.collapse(true);
			}
		} else if (typeof doc.caretRangeFromPoint === 'function') {
			const r = doc.caretRangeFromPoint(e.clientX, e.clientY);
			if (r && editorEl.contains(r.commonAncestorContainer)) {
				range = r;
			}
		}
		return range ?? captureCaretRange();
	}

	function insertPlainTextAtCaret(text: string, targetRange?: Range | null) {
		if (!editorEl) return;
		const activeRange =
			targetRange && editorEl.contains(targetRange.commonAncestorContainer)
				? targetRange
				: captureCaretRange();

		editorEl.focus();
		const sel = window.getSelection();
		if (!activeRange || !sel) {
			const node = document.createTextNode(text);
			editorEl.appendChild(node);
			if (sel) {
				const endRange = document.createRange();
				endRange.setStartAfter(node);
				endRange.collapse(true);
				sel.removeAllRanges();
				sel.addRange(endRange);
			}
			syncContentFromEditor();
			return;
		}

		activeRange.deleteContents();
		const node = document.createTextNode(text);
		activeRange.insertNode(node);
		activeRange.setStartAfter(node);
		activeRange.collapse(true);
		sel.removeAllRanges();
		sel.addRange(activeRange);
		syncContentFromEditor();
	}

	function wrapSelectionText(prefix: string, suffix: string, placeholder: string) {
		if (!editorEl) return;
		editorEl.focus();
		const sel = window.getSelection();
		const selected = sel && !sel.isCollapsed ? sel.toString() : '';
		const inner = selected || placeholder;
		insertPlainTextAtCaret(`${prefix}${inner}${suffix}`);
	}

	function prefixSelectedLines(prefix: string, placeholder: string) {
		if (!editorEl) return;
		editorEl.focus();
		const sel = window.getSelection();
		const selected = sel && !sel.isCollapsed ? sel.toString() : '';
		const body = selected || placeholder;
		const formatted = body
			.split('\n')
			.map((l) => (l.startsWith(prefix) ? l : `${prefix}${l}`))
			.join('\n');
		insertPlainTextAtCaret(`\n${formatted}`);
	}

	function insertCode() {
		if (!editorEl) return;
		editorEl.focus();
		const sel = window.getSelection();
		const selected = sel && !sel.isCollapsed ? sel.toString() : '';
		if (selected.includes('\n')) {
			insertPlainTextAtCaret(`\`\`\`\n${selected}\n\`\`\``);
		} else {
			insertPlainTextAtCaret(`\`${selected || 'code'}\``);
		}
	}

	function insertLink() {
		if (!editorEl) return;
		editorEl.focus();
		const sel = window.getSelection();
		const selected = sel && !sel.isCollapsed ? sel.toString() : '';
		insertPlainTextAtCaret(`[${selected || 'link text'}](https://)`);
	}

	function filterLocalPool(q: string): EmojiSuggestion[] {
		const lower = q.toLowerCase();
		const out: EmojiSuggestion[] = [];
		for (const item of localPool.values()) {
			if (!lower || item.name.toLowerCase().includes(lower)) {
				out.push(item);
				if (out.length >= DISPLAY_LIMIT) break;
			}
		}
		// Prefer prefix matches first, just like Slack
		if (lower) {
			out.sort((a, b) => {
				const aStarts = a.name.toLowerCase().startsWith(lower) ? 0 : 1;
				const bStarts = b.name.toLowerCase().startsWith(lower) ? 0 : 1;
				return aStarts - bStarts || a.name.localeCompare(b.name);
			});
		}
		return out;
	}

	function findExhaustivePrefix(q: string): EmojiSuggestion[] | null {
		for (let len = q.length - 1; len >= 1; len--) {
			const prefix = q.slice(0, len);
			const cached = queryCache.get(prefix);
			if (cached && cached.length < FETCH_LIMIT) {
				const filtered = cached.filter((item) => item.name.toLowerCase().includes(q));
				return filtered.slice(0, DISPLAY_LIMIT);
			}
		}
		return null;
	}

	async function fetchEmojiSuggestions(q: string) {
		const key = q.toLowerCase();
		if (!key) {
			emojiItems = filterLocalPool('');
			emojiIndex = 0;
			emojiLoading = false;
			return;
		}

		// 1. Exact cache hit -> 0ms
		if (queryCache.has(key)) {
			emojiItems = (queryCache.get(key) ?? []).slice(0, DISPLAY_LIMIT);
			emojiIndex = 0;
			emojiLoading = false;
			return;
		}

		// 2. If a shorter prefix already returned < FETCH_LIMIT results, filter locally -> 0ms, 0 network
		const localExact = findExhaustivePrefix(key);
		if (localExact !== null) {
			emojiItems = localExact;
			emojiIndex = 0;
			emojiLoading = false;
			return;
		}

		// 3. Immediately show optimistic local matches while fetching
		const optimistic = filterLocalPool(key);
		if (optimistic.length > 0) {
			emojiItems = optimistic;
			emojiIndex = 0;
		}

		activeAbort?.abort();
		const controller = new AbortController();
		activeAbort = controller;
		emojiLoading = true;

		try {
			const res = await fetch(`/api/emojis?q=${encodeURIComponent(key)}&limit=${FETCH_LIMIT}`, {
				signal: controller.signal
			});
			if (!res.ok) return;
			const data = (await res.json()) as { items?: EmojiSuggestion[] };
			const items = data.items ?? [];
			queryCache.set(key, items);
			for (const item of items) {
				const k = item.name.toLowerCase();
				discoveredEmojis[k] = item.imageUrl;
				localPool.set(k, item);
			}
			if (emojiQuery.toLowerCase() === key) {
				emojiItems = items.slice(0, DISPLAY_LIMIT);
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

	function updateFlyoutPosition(range: Range) {
		if (!editorShellEl) return;
		const shellRect = editorShellEl.getBoundingClientRect();
		const caretRect = range.getBoundingClientRect();
		const flyoutWidth = Math.min(290, Math.max(200, shellRect.width - 16));

		if (caretRect.width === 0 && caretRect.height === 0 && caretRect.top === 0) {
			flyoutLeft = 8;
			flyoutTop = 76;
			return;
		}

		const rawLeft = caretRect.left - shellRect.left;
		const maxLeft = Math.max(8, shellRect.width - flyoutWidth - 8);
		flyoutLeft = Math.max(8, Math.min(rawLeft, maxLeft));
		flyoutTop = caretRect.bottom - shellRect.top + 6;
	}

	function detectColonQuery() {
		if (!editorEl) return;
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

		// Check if user just finished typing `:name:` directly -> render live!
		const completed = before.match(/(?:^|\s):([a-z0-9_+-]{1,64}):$/i);
		if (completed) {
			const name = completed[1].toLowerCase();
			const url = knownEmojis[name];
			if (url) {
				const start = range.startOffset - completed[1].length - 2;
				replaceRangeWithEmoji(textNode, start, range.startOffset, completed[1], url);
				emojiOpen = false;
				return;
			}
		}

		// Otherwise check for an open `:query`
		const match = before.match(/(?:^|\s):([a-z0-9_+-]{0,32})$/i);
		if (!match) {
			emojiOpen = false;
			activeColonRange = null;
			return;
		}

		const query = match[1];
		const colonStart = range.startOffset - query.length - 1;
		activeColonRange = { node: textNode, start: colonStart, end: range.startOffset };
		emojiQuery = query;
		emojiOpen = true;
		updateFlyoutPosition(range);

		clearTimeout(searchDebounce);
		if (queryCache.has(query.toLowerCase()) || findExhaustivePrefix(query.toLowerCase()) !== null) {
			void fetchEmojiSuggestions(query);
		} else {
			searchDebounce = setTimeout(() => {
				void fetchEmojiSuggestions(query);
			}, 90);
		}
	}

	function replaceRangeWithEmoji(
		textNode: Text,
		start: number,
		end: number,
		name: string,
		url: string
	) {
		if (!editorEl) return;
		discoveredEmojis[name.toLowerCase()] = url;

		const range = document.createRange();
		range.setStart(textNode, Math.max(0, start));
		range.setEnd(textNode, Math.min(textNode.length, end));
		range.deleteContents();

		const img = createEmojiImg(name, url);
		const space = document.createTextNode(' ');
		range.insertNode(space);
		range.insertNode(img);

		const sel = window.getSelection();
		if (sel) {
			const next = document.createRange();
			next.setStartAfter(space);
			next.collapse(true);
			sel.removeAllRanges();
			sel.addRange(next);
		}
		syncContentFromEditor();
	}

	function pickEmoji(item: EmojiSuggestion) {
		if (!editorEl) return;
		editorEl.focus();
		if (activeColonRange && editorEl.contains(activeColonRange.node)) {
			replaceRangeWithEmoji(
				activeColonRange.node,
				activeColonRange.start,
				activeColonRange.end,
				item.name,
				item.imageUrl
			);
		} else {
			discoveredEmojis[item.name.toLowerCase()] = item.imageUrl;
			const sel = window.getSelection();
			const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
			const img = createEmojiImg(item.name, item.imageUrl);
			const space = document.createTextNode(' ');
			if (range && editorEl.contains(range.commonAncestorContainer)) {
				range.deleteContents();
				range.insertNode(space);
				range.insertNode(img);
				const next = document.createRange();
				next.setStartAfter(space);
				next.collapse(true);
				sel?.removeAllRanges();
				sel?.addRange(next);
			} else {
				editorEl.appendChild(img);
				editorEl.appendChild(space);
			}
			syncContentFromEditor();
		}
		emojiOpen = false;
		activeColonRange = null;
	}

	async function openEmojiPickerFromToolbar() {
		if (!editorEl) return;
		editorEl.focus();
		insertPlainTextAtCaret(':');
		await tick();
		detectColonQuery();
	}

	function handleHoursInput(e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		let val = el.value;
		if (val.includes('.')) {
			val = val.replace(/^(\d+\.\d).+$/, '$1');
		}
		const num = Number(val);
		if (val !== '' && Number.isFinite(num) && num > JOURNAL_MAX_HOURS) {
			val = String(JOURNAL_MAX_HOURS);
		}
		if (el.value !== val) {
			el.value = val;
		}
		timeLogged = val;
	}

	async function uploadSingleImage(file: File): Promise<string | null> {
		try {
			const fd = new FormData();
			fd.append('image', file);
			const res = await fetch('?/uploadJournalImage', { method: 'POST', body: fd });
			const raw = await res.text();
			const parsed = deserialize(raw);

			if (parsed.type === 'success' && parsed.data && typeof parsed.data.imageUrl === 'string') {
				const alt = file.name.replace(/\.[^.]+$/, '').replace(/[\[\]]/g, '') || 'image';
				return `![${alt}](${parsed.data.imageUrl})`;
			}
			if (parsed.type === 'failure' && parsed.data && typeof parsed.data.imageError === 'string') {
				uploadError = parsed.data.imageError;
			} else {
				uploadError = 'couldnt upload that image.';
			}
		} catch {
			uploadError = 'couldnt upload that image.';
		}
		return null;
	}

	async function uploadAndInsertImages(files: File[], targetRange?: Range | null) {
		if (files.length === 0) return;
		const savedRange = targetRange ?? captureCaretRange();
		uploadError = '';
		uploadingImage = true;
		try {
			const results = await Promise.all(files.map((file) => uploadSingleImage(file)));
			const markdownLines = results.filter((line): line is string => line !== null);
			if (markdownLines.length > 0) {
				insertPlainTextAtCaret(`\n${markdownLines.join('\n')}\n`, savedRange);
			}
		} finally {
			uploadingImage = false;
		}
	}

	function handleDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		const dropRange = getDropCaretRange(e);
		const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
		if (files.length > 0) {
			void uploadAndInsertImages(files, dropRange);
		}
	}

	function handlePaste(e: ClipboardEvent) {
		const items = Array.from(e.clipboardData?.items ?? []);
		const imageFiles = items
			.filter((item) => item.type.startsWith('image/'))
			.map((item) => item.getAsFile())
			.filter((f): f is File => f !== null);
		if (imageFiles.length > 0) {
			e.preventDefault();
			void uploadAndInsertImages(imageFiles);
			return;
		}
		const text = e.clipboardData?.getData('text/plain');
		if (text !== undefined) {
			e.preventDefault();
			insertPlainTextAtCaret(text);
		}
	}

	function scrollActiveEmojiIntoView() {
		void tick().then(() => {
			emojiBtnEls[emojiIndex]?.scrollIntoView({ block: 'nearest' });
		});
	}

	function handleEditorKeydown(e: KeyboardEvent) {
		if (emojiOpen) {
			if (e.key === 'ArrowDown' && emojiItems.length > 0) {
				e.preventDefault();
				emojiIndex = (emojiIndex + 1) % emojiItems.length;
				scrollActiveEmojiIntoView();
				return;
			}
			if (e.key === 'ArrowUp' && emojiItems.length > 0) {
				e.preventDefault();
				emojiIndex = (emojiIndex - 1 + emojiItems.length) % emojiItems.length;
				scrollActiveEmojiIntoView();
				return;
			}
			if ((e.key === 'Enter' || e.key === 'Tab') && emojiItems.length > 0) {
				e.preventDefault();
				pickEmoji(emojiItems[emojiIndex] ?? emojiItems[0]);
				return;
			}
			if (e.key === 'Escape') {
				e.preventDefault();
				emojiOpen = false;
				return;
			}
		}

		if (!(e.metaKey || e.ctrlKey)) return;
		const k = e.key.toLowerCase();
		if (k === 'b') {
			e.preventDefault();
			wrapSelectionText('**', '**', 'bold text');
		} else if (k === 'i') {
			e.preventDefault();
			wrapSelectionText('*', '*', 'italic text');
		} else if (k === 'k') {
			e.preventDefault();
			insertLink();
		}
	}
</script>

<form
	method="POST"
	{action}
	class="journal-form"
	use:enhance={({ formData }) => {
		syncContentFromEditor();
		formData.set('content', content);
		saving = true;
		return async ({ result, update }) => {
			saving = false;
			await update();
			if (result.type === 'success') {
				if (!isEditMode) {
					clearDraft();
					title = '';
					timeLogged = '1';
					lapseUrl = '';
					content = '';
					if (editorEl) editorEl.innerHTML = '';
				}
				editorMode = 'write';
				emojiOpen = false;
				onSuccess?.();
			}
		};
	}}
>
	{#if entryId !== undefined}
		<input type="hidden" name="entryId" value={entryId} />
	{/if}
	{#if errorMessage}
		<Alert variant="danger">{errorMessage}</Alert>
	{/if}
	{#if uploadError}
		<Alert variant="danger">{uploadError}</Alert>
	{/if}

	<label class="j-field">
		<span class="j-label">title</span>
		<Input
			name="title"
			placeholder="wired up the rotary encoder"
			bind:value={title}
			required
		/>
	</label>

	<div class="j-row">
		<label class="j-field">
			<span class="j-label">hours logged</span>
			<Input
				name="timeLogged"
				type="number"
				step="0.1"
				min={JOURNAL_MIN_HOURS}
				max={JOURNAL_MAX_HOURS}
				placeholder="1"
				bind:value={timeLogged}
				oninput={handleHoursInput}
				required
			/>
		</label>

		<label class="j-field">
			<span class="j-label">lapse / media links (optional, comma-separated)</span>
			<Input
				name="lapseUrl"
				type="text"
				placeholder="https://..., https://..."
				bind:value={lapseUrl}
			/>
		</label>
	</div>

	<div class="j-field">
		<div class="editor-head">
			<span class="j-label">what did you work on?</span>
			<ToggleGroup bind:value={editorMode} options={modeOptions} type="single" size="sm" />
		</div>

		<input type="hidden" name="content" value={content} />
		<input
			bind:this={imageInputEl}
			class="sr-only-input"
			type="file"
			accept="image/png,image/jpeg,image/webp"
			multiple
			onchange={(e) => {
				const files = Array.from(e.currentTarget.files ?? []);
				if (files.length > 0) void uploadAndInsertImages(files);
				e.currentTarget.value = '';
			}}
		/>

		{#if editorMode === 'write'}
			<div
				bind:this={editorShellEl}
				class="editor-shell"
				class:is-dragging={isDragging}
				ondragover={(e) => {
					e.preventDefault();
					isDragging = true;
				}}
				ondragleave={() => (isDragging = false)}
				ondrop={handleDrop}
				role="region"
				aria-label="journal markdown editor"
			>
				<div class="toolbar" role="toolbar" aria-label="formatting tools">
					<button
						type="button"
						class="tb-btn"
						title="Bold (Ctrl/Cmd+B)"
						onclick={() => wrapSelectionText('**', '**', 'bold text')}
					>
						<strong>B</strong>
					</button>
					<button
						type="button"
						class="tb-btn"
						title="Italic (Ctrl/Cmd+I)"
						onclick={() => wrapSelectionText('*', '*', 'italic text')}
					>
						<em>I</em>
					</button>
					<button
						type="button"
						class="tb-btn"
						title="Strikethrough"
						onclick={() => wrapSelectionText('~~', '~~', 'strikethrough')}
					>
						<s>S</s>
					</button>

					<span class="tb-sep" aria-hidden="true"></span>

					<button
						type="button"
						class="tb-btn"
						title="Link (Ctrl/Cmd+K)"
						aria-label="Insert link"
						onclick={insertLink}
					>
						<Icon name="link" size={15} />
					</button>
					<button
						type="button"
						class="tb-btn"
						title="Bulleted list"
						aria-label="Bulleted list"
						onclick={() => prefixSelectedLines('- ', 'list item')}
					>
						<Icon name="bulletlist" size={15} />
					</button>
					<button
						type="button"
						class="tb-btn"
						title="Blockquote"
						aria-label="Blockquote"
						onclick={() => prefixSelectedLines('> ', 'quote')}
					>
						<Icon name="quote-text-inline" size={15} />
					</button>
					<button
						type="button"
						class="tb-btn"
						title="Code"
						aria-label="Insert code"
						onclick={insertCode}
					>
						<Icon name="code" size={15} />
					</button>

					<span class="tb-sep" aria-hidden="true"></span>

					<button
						type="button"
						class="tb-btn"
						title="Custom emoji (:name)"
						aria-label="Insert custom emoji"
						onclick={openEmojiPickerFromToolbar}
					>
						<Icon name="smile" size={15} />
					</button>

					<button
						type="button"
						class="tb-btn tb-upload"
						title="Upload image (or drag & drop)"
						disabled={uploadingImage}
						onclick={() => imageInputEl?.click()}
					>
						<Icon name="image" size={15} />
						<span>{uploadingImage ? 'uploading...' : 'image'}</span>
					</button>
				</div>

				<div
					bind:this={editorEl}
					class="editor-surface"
					contenteditable="true"
					role="textbox"
					tabindex="0"
					aria-multiline="true"
					aria-label="what did you work on?"
					data-placeholder="write markdown, type : for slack emojis, or drag & drop images..."
					oninput={() => {
						syncContentFromEditor();
						detectColonQuery();
					}}
					onkeyup={(e) => {
						if (
							e.key !== 'ArrowDown' &&
							e.key !== 'ArrowUp' &&
							e.key !== 'Enter' &&
							e.key !== 'Tab' &&
							e.key !== 'Escape'
						) {
							detectColonQuery();
						}
					}}
					onclick={detectColonQuery}
					onpaste={handlePaste}
					onkeydown={handleEditorKeydown}
				></div>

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
						{#if emojiItems.length === 0 && !emojiLoading}
							<p class="emoji-empty">no emojis found for :{emojiQuery}</p>
						{:else}
							<div class="emoji-list">
								{#each emojiItems as item, idx (item.name)}
									<button
										bind:this={emojiBtnEls[idx]}
										type="button"
										role="option"
										aria-selected={idx === emojiIndex}
										class="emoji-opt"
										class:is-active={idx === emojiIndex}
										onmousedown={(e) => {
											e.preventDefault();
											pickEmoji(item);
										}}
										onmouseenter={() => (emojiIndex = idx)}
									>
										<img src={item.imageUrl} alt=":{item.name}:" />
										<span class="emoji-name">:{item.name}:</span>
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/if}

				{#if isDragging}
					<div class="drop-overlay" aria-hidden="true">
						<Icon name="image" size={20} />
						<span>drop image to insert</span>
					</div>
				{/if}
			</div>
			<div class="editor-footer">
				<p class="editor-hint">
					type <code>:</code> for live slack emojis · drag &amp; drop or paste images.
				</p>
				<div class="editor-meters">
					<span class="meter-pill" class:is-ok={charsOk}>
						{charCount} / {JOURNAL_MIN_CHARS} chars
					</span>
					<span class="meter-pill" class:is-ok={imagesOk}>
						{imageCount} / {reqImages} images
					</span>
				</div>
			</div>
		{:else}
			<div class="preview-box">
				{#if content.trim()}
					<Markdown source={content} emojis={knownEmojis} resolveEmojis />
				{:else}
					<p class="preview-empty">nothing to preview yet.</p>
				{/if}
			</div>
			<div class="editor-footer">
				<span class="editor-hint">previewing entry</span>
				<div class="editor-meters">
					<span class="meter-pill" class:is-ok={charsOk}>
						{charCount} / {JOURNAL_MIN_CHARS} chars
					</span>
					<span class="meter-pill" class:is-ok={imagesOk}>
						{imageCount} / {reqImages} images
					</span>
				</div>
			</div>
		{/if}
	</div>

	<div class="j-actions">
		{#if onCancel}
			<Button
				variant="outline"
				size="sm"
				onclick={() => {
					if (!isEditMode) clearDraft();
					onCancel();
				}}
			>
				cancel
			</Button>
		{/if}
		<Button
			type="submit"
			variant="primary"
			size="sm"
			loading={saving}
			disabled={uploadingImage || !content.trim()}
		>
			{submitLabel}
		</Button>
	</div>
</form>

<style>
	.sr-only-input {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		border: 0;
	}

	.journal-form {
		display: grid;
		gap: 14px;
	}

	.j-row {
		display: grid;
		grid-template-columns: 140px minmax(0, 1fr);
		gap: 12px;
	}

	.j-field {
		display: grid;
		gap: 6px;
	}

	.j-label {
		font-family: var(--ui-font-heading);
		font-size: 0.86rem;
		color: var(--ui-muted);
	}

	.editor-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.editor-shell {
		position: relative;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		transition: border-color 0.14s ease;
	}

	.editor-shell.is-dragging {
		border-style: dashed;
		border-color: var(--ui-accent-border, #230b47);
	}

	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		padding: 6px 8px;
		border-bottom: 1.5px solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface-muted, #f1e6dc);
		border-radius: 5px 5px 0 0;
	}

	.tb-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		min-width: 28px;
		height: 28px;
		padding: 0 6px;
		border: 1.5px solid transparent;
		border-radius: 5px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-sans);
		font-size: 0.85rem;
		line-height: 1;
		cursor: pointer;
		transition:
			background-color 0.12s ease,
			border-color 0.12s ease;
	}

	.tb-btn:hover:not(:disabled) {
		background: var(--ui-surface, #ffffff);
		border-color: var(--ui-border-soft, #d5c6bd);
	}

	.tb-btn:disabled {
		opacity: 0.6;
		cursor: wait;
	}

	.tb-upload {
		font-family: var(--ui-font-heading);
		font-size: 0.78rem;
		padding: 0 8px;
	}

	.tb-sep {
		width: 1px;
		height: 18px;
		background: var(--ui-border-soft, #d5c6bd);
		margin: 0 2px;
	}

	.editor-surface {
		min-height: 126px;
		max-height: 340px;
		overflow-y: auto;
		padding: 10px 12px;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font);
		font-size: 0.95rem;
		line-height: 1.55;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.editor-surface:focus {
		outline: none;
	}

	.editor-surface:empty::before {
		content: attr(data-placeholder);
		color: var(--ui-muted);
		opacity: 0.75;
		pointer-events: none;
	}

	.editor-surface :global(.inline-emoji) {
		display: inline-block;
		width: 1.25em;
		height: 1.25em;
		vertical-align: -0.24em;
		object-fit: contain;
		margin: 0 1px;
	}

	.emoji-flyout {
		position: absolute;
		width: min(290px, calc(100% - 16px));
		z-index: 60;
		border: 2px solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		padding: 6px;
		box-shadow: 0 8px 20px rgba(35, 11, 71, 0.16);
	}

	.emoji-flyout-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 2px 6px 6px;
		font-size: 0.78rem;
		color: var(--ui-muted);
		border-bottom: 1px solid var(--ui-border-soft, #d5c6bd);
		margin-bottom: 4px;
	}

	.emoji-loading {
		font-style: italic;
	}

	.emoji-empty {
		margin: 6px;
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.emoji-list {
		display: grid;
		gap: 2px;
		max-height: 196px;
		overflow-y: auto;
	}

	.emoji-opt {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 5px 8px;
		border: 0;
		border-radius: 5px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font);
		font-size: 0.88rem;
		text-align: left;
		cursor: pointer;
	}

	.emoji-opt.is-active,
	.emoji-opt:hover {
		background: var(--ui-selected-bg, color-mix(in srgb, var(--ui-accent) 25%, #ffffff));
	}

	.emoji-opt img {
		width: 18px;
		height: 18px;
		object-fit: contain;
		flex: none;
	}

	.emoji-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.drop-overlay {
		position: absolute;
		inset: 0;
		background: color-mix(in srgb, var(--ui-accent, #ffbfea) 26%, var(--ui-surface, #ffffff) 82%);
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		font-family: var(--ui-font-heading);
		color: var(--ui-ink, #2b0f54);
		pointer-events: none;
		border-radius: 5px;
	}

	.editor-footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.editor-hint {
		margin: 0;
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.editor-meters {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.meter-pill {
		font-family: var(--ui-font-heading);
		font-size: 0.72rem;
		padding: 2px 8px;
		border-radius: 999px;
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		color: var(--ui-muted);
		background: var(--ui-surface, #ffffff);
	}

	.meter-pill.is-ok {
		border-color: var(--ui-success, #2f855a);
		color: var(--ui-success, #2f855a);
	}

	.preview-box {
		min-height: 158px;
		padding: 12px 14px;
		border: var(--ui-border-width, 2px) solid var(--ui-border-soft, #d5c6bd);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
	}

	.preview-empty {
		margin: 0;
		color: var(--ui-muted);
		font-size: 0.9rem;
	}

	.j-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 4px;
	}

	@media (max-width: 720px) {
		.j-row {
			grid-template-columns: 1fr;
		}
	}
</style>
