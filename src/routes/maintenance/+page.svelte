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
		min-height: 100vh;
		display: grid;
		align-content: start;
		justify-items: center;
		padding: 24px 12px 48px;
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
		padding: 44px 36px 54px;
	}

	.sheet-inner {
		position: relative;
		z-index: 1;
		display: grid;
		gap: 16px;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	h1 {
		margin: 0;
		font-size: clamp(2.2rem, 5vw, 3.2rem);
		line-height: 1.05;
	}

	.lede {
		margin: 0;
		font-size: 1.05rem;
		color: var(--ui-muted);
		max-width: 52ch;
	}

	.reason-row {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 0.95rem;
	}

	.actions {
		margin-top: 6px;
	}
</style>
