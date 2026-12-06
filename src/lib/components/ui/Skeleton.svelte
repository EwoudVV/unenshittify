<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		variant?: 'line' | 'rect' | 'avatar' | 'card';
		lines?: number;
		width?: string;
		height?: string;
		animated?: boolean;
		loading?: boolean;
		revealDuration?: number;
		children?: Snippet;
		class?: string;
	}

	let {
		variant = 'line',
		lines = 3,
		width = '',
		height = '',
		animated = true,
		loading = true,
		revealDuration = 910,
		children,
		class: className = ''
	}: Props = $props();

	const SHEEN_PERIOD_MS = 1400;

	const safeLines = $derived(Math.max(1, Math.min(8, Math.round(lines))));
	const safeRevealMs = $derived(Math.max(220, Math.min(2000, Math.round(revealDuration))));

	let revealPhase = $state<'loading' | 'revealing' | 'ready'>('ready');
	let hasInitialized = false;
	let wasLoading = false;
	let cycleStartedAt = 0;
	let syncTimer: ReturnType<typeof setTimeout> | undefined;
	let revealTimer: ReturnType<typeof setTimeout> | undefined;
	let morphRaf1 = 0;
	let morphRaf2 = 0;

	let skelW = $state(0);
	let skelH = $state(0);
	let contentW = $state(0);
	let contentH = $state(0);
	let boxHeight = $state<number | null>(null);
	let boxWidth = $state<number | null>(null);
	let animateBox = $state(false);
	let hasSizeMorph = $state(false);

	function cancelMorphRafs() {
		if (typeof cancelAnimationFrame === 'function') {
			cancelAnimationFrame(morphRaf1);
			cancelAnimationFrame(morphRaf2);
		}
		morphRaf1 = 0;
		morphRaf2 = 0;
	}

	function startReveal() {
		cancelMorphRafs();
		const fromH = skelH || contentH;
		const toH = contentH || skelH;
		const fromW = skelW || contentW;
		const toW = contentW || skelW;
		const isInlineWidth = variant === 'avatar' && !width;

		hasSizeMorph =
			(fromH > 0 && toH > 0 && Math.abs(toH - fromH) > 3) ||
			(isInlineWidth && fromW > 0 && toW > 0 && Math.abs(toW - fromW) > 3);

		animateBox = false;
		boxHeight = fromH ? fromH : null;
		boxWidth = isInlineWidth && fromW ? fromW : null;
		revealPhase = 'revealing';

		if (typeof requestAnimationFrame === 'function') {
			morphRaf1 = requestAnimationFrame(() => {
				morphRaf2 = requestAnimationFrame(() => {
					animateBox = true;
					if (toH) boxHeight = toH;
					if (isInlineWidth && toW) boxWidth = toW;
				});
			});
		} else {
			boxHeight = toH || null;
			boxWidth = isInlineWidth ? toW || null : null;
		}

		clearTimeout(revealTimer);
		revealTimer = setTimeout(() => {
			revealPhase = 'ready';
			animateBox = false;
			hasSizeMorph = false;
			boxHeight = null;
			boxWidth = null;
		}, safeRevealMs + 90);
	}

	$effect(() => {
		const isLoading = loading;
		if (!children) {
			clearTimeout(syncTimer);
			clearTimeout(revealTimer);
			cancelMorphRafs();
			animateBox = false;
			hasSizeMorph = false;
			boxHeight = null;
			boxWidth = null;
			revealPhase = isLoading ? 'loading' : 'ready';
			wasLoading = isLoading;
			hasInitialized = true;
			return;
		}

		if (!hasInitialized) {
			hasInitialized = true;
			wasLoading = isLoading;
			if (isLoading) {
				cycleStartedAt = performance.now();
				revealPhase = 'loading';
			} else {
				revealPhase = 'ready';
			}
			return;
		}

		if (isLoading) {
			clearTimeout(syncTimer);
			clearTimeout(revealTimer);
			cancelMorphRafs();
			animateBox = false;
			hasSizeMorph = false;
			boxHeight = null;
			boxWidth = null;
			if (!wasLoading) {
				cycleStartedAt = performance.now();
			}
			wasLoading = true;
			revealPhase = 'loading';
		} else if (wasLoading) {
			wasLoading = false;
			clearTimeout(syncTimer);
			clearTimeout(revealTimer);

			if (!animated) {
				startReveal();
				return;
			}

			const now = performance.now();
			const elapsed =
				(((now - cycleStartedAt) % SHEEN_PERIOD_MS) + SHEEN_PERIOD_MS) % SHEEN_PERIOD_MS;
			const waitMs = elapsed < 45 ? 0 : SHEEN_PERIOD_MS - elapsed;

			if (waitMs === 0) {
				startReveal();
			} else {
				revealPhase = 'loading';
				syncTimer = setTimeout(() => {
					startReveal();
				}, waitMs);
			}
		} else {
			revealPhase = 'ready';
		}
	});

	$effect(() => {
		return () => {
			clearTimeout(syncTimer);
			clearTimeout(revealTimer);
			cancelMorphRafs();
		};
	});
</script>

{#snippet skeletonMarkup(extraClass: string, decorative: boolean)}
	{@const statusRole = !decorative && loading ? 'status' : undefined}
	{@const busy = !decorative && loading ? true : undefined}
	{@const live = !decorative && loading ? 'polite' : undefined}
	{#if variant === 'card'}
		<div
			class="ui-skel-card {animated ? 'is-anim' : ''} {extraClass}"
			style:width={width || undefined}
			role={statusRole}
			aria-live={live}
			aria-busy={busy}
			aria-label={!decorative && loading ? 'Loading content' : undefined}
			aria-hidden={decorative || !loading ? 'true' : undefined}
		>
			<div class="ui-skel-row" aria-hidden="true">
				<span class="ui-skel-block ui-skel-avatar" style:--delay="0ms"></span>
				<div class="ui-skel-col">
					<span class="ui-skel-block ui-skel-title" style:--delay="70ms"></span>
					<span class="ui-skel-block ui-skel-sub" style:--delay="140ms"></span>
				</div>
			</div>
			<span
				class="ui-skel-block ui-skel-rect"
				style:min-height={height || '72px'}
				style:height={height || undefined}
				style:--delay="180ms"
				aria-hidden="true"
			></span>
			<div class="ui-skel-foot" aria-hidden="true">
				<span class="ui-skel-block ui-skel-pill" style:--delay="240ms"></span>
				<span class="ui-skel-block ui-skel-pill is-short" style:--delay="300ms"></span>
			</div>
		</div>
	{:else if variant === 'avatar'}
		<span
			class="ui-skel-block ui-skel-avatar {animated ? 'is-anim' : ''} {extraClass}"
			style:width={width || undefined}
			style:height={height || width || undefined}
			role={statusRole}
			aria-live={live}
			aria-busy={busy}
			aria-label={!decorative && loading ? 'Loading avatar' : undefined}
			aria-hidden={decorative || !loading ? 'true' : undefined}
		></span>
	{:else if variant === 'rect'}
		<div
			class="ui-skel-block ui-skel-rect {animated ? 'is-anim' : ''} {extraClass}"
			style:width={width || '100%'}
			style:min-height={height || '88px'}
			style:height={height || undefined}
			role={statusRole}
			aria-live={live}
			aria-busy={busy}
			aria-label={!decorative && loading ? 'Loading block' : undefined}
			aria-hidden={decorative || !loading ? 'true' : undefined}
		></div>
	{:else}
		<div
			class="ui-skel-lines {animated ? 'is-anim' : ''} {extraClass}"
			style:width={width || '100%'}
			role={statusRole}
			aria-live={live}
			aria-busy={busy}
			aria-label={!decorative && loading ? 'Loading lines' : undefined}
			aria-hidden={decorative || !loading ? 'true' : undefined}
		>
			{#each Array.from({ length: safeLines }, (_, i) => i) as idx (idx)}
				<span
					class="ui-skel-block ui-skel-line"
					style:width={idx === safeLines - 1 && safeLines > 1 ? '64%' : '100%'}
					style:height={height || undefined}
					style:--delay="{idx * 90}ms"
					aria-hidden="true"
				></span>
			{/each}
		</div>
	{/if}
{/snippet}

{#if children}
	<div
		class="ui-skel-stage {revealPhase === 'loading' ? 'is-loading' : ''} {revealPhase ===
		'revealing'
			? 'is-revealing'
			: ''} {animateBox ? 'is-animate-box' : ''} {hasSizeMorph ? 'has-size-morph' : ''} {className}"
		class:is-inline-auto={variant === 'avatar' && !width}
		style:width={boxWidth !== null
			? `${boxWidth}px`
			: width || (variant === 'avatar' ? 'auto' : '100%')}
		style:height={boxHeight !== null ? `${boxHeight}px` : undefined}
		style:--ui-skel-reveal-ms="{safeRevealMs}ms"
		aria-busy={loading}
	>
		{#if loading}
			<span class="ui-sr-only" role="status" aria-live="polite">Loading content</span>
		{/if}
		<div
			class="ui-skel-content"
			bind:clientWidth={contentW}
			bind:clientHeight={contentH}
			aria-hidden={loading ? 'true' : undefined}
			inert={loading || undefined}
		>
			{@render children()}
		</div>

		{#if revealPhase !== 'ready'}
			<div
				class="ui-skel-overlay"
				bind:clientWidth={skelW}
				bind:clientHeight={skelH}
				aria-hidden="true"
			>
				{@render skeletonMarkup('', true)}
			</div>
		{/if}

		{#if revealPhase === 'revealing' && hasSizeMorph && (variant === 'card' || variant === 'rect')}
			<div class="ui-skel-morph-border" aria-hidden="true"></div>
		{/if}
	</div>
{:else}
	{@render skeletonMarkup(className, false)}
{/if}

<style>
	.ui-skel-stage {
		position: relative;
		display: block;
		overflow: hidden;
		border-radius: var(--ui-radius, 12px);
		max-width: 100%;
		box-sizing: border-box;
	}

	.ui-skel-stage.is-animate-box {
		transition:
			height var(--ui-skel-reveal-ms, 910ms) cubic-bezier(0.22, 1, 0.36, 1),
			width var(--ui-skel-reveal-ms, 910ms) cubic-bezier(0.22, 1, 0.36, 1),
			border-radius var(--ui-skel-reveal-ms, 910ms) cubic-bezier(0.22, 1, 0.36, 1);
	}

	.ui-skel-content {
		position: relative;
		width: 100%;
		min-width: 0;
		max-width: 100%;
		box-sizing: border-box;
	}

	.ui-skel-stage.is-inline-auto .ui-skel-content {
		width: max-content;
	}

	.ui-skel-stage.is-loading .ui-skel-content,
	.ui-skel-stage.is-revealing .ui-skel-content {
		position: absolute;
		top: 0;
		left: 0;
	}

	.ui-skel-stage.is-loading .ui-skel-content {
		opacity: 0;
		visibility: hidden;
		pointer-events: none;
		user-select: none;
	}

	.ui-skel-overlay {
		position: relative;
		display: grid;
		align-items: stretch;
		width: 100%;
		height: 100%;
		min-width: 0;
		max-width: 100%;
		box-sizing: border-box;
		z-index: 2;
		pointer-events: none;
	}

	.ui-skel-stage.is-revealing .ui-skel-content {
		will-change: clip-path;
		animation: ui-skel-diag-in var(--ui-skel-reveal-ms, 910ms) cubic-bezier(0.4, 0, 0.2, 1) forwards;
	}

	.ui-skel-stage.is-revealing .ui-skel-overlay {
		will-change: clip-path;
		animation: ui-skel-diag-out var(--ui-skel-reveal-ms, 910ms) cubic-bezier(0.4, 0, 0.2, 1)
			forwards;
	}

	.ui-skel-stage.is-revealing .ui-skel-card,
	.ui-skel-stage.is-revealing .ui-skel-rect {
		transition:
			border-color var(--ui-skel-reveal-ms, 910ms) cubic-bezier(0.22, 1, 0.36, 1),
			border-radius var(--ui-skel-reveal-ms, 910ms) cubic-bezier(0.22, 1, 0.36, 1);
		border-color: var(--ui-border, #2b0f54);
	}

	.ui-skel-morph-border {
		position: absolute;
		inset: 0;
		z-index: 3;
		pointer-events: none;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		box-sizing: border-box;
		animation: ui-skel-border-ease var(--ui-skel-reveal-ms, 910ms) cubic-bezier(0.22, 1, 0.36, 1)
			forwards;
	}

	.ui-skel-lines {
		display: grid;
		gap: 9px;
		align-content: center;
	}

	.ui-skel-card {
		display: grid;
		grid-template-rows: auto minmax(72px, 1fr) auto;
		gap: 14px;
		padding: 16px;
		height: 100%;
		border-radius: var(--ui-radius, 10px);
		border: var(--ui-border-width, 2px) solid var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface, #ffffff);
		box-sizing: border-box;
	}

	.ui-skel-row {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.ui-skel-col {
		flex: 1;
		display: grid;
		gap: 7px;
	}

	.ui-skel-foot {
		display: flex;
		gap: 8px;
	}

	.ui-skel-block {
		position: relative;
		display: block;
		overflow: hidden;
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(
			in srgb,
			var(--ui-surface-muted, #f1e6dc) 78%,
			var(--ui-accent, #ffbfea) 12%
		);
		border: 1.5px solid color-mix(in srgb, var(--ui-border-soft, #d5c6bd) 65%, transparent);
	}

	.ui-skel-lines.is-anim .ui-skel-block::after,
	.ui-skel-card.is-anim .ui-skel-block::after,
	.ui-skel-block.is-anim::after {
		content: '';
		position: absolute;
		inset: 0;
		transform: translateX(-100%);
		background: linear-gradient(
			105deg,
			transparent 18%,
			color-mix(in srgb, #ffffff 68%, var(--ui-accent, #ffbfea) 32%) 50%,
			transparent 82%
		);
		animation: ui-skel-sheen 1.4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
		animation-delay: var(--delay, 0ms);
	}

	:global([data-ui-mode='dark']) .ui-skel-lines.is-anim .ui-skel-block::after,
	:global([data-ui-mode='dark']) .ui-skel-card.is-anim .ui-skel-block::after,
	:global([data-ui-mode='dark']) .ui-skel-block.is-anim::after {
		background: linear-gradient(
			105deg,
			transparent 18%,
			color-mix(in srgb, var(--ui-accent, #7655f2) 32%, #ffffff 22%) 50%,
			transparent 82%
		);
	}

	.ui-skel-line {
		height: 13px;
		border-radius: 9999px;
	}

	.ui-skel-title {
		height: 14px;
		width: 58%;
		border-radius: 9999px;
	}

	.ui-skel-sub {
		height: 11px;
		width: 38%;
		border-radius: 9999px;
	}

	.ui-skel-avatar {
		width: 44px;
		height: 44px;
		border-radius: 12px;
		flex: none;
	}

	.ui-skel-rect {
		width: 100%;
		border-radius: var(--ui-radius, 10px);
	}

	.ui-skel-pill {
		height: 24px;
		width: 82px;
		border-radius: 9999px;
	}
	.ui-skel-pill.is-short {
		width: 56px;
	}

	@keyframes ui-skel-diag-in {
		0% {
			clip-path: polygon(-26% 0%, -1% 0%, -15% 100%, -40% 100%);
		}
		100% {
			clip-path: polygon(-26% 0%, 115% 0%, 101% 100%, -40% 100%);
		}
	}

	@keyframes ui-skel-diag-out {
		0% {
			clip-path: polygon(-1% 0%, 130% 0%, 130% 100%, -15% 100%);
		}
		100% {
			clip-path: polygon(115% 0%, 130% 0%, 130% 100%, 101% 100%);
		}
	}

	@keyframes ui-skel-border-ease {
		0% {
			opacity: 0.4;
			border-color: var(--ui-border-soft, #d5c6bd);
		}
		40%,
		85% {
			opacity: 0.95;
			border-color: var(--ui-border, #2b0f54);
		}
		100% {
			opacity: 0;
			border-color: var(--ui-border, #2b0f54);
		}
	}

	@keyframes ui-skel-sheen {
		0% {
			transform: translateX(-110%);
		}
		65%,
		100% {
			transform: translateX(110%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ui-skel-lines.is-anim .ui-skel-block::after,
		.ui-skel-card.is-anim .ui-skel-block::after,
		.ui-skel-block.is-anim::after {
			animation: none;
			transform: none;
			opacity: 0.25;
		}
		.ui-skel-stage.is-animate-box {
			transition: none;
		}
		.ui-skel-stage.is-revealing .ui-skel-content {
			animation: none;
			clip-path: none;
		}
		.ui-skel-stage.is-revealing .ui-skel-overlay,
		.ui-skel-morph-border {
			display: none;
		}
	}

	:global([data-ui-motion='reduced']) .ui-skel-lines.is-anim .ui-skel-block::after,
	:global([data-ui-motion='reduced']) .ui-skel-card.is-anim .ui-skel-block::after,
	:global([data-ui-motion='reduced']) .ui-skel-block.is-anim::after {
		animation: none;
		transform: none;
		opacity: 0.25;
	}
	:global([data-ui-motion='reduced']) .ui-skel-stage.is-animate-box {
		transition: none;
	}
	:global([data-ui-motion='reduced']) .ui-skel-stage.is-revealing .ui-skel-content {
		animation: none;
		clip-path: none;
	}
	:global([data-ui-motion='reduced']) .ui-skel-stage.is-revealing .ui-skel-overlay,
	:global([data-ui-motion='reduced']) .ui-skel-morph-border {
		display: none;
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
</style>
