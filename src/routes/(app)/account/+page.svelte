<script lang="ts">
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const loginErrors = {
		cancelled: 'the login got cancelled on hack clubs page.',
		expired: 'that login took too long or came from an old link. try again.',
		failed: 'something went wrong talking to hack club. try again in a bit.'
	};
</script>

<svelte:head>
	<title>log in · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part ui-theme">
	<h1>log in</h1>
	<p class="lede">unenshittify uses your hack club account, the same one other ysws use.</p>

	<div class="actions">
		{#if data.error}
			<Alert variant="danger">{loginErrors[data.error]}</Alert>
		{/if}
		{#if data.loginOpen}
			<Button
				variant="primary"
				wobble="interact"
				onclick={() => (window.location.href = '/auth/login?next=/home')}
			>
				log in with hack club
			</Button>
		{:else}
			<p class="note">logging in isnt open yet.</p>
		{/if}
	</div>
</div>

<style>
	.part {
		min-width: 0;
		max-width: 100%;
	}

	.actions {
		display: grid;
		justify-items: start;
		gap: 24px;
		margin-top: 32px;
		min-width: 0;
	}

	.actions :global(.ui-btn) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 260ms ease-out,
			background-color 0.15s ease,
			color 0.15s ease;
		transition-timing-function:
			linear(0, 0.45 16%, 0.92 34%, 1.08 52%, 0.98 72%, 1.01 86%, 1), ease, ease;
	}

	.actions :global(.ui-btn:active:not(:disabled)) {
		transform: scale(0.96, 0.94);
		transition:
			transform 90ms ease-out,
			background-color 0.12s ease,
			color 0.12s ease;
	}

	.note {
		color: var(--ui-muted);
	}

	@media (max-width: 639px) {
		h1 {
			font-size: clamp(1.9rem, 7vw, 2.75rem);
			line-height: 1.05;
		}

		.actions {
			justify-items: stretch;
			gap: 18px;
			margin-top: 24px;
		}

		.actions :global(.ui-btn) {
			width: 100%;
			min-height: 46px;
		}
	}

	@media (pointer: coarse) {
		.actions :global(.ui-btn) {
			min-height: 46px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.actions :global(.ui-btn),
		.actions :global(.ui-btn:active:not(:disabled)) {
			transform: none !important;
			transition: none !important;
		}
	}

	:global([data-ui-motion='reduced']) .actions :global(.ui-btn),
	:global([data-ui-motion='reduced']) .actions :global(.ui-btn:active:not(:disabled)) {
		transform: none !important;
		transition: none !important;
	}
</style>
