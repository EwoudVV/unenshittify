<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import LazyIcon from './LazyIcon.svelte';
	import type { PixelIconName } from './pixelarticons.ts';
	import { createWobbleState, type WobbleMode } from './wobble.svelte.ts';

	interface Props {
		src?: string;
		alt?: string;
		name?: string;
		icon?: PixelIconName;
		size?: 'sm' | 'md' | 'lg' | 'xl';
		shape?: 'square' | 'rounded' | 'circle';
		status?: 'none' | 'online' | 'busy' | 'offline';
		wobble?: WobbleMode;
		class?: string;
	}

	let {
		src = '',
		alt = '',
		name = 'Builder',
		icon,
		size = 'md',
		shape = 'rounded',
		status = 'none',
		wobble = 'off',
		class: className = ''
	}: Props = $props();

	let imgFailed = $state(false);
	const wob = createWobbleState(() => wobble);

	const initials = $derived(
		name
			.trim()
			.split(/\s+/)
			.slice(0, 2)
			.map((p) => p[0]?.toUpperCase() ?? '')
			.join('') || '?'
	);

	const showImg = $derived(Boolean(src && !imgFailed));
	const radiusPx = $derived(shape === 'circle' ? 999 : shape === 'square' ? 2 : 10);
	const iconPx = $derived(size === 'sm' ? 16 : size === 'lg' ? 24 : size === 'xl' ? 32 : 20);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
	class="ui-avatar ui-avatar-{size} ui-avatar-{shape} {wob.active ? 'has-wobble' : ''} {className}"
	onpointerdown={wob.onpointerdown}
>
	{#if wob.active}
		<Wobble radius={radiusPx} jitter={wobble === 'interact' ? 0.85 : 0.6} />
	{/if}

	<span
		class="ui-avatar-frame"
		role={showImg ? undefined : 'img'}
		aria-label={showImg ? undefined : alt || name}
	>
		{#if showImg}
			<img {src} alt={alt || name} onerror={() => (imgFailed = true)} />
		{:else if icon}
			<span class="ui-avatar-icon" aria-hidden="true">
				<LazyIcon name={icon} size={iconPx} />
			</span>
		{:else}
			<span class="ui-avatar-initials" aria-hidden="true">{initials}</span>
		{/if}
	</span>

	{#if status !== 'none'}
		<span
			class="ui-avatar-dot ui-dot-{status}"
			role="img"
			title={status}
			aria-label="Status: {status}"
		></span>
	{/if}
</span>

<style>
	.ui-avatar {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-accent, #ffbfea);
		--wobble-stroke: var(--ui-border, #2b0f54);
		--line: var(--ui-border-width, 2px);
		--wobble-inset: calc(-0.5 * var(--ui-border-width, 2px));
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		background: var(--fill);
		color: var(--ui-accent-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--wobble-stroke);
		font-family: var(--ui-font-heading, inherit);
	}

	.ui-avatar-sm {
		width: 32px;
		height: 32px;
		font-size: 0.78rem;
	}
	.ui-avatar-md {
		width: 42px;
		height: 42px;
		font-size: 0.92rem;
	}
	.ui-avatar-lg {
		width: 54px;
		height: 54px;
		font-size: 1.1rem;
	}
	.ui-avatar-xl {
		width: 68px;
		height: 68px;
		font-size: 1.3rem;
	}

	.ui-avatar-square {
		border-radius: 4px;
	}
	.ui-avatar-rounded {
		border-radius: var(--ui-radius, 10px);
	}
	.ui-avatar-circle {
		border-radius: 9999px;
	}

	.ui-avatar.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.ui-avatar-frame {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: inherit;
	}

	.ui-avatar-icon {
		display: inline-grid;
		place-items: center;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.ui-avatar-dot {
		position: absolute;
		right: -3px;
		bottom: -3px;
		width: 11px;
		height: 11px;
		border-radius: 3px;
		border: 2px solid var(--ui-surface, #ffffff);
	}

	.ui-dot-online {
		background: var(--ui-success, #1b873f);
	}
	.ui-dot-busy {
		background: var(--ui-danger, #c62828);
	}
	.ui-dot-offline {
		background: var(--ui-muted, #6b4718);
	}
</style>
