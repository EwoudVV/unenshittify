<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import Button from '#ui/Button.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const bannedDate = $derived(
		new Date(data.bannedAt).toLocaleString('en-US', {
			dateStyle: 'medium',
			timeStyle: 'short'
		})
	);
</script>

<svelte:head>
	<title>banned · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="sheet ui-theme">
	<Wobble tear={28} jitter={2} radius={6} />
	<div class="part">
		<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />
		<h1>you have been banned for fraud</h1>
		<p class="lede">
			your account was suspended on <strong>{bannedDate}</strong>. you can still read the landing
			page and docs, but access to the rest of unenshittify is disabled.
		</p>
		<p class="sub">
			for more information or to appeal, visit
			<a href="https://fraud.hackclub.com" target="_blank" rel="noopener noreferrer">
				fraud.hackclub.com
			</a>.
		</p>
		<div class="actions">
			<a
				class="action-link is-primary"
				href="https://fraud.hackclub.com"
				target="_blank"
				rel="noopener noreferrer"
			>
				<Icon name="external-link" size={15} />
				<span>visit fraud.hackclub.com</span>
			</a>
			<a class="action-link" href="/docs">
				<span>read docs</span>
			</a>
			<form method="POST" action="/auth/logout">
				<Button type="submit" variant="ghost" wobble="interact">
					<span>log out</span>
				</Button>
			</form>
		</div>
	</div>
</main>

<style>
	.sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		--line: 4px;
		--pad: 20px;
		width: min(640px, 100% - 32px);
		margin: 24px auto 64px;
		padding: 16px 0 32px;
	}

	.part {
		position: relative;
		padding: 112px var(--pad) 48px;
	}

	.mascot {
		position: absolute;
		top: 24px;
		right: 12px;
		width: 96px;
		height: auto;
		rotate: 6deg;
	}

	h1 {
		font-size: 2.4rem;
		line-height: 1.05;
		color: var(--ui-ink);
	}

	.lede,
	.sub {
		margin-top: 14px;
		line-height: 1.55;
		color: var(--ui-muted);
	}

	.sub a {
		color: var(--ui-ink);
		text-decoration: underline;
	}

	.actions {
		margin-top: 24px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.action-link {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 9px 14px;
		border-radius: 8px;
		border: 2px solid var(--ui-border, #230b47);
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		color: var(--ui-ink);
		text-decoration: none;
	}

	.action-link.is-primary {
		background: var(--ui-accent, #7c5cff);
		color: #ffffff;
	}
</style>
