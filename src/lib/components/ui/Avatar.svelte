<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import { outline } from '#lib/wobble.ts';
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

	const uid = $props.id();
	let imgFailed = $state(false);
	let avatarW = $state(0);
	let avatarH = $state(0);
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
	const jitterPx = $derived(wobble === 'interact' ? 1.5 : 1.35);

	const imgFrames = $derived(
		wob.active && showImg && avatarW > 0 && avatarH > 0
			? [0, 1, 2].map((frame) =>
					outline(avatarW, avatarH, 707, frame, { radius: radiusPx, jitter: jitterPx, tear: 0 })
				)
			: []
	);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
	class="ui-avatar ui-avatar-{size} ui-avatar-{shape} {wob.active ? 'has-wobble' : ''} {showImg
		? 'has-img'
		: ''} {className}"
	bind:clientWidth={avatarW}
	bind:clientHeight={avatarH}
	onpointerdown={wob.onpointerdown}
>
	{#if wob.active && !showImg}
		<Wobble seed={707} radius={radiusPx} jitter={jitterPx} />
	{/if}

	{#if showImg}
		<img
			class="ui-avatar-probe"
			{src}
			alt=""
			aria-hidden="true"
			onerror={() => (imgFailed = true)}
		/>
	{/if}

	{#if wob.active && showImg && imgFrames.length === 3}
		<svg
			class="ui-avatar-masked-svg"
			width={avatarW + 16}
			height={avatarH + 16}
			style:width="{avatarW + 16}px"
			style:height="{avatarH + 16}px"
			viewBox="-8 -8 {avatarW + 16} {avatarH + 16}"
			role="img"
			aria-label={alt || name}
		>
			<defs>
				{#each imgFrames as d, i (i)}
					<clipPath id="{uid}-clip-{i}" clipPathUnits="userSpaceOnUse">
						<path {d} />
					</clipPath>
				{/each}
			</defs>
			{#each imgFrames as d, i (i)}
				<g class="ui-avatar-boil-frame" style:animation-delay="calc(0.12s * {i})">
					<g clip-path="url(#{uid}-clip-{i})">
						<image
							href={src}
							x="0"
							y="0"
							width={avatarW}
							height={avatarH}
							preserveAspectRatio="xMidYMid slice"
						/>
					</g>
					<path class="ui-avatar-boil-stroke" {d} />
				</g>
			{/each}
		</svg>
	{:else}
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
	{/if}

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

	.ui-avatar.has-img {
		background: transparent;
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
		--line: 3.5px;
		--wobble-inset: 0px;
		background: transparent;
		border-color: transparent;
	}

	.ui-avatar.has-wobble.has-img {
		border-width: 0;
	}

	.ui-avatar-probe {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}

	.ui-avatar-masked-svg {
		position: absolute;
		left: -8px;
		top: -8px;
		z-index: 1;
		overflow: visible;
		pointer-events: none;
	}

	.ui-avatar-boil-frame {
		visibility: hidden;
		opacity: 0;
		animation: ui-avatar-boil calc(0.12s * 3) steps(1, end) infinite;
	}

	@keyframes ui-avatar-boil {
		0% {
			visibility: visible;
			opacity: 1;
		}
		33.333%,
		100% {
			visibility: hidden;
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-avatar-boil-frame {
			animation: none;
		}
		.ui-avatar-boil-frame:first-of-type {
			visibility: visible;
			opacity: 1;
		}
	}

	:global([data-ui-motion='reduced']) .ui-avatar-boil-frame {
		animation: none;
	}

	:global([data-ui-motion='reduced']) .ui-avatar-boil-frame:first-of-type {
		visibility: visible;
		opacity: 1;
	}

	.ui-avatar-boil-stroke {
		fill: none;
		stroke: var(--wobble-stroke, var(--ui-border, #2b0f54));
		stroke-width: var(--line, 3.5px);
		stroke-linejoin: round;
	}

	.ui-avatar-frame {
		position: relative;
		z-index: 1;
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

	.ui-avatar-frame img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.ui-avatar-dot {
		position: absolute;
		z-index: 3;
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
