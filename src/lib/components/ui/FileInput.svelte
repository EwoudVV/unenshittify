<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { joinIds } from './a11y.ts';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		files?: File[];
		accept?: string;
		multiple?: boolean;
		label?: string;
		hint?: string;
		error?: string;
		required?: boolean;
		disabled?: boolean;
		wobble?: WobbleMode;
		id?: string;
		class?: string;
	}

	let {
		files = $bindable<File[]>([]),
		accept = '',
		multiple = false,
		label = '',
		hint = 'Drop files here or click to browse',
		error = '',
		required = false,
		disabled = false,
		wobble = 'off',
		id: customId,
		class: className = ''
	}: Props = $props();

	const wob = createWobbleState(() => wobble);

	const autoId = $props.id();
	const fileId = $derived(customId ?? autoId);
	const labelId = $derived(`${fileId}-label`);
	const titleId = $derived(`${fileId}-title`);
	const hintId = $derived(`${fileId}-hint`);
	const errorId = $derived(`${fileId}-error`);
	const describedBy = $derived(joinIds(hintId, error && errorId));

	let dragging = $state(false);
	let inputEl: HTMLInputElement | undefined = $state();
	let removeBtns: (HTMLButtonElement | undefined)[] = $state([]);

	function addFiles(list: FileList | null) {
		if (!list || list.length === 0 || disabled) return;
		const incoming = Array.from(list);
		files = multiple ? [...files, ...incoming] : [incoming[0]];
	}

	function removeAt(index: number) {
		if (disabled) return;
		const nextFiles = files.filter((_, i) => i !== index);
		files = nextFiles;
		queueMicrotask(() => {
			if (nextFiles.length === 0) {
				inputEl?.focus();
			} else {
				const targetIdx = Math.min(index, nextFiles.length - 1);
				removeBtns[targetIdx]?.focus();
			}
		});
	}

	function formatSize(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}
</script>

<div class="ui-field {className}">
	{#if label}
		<label id={labelId} class="ui-label" for={fileId}>{label}</label>
	{/if}

	<label
		class="ui-dropzone"
		class:is-dragging={dragging}
		class:is-invalid={Boolean(error)}
		class:is-disabled={disabled}
		class:has-wobble={wob.active}
		onpointerdown={() => !disabled && wob.onpointerdown()}
		ondragover={(e) => {
			e.preventDefault();
			if (!disabled) dragging = true;
		}}
		ondragleave={() => (dragging = false)}
		ondrop={(e) => {
			e.preventDefault();
			dragging = false;
			addFiles(e.dataTransfer?.files ?? null);
		}}
	>
		{#if wob.active}
			<Wobble radius={10} jitter={wobble === 'interact' ? 1.0 : 0.75} />
		{/if}

		<input
			bind:this={inputEl}
			id={fileId}
			type="file"
			class="ui-sr-only"
			{accept}
			{multiple}
			{required}
			{disabled}
			aria-labelledby={label ? `${labelId} ${titleId}` : titleId}
			aria-describedby={describedBy}
			aria-invalid={error ? 'true' : undefined}
			aria-required={required || undefined}
			onkeydown={(e) => {
				if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
					wob.onkeydown(false);
				}
			}}
			onchange={(e) => addFiles(e.currentTarget.files)}
		/>

		<span id={titleId} class="ui-drop-title">
			{dragging ? 'Drop to attach' : 'Choose file' + (multiple ? 's' : '')}
		</span>
		<span id={hintId} class="ui-drop-sub">
			{hint}{#if accept}
				· {accept}{/if}
		</span>
	</label>

	{#if files.length > 0}
		<ul class="ui-file-list" aria-label="Selected files">
			{#each files as file, i (file.name + i)}
				<li>
					<span class="ui-file-name">{file.name}</span>
					<span class="ui-file-meta">
						<span class="ui-file-size">{formatSize(file.size)}</span>
						{#if !disabled}
							<button
								bind:this={removeBtns[i]}
								type="button"
								class="ui-remove-btn"
								onclick={() => removeAt(i)}
								aria-label="Remove {file.name}"
							>
								<SvgIcon def={ICON_CLOSE} size={14} />
							</button>
						{/if}
					</span>
				</li>
			{/each}
		</ul>
	{/if}

	{#if error}
		<p id={errorId} class="ui-msg-error" role="alert">{error}</p>
	{/if}
</div>

<style>
	.ui-field {
		display: grid;
		gap: 8px;
		width: 100%;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-dropzone {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: grid;
		place-items: center;
		gap: 4px;
		padding: 22px 16px;
		text-align: center;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease;
	}

	.ui-dropzone:hover:not(.is-disabled),
	.ui-dropzone.is-dragging {
		--fill: var(
			--ui-selected-bg,
			color-mix(in srgb, var(--ui-accent, #ffbfea) 26%, var(--ui-surface, #ffffff))
		);
		--wobble-stroke: var(--ui-focus-border, var(--ui-border, #2b0f54));
	}

	.ui-dropzone:has(:focus-visible):not(.is-disabled) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 3px;
	}

	.ui-dropzone.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-dropzone.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-dropzone.is-disabled {
		opacity: 0.55;
		cursor: not-allowed;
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

	.ui-drop-title {
		font-weight: 700;
		font-size: 0.95rem;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-drop-sub {
		font-size: 0.82rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-file-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 6px;
	}

	.ui-file-list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 8px 12px;
		background: var(--ui-surface, #ffffff);
		border: 1.5px solid var(--ui-border, #2b0f54);
		border-radius: var(--ui-radius-sm, 7px);
		font-size: 0.88rem;
	}

	.ui-file-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-file-meta {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		flex: none;
	}

	.ui-file-size {
		font-size: 0.78rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-remove-btn {
		border: 0;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-size: 1.1rem;
		line-height: 1;
		padding: 2px 6px;
		border-radius: 5px;
		cursor: pointer;
	}

	.ui-remove-btn:hover {
		background: var(--ui-surface-muted, #f1e6dc);
	}

	.ui-remove-btn:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-msg-error {
		margin: 0;
		font-size: 0.82rem;
		color: var(--ui-danger, #c62828);
		font-weight: 600;
	}
</style>
