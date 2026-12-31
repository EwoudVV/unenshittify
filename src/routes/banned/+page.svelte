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

<div class="status-stage ui-theme">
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
				<form class="logout-form" method="POST" action="/auth/logout">
					<Button type="submit" variant="ghost" wobble="interact">
						<span>log out</span>
					</Button>
				</form>
			</div>
		</div>
	</main>
</div>

<style>
	.status-stage {
		min-height: 100dvh;
		display: grid;
		align-content: center;
		justify-items: center;
		box-sizing: border-box;
		padding: max(20px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
			calc(32px + env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
		--press-ease: ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.status-stage {
			--press-ease: linear(0, 0.42 12%, 0.96 28%, 1.07 46%, 1.01 66%, 0.995 84%, 1);
		}
	}

	.sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		--line: 4px;
		--pad: 20px;
		width: min(640px, 100%);
		margin: 0 auto;
		padding: 16px 0 28px;
	}

	.part {
		position: relative;
		min-width: 0;
		padding: 100px var(--pad) 36px;
		overflow-wrap: break-word;
	}

	.mascot {
		position: absolute;
		top: 16px;
		right: 12px;
		width: 78px;
		height: auto;
		rotate: 6deg;
	}

	h1 {
		font-size: clamp(1.85rem, 6.5vw, 2.5rem);
		line-height: 1.08;
		color: var(--ui-ink);
	}

	.lede,
	.sub {
		margin-top: 14px;
		font-size: clamp(0.96rem, 2.8vw, 1.06rem);
		line-height: 1.55;
		color: var(--ui-muted);
	}

	.sub a {
		color: var(--ui-ink);
		text-decoration: underline;
		overflow-wrap: anywhere;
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
		justify-content: center;
		gap: 7px;
		min-height: 44px;
		padding: 10px 16px;
		border-radius: 8px;
		border: 2px solid var(--ui-border, #230b47);
		font-family: var(--ui-font-heading);
		font-size: 0.9rem;
		line-height: 1.1;
		color: var(--ui-ink);
		text-decoration: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 260ms var(--press-ease),
			background-color 140ms ease,
			color 140ms ease;
	}

	.action-link:active,
	.actions :global(.ui-btn:active:not(:disabled)) {
		transform: scale(0.96, 0.93);
	}

	.action-link.is-primary {
		background: var(--ui-accent, #7c5cff);
		color: #ffffff;
	}

	.logout-form {
		display: inline-flex;
	}

	.actions :global(.ui-btn) {
		min-height: 44px;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 260ms var(--press-ease),
			background-color 140ms ease,
			color 140ms ease;
	}

	@media (prefers-reduced-motion: reduce) {
		.action-link:active,
		.actions :global(.ui-btn:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .action-link:active,
	:global([data-ui-motion='reduced']) .actions :global(.ui-btn:active:not(:disabled)) {
		transform: none;
	}

	@media (max-width: 520px) {
		.actions {
			flex-direction: column;
			align-items: stretch;
		}

		.action-link,
		.logout-form,
		.actions :global(.ui-btn) {
			width: 100%;
		}
	}

	@media (min-width: 640px) {
		.sheet {
			--pad: 32px;
			padding: 16px 0 32px;
		}

		.part {
			padding: 112px var(--pad) 48px;
		}

		.mascot {
			top: 24px;
			right: 18px;
			width: 98px;
		}
	}
</style>
