<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let now = $state(Date.now());

	onMount(() => {
		const id = setInterval(() => {
			now = Date.now();
		}, 1000);
		return () => clearInterval(id);
	});

	const remainingText = $derived.by(() => {
		if (!data.until) return null;
		const diff = Math.max(0, Date.parse(data.until) - now);
		if (diff === 0) return 'wrapping up now...';
		const hrs = Math.floor(diff / 3_600_000);
		const mins = Math.floor((diff % 3_600_000) / 60_000);
		const secs = Math.floor((diff % 60_000) / 1000);
		if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
		if (mins > 0) return `${mins}m ${secs}s`;
		return `${secs}s`;
	});
</script>

<svelte:head>
	<title>maintenance · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="maint-stage ui-theme">
	<main class="sheet">
		<Wobble tear={28} jitter={2} radius={6} seed={42} />

		<div class="sheet-inner">
			<div class="badge-row">
				<Badge variant="accent" size="sm" dot>
					{data.lockdown ? 'security lockdown' : 'maintenance'}
				</Badge>
				{#if remainingText}
					<Badge variant="outline" size="sm">eta: {remainingText}</Badge>
				{/if}
			</div>

			<h1>under maintenance</h1>
			<p class="lede">
				unenshittify is temporarily offline while we work on something. your projects and rolls are safe.
			</p>

			{#if data.reason}
				<Card paper seed={99} padding="md" class="reason-card">
					<div class="reason-row">
						<Icon name="info-box" size={18} />
						<span>{data.reason}</span>
					</div>
				</Card>
			{/if}

			<div class="actions">
				<Button
					variant="outline"
					size="sm"
					wobble="interact"
					onclick={() => void goto(data.next || '/')}
				>
					<Icon name="reload" size={14} />
					<span>check if we're back</span>
				</Button>
			</div>
		</div>

		<Wobble tear={28} jitter={2} radius={6} seed={42} strokeOnly />
	</main>

	<SiteFooter showMascot />
</div>

<style>
	.maint-stage {
		min-height: 100dvh;
		display: grid;
		align-content: start;
		justify-items: center;
		box-sizing: border-box;
		padding: max(20px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
			calc(40px + env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
		--press-ease: ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.maint-stage {
			--press-ease: linear(0, 0.42 12%, 0.96 28%, 1.07 46%, 1.01 66%, 0.995 84%, 1);
		}
	}

	.sheet {
		position: relative;
		z-index: 2;
		isolation: isolate;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		--line: 4px;
		width: min(720px, 100%);
		padding: clamp(28px, 6vw, 44px) clamp(18px, 5.5vw, 36px) clamp(32px, 6vw, 54px);
		box-sizing: border-box;
	}

	.sheet-inner {
		position: relative;
		z-index: 1;
		display: grid;
		gap: 16px;
		min-width: 0;
		overflow-wrap: break-word;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.9rem, 7vw, 3.2rem);
		line-height: 1.06;
	}

	.lede {
		margin: 0;
		font-size: clamp(0.98rem, 3vw, 1.08rem);
		line-height: 1.5;
		color: var(--ui-muted);
		max-width: 52ch;
	}

	.reason-row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		font-size: 0.95rem;
		line-height: 1.45;
		overflow-wrap: break-word;
	}

	.reason-row :global(svg) {
		flex: none;
		margin-top: 2px;
	}

	.actions {
		margin-top: 8px;
		display: flex;
		flex-wrap: wrap;
	}

	.actions :global(.ui-btn) {
		min-height: 44px;
		padding: 0 18px;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 260ms var(--press-ease),
			background-color 150ms ease,
			color 150ms ease;
	}

	.actions :global(.ui-btn:active:not(:disabled)) {
		transform: scale(0.96, 0.93);
	}

	@media (prefers-reduced-motion: reduce) {
		.actions :global(.ui-btn:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .actions :global(.ui-btn:active:not(:disabled)) {
		transform: none;
	}

	@media (max-width: 639px) {
		.maint-stage {
			align-content: center;
		}
	}

	@media (max-width: 480px) {
		.actions :global(.ui-btn) {
			width: 100%;
		}
	}
</style>
