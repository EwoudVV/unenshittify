<script lang="ts">
	import { goto } from '$app/navigation';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>grant requests · shop · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part header-part">
		<div class="top-nav">
			<Button variant="outline" size="sm" onclick={() => void goto('/shop')}>
				<span class="btn-with-icon">
					<Icon name="arrow-left" size={14} />
					<span>back to shop</span>
				</span>
			</Button>
		</div>
		<h1>grant requests</h1>
		<p class="lede">merge grants, cancel a grant, or track your hardware grant requests.</p>
	</div>

	<hr class="perf" />

	<section class="part">
		<Card paper seed={64} padding="md">
			<div class="info-stack">
				<p>
					need to merge multiple grants together or cancel a pending grant? check your
					<a href="/shop/orders">orders page</a> or ask in <strong>#unenshittify-help</strong>.
				</p>
			</div>
		</Card>

		{#if data.grants.length > 0}
			<div class="grants-list">
				{#each data.grants as grant (grant.id)}
					<Card paper seed={100 + grant.id} padding="md">
						<div class="grant-row">
							<div class="grant-main">
								<div class="grant-head">
									<h2>{grant.project.name}</h2>
									<Badge variant={grant.status === 'fulfilled' ? 'success' : 'neutral'} size="sm">
										{grant.status}
									</Badge>
								</div>
								<p class="amount">${grant.amountUsd.toFixed(2)}</p>
								{#if grant.noteToFulfiller}
									<p class="note">{grant.noteToFulfiller}</p>
								{/if}
							</div>
							<a href={grant.cartScreenshotUrl} target="_blank" rel="noopener noreferrer">
								view cart screenshot
							</a>
						</div>
					</Card>
				{/each}
			</div>
		{/if}
	</section>
</div>

<style>
	.header-part {
		padding-top: 24px;
		padding-bottom: 18px;
	}

	.top-nav {
		margin-bottom: 12px;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.info-stack {
		display: grid;
		gap: 14px;
	}

	.grants-list {
		display: grid;
		gap: 14px;
		margin-top: 18px;
	}

	.grant-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.grant-main {
		display: grid;
		gap: 4px;
	}

	.grant-head {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.grant-head h2 {
		font-size: 1.15rem;
	}

	.amount {
		font-family: var(--ui-font-heading);
		color: var(--ui-ink);
	}

	.note {
		color: var(--ui-muted);
		font-size: 0.92rem;
	}
</style>
