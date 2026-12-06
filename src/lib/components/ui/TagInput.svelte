<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { joinIds } from './a11y.ts';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		tags?: string[];
		placeholder?: string;
		label?: string;
		hint?: string;
		error?: string;
		maxTags?: number;
		required?: boolean;
		disabled?: boolean;
		wobble?: WobbleMode;
		id?: string;
		class?: string;
	}

	let {
		tags = $bindable<string[]>([]),
		placeholder = 'Add tag and press Enter...',
		label = '',
		hint = 'Press Enter or comma to add, Backspace to remove.',
		error = '',
		maxTags = 12,
		required = false,
		disabled = false,
		wobble = 'off',
		id: customId,
		class: className = ''
	}: Props = $props();

	const wob = createWobbleState(() => wobble);

	const autoId = $props.id();
	const tagId = $derived(customId ?? autoId);
	const hintId = $derived(`${tagId}-hint`);
	const errorId = $derived(`${tagId}-error`);
	const describedBy = $derived(joinIds(error && errorId, !error && hint && hintId));

	let draft = $state('');
	let announcement = $state('');
	let inputEl: HTMLInputElement | undefined = $state();

	function commit(raw: string) {
		const clean = raw.trim().replace(/,+$/, '');
		if (!clean || tags.includes(clean) || tags.length >= maxTags) return;
		tags = [...tags, clean];
		draft = '';
		announcement = `Added tag ${clean}`;
	}

	function removeAt(index: number) {
		if (disabled) return;
		const removed = tags[index];
		tags = tags.filter((_, i) => i !== index);
		if (removed) announcement = `Removed tag ${removed}`;
		queueMicrotask(() => inputEl?.focus());
	}

	function onKeyDown(e: KeyboardEvent) {
		if (disabled) return;
		if (!e.metaKey && !e.ctrlKey && !e.altKey) {
			wob.onkeydown(false);
		}
		if (e.key === 'Enter' || e.key === ',') {
			e.preventDefault();
			commit(draft);
		} else if (e.key === 'Backspace' && !draft && tags.length > 0) {
			const removed = tags[tags.length - 1];
			tags = tags.slice(0, -1);
			if (removed) announcement = `Removed tag ${removed}`;
		}
	}
</script>

<div class="ui-field {className}">
	{#if label}
		<label class="ui-label" for={tagId}>{label}</label>
	{/if}

	<div
		class="ui-tag-box"
		class:is-invalid={Boolean(error)}
		class:is-disabled={disabled}
		class:has-wobble={wob.active}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 1.0 : 0.75} />
		{/if}
		{#each tags as tag, i (tag)}
			<span class="ui-chip">
				<span>{tag}</span>
				{#if !disabled}
					<button
						type="button"
						class="ui-chip-x"
						onpointerdown={wob.onpointerdown}
						onclick={() => removeAt(i)}
						aria-label="Remove {tag}"
					>
						<SvgIcon def={ICON_CLOSE} size={13} />
					</button>
				{/if}
			</span>
		{/each}

		<input
			bind:this={inputEl}
			id={tagId}
			type="text"
			bind:value={draft}
			placeholder={tags.length >= maxTags ? `Max ${maxTags} tags` : placeholder}
			disabled={disabled || tags.length >= maxTags}
			aria-label={label ? undefined : 'Tags'}
			aria-describedby={describedBy}
			aria-invalid={error ? 'true' : undefined}
			aria-required={required || undefined}
			onpointerdown={() => !disabled && wob.onpointerdown()}
			onkeydown={onKeyDown}
			onblur={() => commit(draft)}
		/>
	</div>

	<span class="ui-sr-only" aria-live="polite">{announcement}</span>

	{#if error}
		<p id={errorId} class="ui-msg ui-msg-error" role="alert">{error}</p>
	{:else if hint}
		<p id={hintId} class="ui-msg ui-msg-hint">{hint}</p>
	{/if}
</div>

<style>
	.ui-field {
		display: grid;
		gap: 6px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-tag-box {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 6px 10px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
	}

	.ui-tag-box:focus-within:not(.is-disabled) {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-focus-border, var(--ui-border, #2b0f54));
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent, #ffbfea) 40%, transparent);
	}

	.ui-tag-box:has(:focus-visible):not(.is-disabled) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-tag-box.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-tag-box.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-tag-box.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.ui-chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 3px 8px;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		border: 1.5px solid var(--ui-selected-border, var(--ui-border, #2b0f54));
		border-radius: var(--ui-radius-pill, 9999px);
		background-clip: padding-box;
		font-size: 0.84rem;
		font-weight: 600;
		line-height: 1.2;
	}

	.ui-chip-x {
		border: 0;
		background: transparent;
		color: inherit;
		font-size: 1rem;
		line-height: 1;
		padding: 0 2px;
		cursor: pointer;
	}

	.ui-chip-x:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
		border-radius: 9999px;
	}

	input {
		flex: 1;
		min-width: 120px;
		height: 28px;
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font: inherit;
		font-size: 0.95rem;
		outline: none;
	}

	input::placeholder {
		color: var(--ui-muted, #6b4718);
		opacity: 0.85;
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

	.ui-msg {
		margin: 0;
		font-size: 0.82rem;
	}
	.ui-msg-hint {
		color: var(--ui-muted, #6b4718);
	}
	.ui-msg-error {
		color: var(--ui-danger, #c62828);
		font-weight: 600;
	}
</style>
