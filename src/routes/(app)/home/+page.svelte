<script lang="ts">
	import EmojiText from '#lib/components/EmojiText.svelte';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import Avatar from '#ui/Avatar.svelte';
	import Card from '#ui/Card.svelte';
	import Icon from '#ui/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>home · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	{#if !data.signedIn}
		<div class="part">
			<h1>home</h1>
			<p class="lede">log in with your hack club account to see your workspace.</p>
			<div class="actions">
				{#if data.loginOpen}
					<PaperButton href="/auth/login?next=/home" reload>log in with hack club</PaperButton>
				{:else}
					<p class="note">logging in isnt open yet.</p>
				{/if}
			</div>
		</div>
	{:else}
		<div class="part greeting-part">
			<div class="greeting-row">
				<Avatar
					src={data.greeting.avatarUrl ?? undefined}
					name={data.greeting.name.replace(/^@/, '')}
					size="lg"
				/>
				<div class="greeting-text">
					<h1>
						hey, {data.greeting.name}
						<EmojiText text=":yay:" emojis={data.emojis} />
					</h1>
					<p class="lede">welcome back to unenshittify.</p>
				</div>
			</div>
		</div>

		<hr class="perf" />

		<div class="part stats-part">
			<div class="stats-grid">
				<a class="stat-link" href="/shop">
					<Card paper seed={101} padding="md" wobble="interact">
						<div class="stat-card">
							<div class="stat-top">
								<span class="stat-label">rolls</span>
								<span class="stat-ico is-accent">
									<Icon name="coins" size={16} />
								</span>
							</div>
							<div class="stat-val">{data.stats.rolls}</div>
							<div class="stat-sub">available in shop</div>
						</div>
					</Card>
				</a>

				<a class="stat-link" href="/projects">
					<Card paper seed={202} padding="md" wobble="interact">
						<div class="stat-card">
							<div class="stat-top">
								<span class="stat-label">approved hours</span>
								<span class="stat-ico">
									<Icon name="clock" size={16} />
								</span>
							</div>
							<div class="stat-val">{data.stats.approvedHours}</div>
							<div class="stat-sub">
								{data.stats.shipsApproved} approved {data.stats.shipsApproved === 1
									? 'ship'
									: 'ships'}
							</div>
						</div>
					</Card>
				</a>

				<a class="stat-link" href="/projects">
					<Card paper seed={303} padding="md" wobble="interact">
						<div class="stat-card">
							<div class="stat-top">
								<span class="stat-label">projects</span>
								<span class="stat-ico">
									<Icon name="folder" size={16} />
								</span>
							</div>
							<div class="stat-val">{data.stats.projectsCount}</div>
							<div class="stat-sub">
								{data.stats.shipsPending}
								{data.stats.shipsPending === 1 ? 'ship' : 'ships'} in review
							</div>
						</div>
					</Card>
				</a>

				<a class="stat-link" href="/shop/orders">
					<Card paper seed={404} padding="md" wobble="interact">
						<div class="stat-card">
							<div class="stat-top">
								<span class="stat-label">shop orders</span>
								<span class="stat-ico">
									<Icon name="package" size={16} />
								</span>
							</div>
							<div class="stat-val">{data.stats.ordersTotal}</div>
							<div class="stat-sub">
								{data.stats.ordersPending} pending
							</div>
						</div>
					</Card>
				</a>
			</div>
		</div>
	{/if}
</div>

<style>
	.ui-theme {
		min-width: 0;
		max-width: 100%;
	}

	.actions {
		margin-top: 28px;
	}

	.actions :global(a),
	.actions :global(button) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 260ms ease-out;
		transition-timing-function: linear(0, 0.45 16%, 0.92 34%, 1.08 52%, 0.98 72%, 1.01 86%, 1);
	}

	.actions :global(a:active),
	.actions :global(button:active) {
		transform: scale(0.96, 0.94);
		transition: transform 90ms ease-out;
	}

	.note {
		color: var(--ui-muted, var(--color-eyes));
	}

	.greeting-part {
		padding-top: 10px;
	}

	.greeting-row {
		display: flex;
		align-items: center;
		gap: 16px;
		min-width: 0;
	}

	.greeting-text {
		min-width: 0;
		flex: 1 1 auto;
	}

	.greeting-text h1 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		font-size: clamp(1.55rem, 6.2vw, 2.3rem);
		line-height: 1.08;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.greeting-text .lede {
		margin-top: 6px;
		color: var(--ui-muted, var(--color-eyes));
	}

	.stats-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
	}

	.stat-link {
		display: block;
		min-width: 0;
		max-width: 100%;
		border-radius: var(--ui-radius, 10px);
		text-decoration: none;
		color: inherit;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 280ms ease-out;
		transition-timing-function: linear(0, 0.45 16%, 0.92 34%, 1.08 52%, 0.98 72%, 1.01 86%, 1);
	}

	.stat-link:active {
		transform: scale(0.96, 0.94);
		transition: transform 90ms ease-out;
	}

	.stat-link:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 3px;
	}

	@media (hover: hover) and (pointer: fine) {
		.stat-link:hover {
			transform: translateY(-2px);
		}
	}

	.stat-card {
		display: grid;
		gap: 8px;
		min-width: 0;
	}

	.stat-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-width: 0;
	}

	.stat-label {
		font-family: var(--ui-font-heading);
		font-size: 0.95rem;
		color: var(--ui-muted, var(--color-eyes));
		overflow-wrap: anywhere;
	}

	.stat-ico {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: 0 0 auto;
		width: 30px;
		height: 30px;
		border-radius: 8px;
		background: color-mix(in srgb, var(--ui-border) 16%, transparent);
		color: var(--ui-ink);
	}

	.stat-ico.is-accent {
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 18%, transparent);
		color: var(--ui-accent, #7c5cff);
	}

	.stat-val {
		font-family: var(--ui-font-heading);
		font-size: clamp(1.75rem, 6vw, 2.2rem);
		line-height: 1;
		color: var(--ui-ink);
	}

	.stat-sub {
		font-size: 0.84rem;
		color: var(--ui-muted, var(--color-eyes));
		overflow-wrap: anywhere;
	}

	@media (max-width: 600px) {
		.greeting-row {
			gap: 12px;
			align-items: flex-start;
		}

		.stats-grid {
			grid-template-columns: 1fr;
			gap: 12px;
		}

		.stat-card {
			min-height: 44px;
			gap: 6px;
		}

		.actions :global(a),
		.actions :global(button) {
			min-height: 44px;
		}
	}

	@media (pointer: coarse) {
		.stat-link,
		.actions :global(a),
		.actions :global(button) {
			min-height: 44px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.stat-link,
		.stat-link:hover,
		.stat-link:active,
		.actions :global(a),
		.actions :global(a:active),
		.actions :global(button),
		.actions :global(button:active) {
			transform: none !important;
			transition: none !important;
		}
	}

	:global([data-ui-motion='reduced']) .stat-link,
	:global([data-ui-motion='reduced']) .stat-link:hover,
	:global([data-ui-motion='reduced']) .stat-link:active,
	:global([data-ui-motion='reduced']) .actions :global(a),
	:global([data-ui-motion='reduced']) .actions :global(a:active),
	:global([data-ui-motion='reduced']) .actions :global(button),
	:global([data-ui-motion='reduced']) .actions :global(button:active) {
		transform: none !important;
		transition: none !important;
	}
</style>
