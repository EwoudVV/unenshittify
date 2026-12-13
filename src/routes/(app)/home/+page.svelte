<script lang="ts">
	import { goto } from '$app/navigation';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Sticker from '#ui/Sticker.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>home · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	{#if !data.signedIn}
		<h1>home</h1>
		<p class="lede">log in with your hack club account to see your workspace.</p>
		<div class="actions">
			{#if data.loginOpen}
				<PaperButton href="/auth/login?next=/home" reload>log in with hack club</PaperButton>
			{:else}
				<p class="note">logging in isnt open yet.</p>
			{/if}
		</div>
	{:else}
		<div class="home-head">
			<h1>home</h1>
			<Sticker tilt={-3} variant="accent" wobble="interact">coming soon</Sticker>
		</div>
		<p class="lede">coming soon. your dashboard is being built right here.</p>

		<div class="soon-card">
			<Card paper={true} seed={919} padding="lg" wobble="always">
				<div class="soon-top">
					<h2>what will live here</h2>
					<Badge size="sm" variant="accent">wip</Badge>
				</div>
				<p class="soon-copy">
					quick stats, recent ship updates, and shortcuts across your projects will show up on this
					sheet soon. in the meantime, jump straight into your projects or read the docs.
				</p>
				<div class="soon-actions">
					<Button onclick={() => void goto('/projects')} variant="primary" wobble="interact">
						go to projects
					</Button>
					<Button onclick={() => void goto('/docs')} variant="outline" wobble="interact">
						read the docs
					</Button>
				</div>
			</Card>
		</div>
	{/if}
</div>

<style>
	.home-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px;
	}

	.actions {
		margin-top: 28px;
	}

	.note {
		color: var(--ui-muted, var(--color-eyes));
	}

	.soon-card {
		margin-top: 28px;
	}

	.soon-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 10px;
	}

	h2 {
		font-size: 1.65rem;
		line-height: 1.15;
	}

	.soon-copy {
		color: var(--ui-muted, var(--color-eyes));
		max-width: 60ch;
	}

	.soon-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 20px;
	}
</style>
