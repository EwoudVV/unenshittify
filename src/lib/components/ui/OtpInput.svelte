<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { joinIds } from './a11y.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		value?: string;
		length?: number;
		label?: string;
		hint?: string;
		error?: string;
		mask?: boolean;
		required?: boolean;
		disabled?: boolean;
		wobble?: WobbleMode;
		class?: string;
	}

	let {
		value = $bindable(''),
		length = 6,
		label = '',
		hint = '',
		error = '',
		mask = false,
		required = false,
		disabled = false,
		wobble = 'off',
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const labelId = `${uid}-label`;
	const hintId = `${uid}-hint`;
	const errorId = `${uid}-error`;
	const wob = createWobbleState(() => wobble);

	let inputs: HTMLInputElement[] = [];

	const cells = $derived(Array.from({ length }, (_, i) => value[i] ?? ''));
	const describedBy = $derived(joinIds(error && errorId, !error && hint && hintId));

	function updateAt(index: number, char: string) {
		const chars = Array.from({ length }, (_, i) => value[i] ?? '');
		chars[index] = char;
		value = chars.join('').replace(/\s+$/g, '');
	}

	function handleInput(index: number, e: Event) {
		const target = e.currentTarget as HTMLInputElement;
		const raw = target.value.replace(/[^a-zA-Z0-9]/g, '');
		if (!raw) {
			updateAt(index, '');
			return;
		}
		if (raw.length > 1) {
			const chars = Array.from({ length }, (_, i) => value[i] ?? '');
			for (let offset = 0; offset < raw.length && index + offset < length; offset++) {
				chars[index + offset] = raw[offset];
			}
			value = chars.join('');
			const nextIdx = Math.min(length - 1, index + raw.length);
			inputs[nextIdx]?.focus();
			return;
		}
		updateAt(index, raw);
		if (index + 1 < length) {
			inputs[index + 1]?.focus();
		}
	}

	function handleKeyDown(index: number, e: KeyboardEvent) {
		if (!e.metaKey && !e.ctrlKey && !e.altKey) {
			wob.onkeydown(false);
		}
		if (e.key === 'Backspace') {
			if (!cells[index] && index > 0) {
				e.preventDefault();
				updateAt(index - 1, '');
				inputs[index - 1]?.focus();
			} else if (cells[index]) {
				e.preventDefault();
				updateAt(index, '');
			}
		} else if (e.key === 'Delete') {
			e.preventDefault();
			updateAt(index, '');
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			if (index > 0) inputs[index - 1]?.focus();
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			if (index + 1 < length) inputs[index + 1]?.focus();
		} else if (e.key === 'Home') {
			e.preventDefault();
			inputs[0]?.focus();
		} else if (e.key === 'End') {
			e.preventDefault();
			inputs[length - 1]?.focus();
		}
	}

	function handlePaste(index: number, e: ClipboardEvent) {
		e.preventDefault();
		const text = (e.clipboardData?.getData('text') ?? '').replace(/[^a-zA-Z0-9]/g, '');
		if (!text) return;
		const chars = Array.from({ length }, (_, i) => value[i] ?? '');
		for (let offset = 0; offset < text.length && index + offset < length; offset++) {
			chars[index + offset] = text[offset];
		}
		value = chars.join('');
		const nextIdx = Math.min(length - 1, index + text.length);
		inputs[nextIdx]?.focus();
	}
</script>

<div class="ui-otp-wrap {className}">
	{#if label}
		<span id={labelId} class="ui-label">{label}</span>
	{/if}

	<div
		class="ui-otp-row"
		role="group"
		aria-labelledby={label ? labelId : undefined}
		aria-label={label ? undefined : 'Verification code'}
		aria-describedby={describedBy}
	>
		{#each cells as char, i (i)}
			<span class="ui-otp-box" class:is-invalid={Boolean(error)} class:has-wobble={wob.active}>
				{#if wob.active}
					<Wobble radius={10} jitter={wobble === 'interact' ? 0.9 : 0.6} />
				{/if}
				<input
					bind:this={inputs[i]}
					type={mask ? 'password' : 'text'}
					inputmode="numeric"
					maxlength={length}
					value={char}
					{required}
					{disabled}
					aria-label="Digit {i + 1} of {length}"
					aria-describedby={describedBy}
					aria-invalid={error ? 'true' : undefined}
					aria-required={required || undefined}
					class="ui-otp-cell"
					onpointerdown={() => !disabled && wob.onpointerdown()}
					oninput={(e) => handleInput(i, e)}
					onkeydown={(e) => handleKeyDown(i, e)}
					onpaste={(e) => handlePaste(i, e)}
					onfocus={(e) => e.currentTarget.select()}
				/>
			</span>
		{/each}
	</div>

	{#if error}
		<p id={errorId} class="ui-msg ui-msg-error" role="alert">{error}</p>
	{:else if hint}
		<p id={hintId} class="ui-msg ui-msg-hint">{hint}</p>
	{/if}
</div>

<style>
	.ui-otp-wrap {
		display: grid;
		gap: 8px;
		font-family: var(--ui-font, inherit);
	}

	.ui-label {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-otp-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.ui-otp-box {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-surface-muted, #f1e6dc);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		width: 44px;
		height: 50px;
		background: var(--fill);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		border-radius: var(--ui-radius, 10px);
		background-clip: padding-box;
		transition:
			background-color 0.12s ease,
			border-color 0.12s ease,
			box-shadow 0.12s ease;
	}

	.ui-otp-box:focus-within {
		--fill: var(--ui-surface, #ffffff);
		--wobble-stroke: var(--ui-focus-border, var(--ui-border, #2b0f54));
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent, #ffbfea) 40%, transparent);
	}

	.ui-otp-box:has(:focus-visible) {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 4px;
	}

	.ui-otp-box.is-invalid {
		--fill: var(--ui-danger-bg, #fff0f0);
		--wobble-stroke: var(--ui-danger, #c62828);
	}

	.ui-otp-box.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-otp-cell {
		width: 100%;
		height: 100%;
		border: 0;
		background: transparent;
		text-align: center;
		font-family: var(--ui-font-mono, monospace);
		font-size: 1.2rem;
		font-weight: 700;
		color: var(--ui-ink, #2b0f54);
		outline: none;
	}

	.ui-otp-cell:disabled {
		opacity: 0.55;
		cursor: not-allowed;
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
