<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { reportCrash } from '#lib/crashTracker.ts';
	import Button from '#ui/Button.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';

	// a 404 also covers someone elses project or a staff page: it shouldnt say which
	const missing = $derived(page.status === 404);

	onMount(() => {
		void reportCrash({
			status: page.status || 500,
			message: page.error?.message || (missing ? 'nothing here (404)' : 'something broke'),
			path: page.url.pathname + page.url.search
		});
	});

	function goBack() {
		if (typeof window !== 'undefined' && window.history.length > 1) {
			window.history.back();
		} else {
			void goto('/home');
		}
	}
</script>

<svelte:head>
	<title>{missing ? 'nothing here' : 'something broke'} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part app-error ui-theme">
	<h1 class="error-title">{missing ? 'nothing here' : 'something broke'}</h1>
	<p class="lede">
		{missing
			? 'this page doesnt exist, or its not yours.'
			: 'try again in a bit. if it keeps happening, tell us in #unenshittify-help.'}
	</p>
	<div class="actions">
		<Button variant="primary" wobble="interact" onclick={goBack}>
			<Icon name="arrow-left" size={15} />
			<span>go back</span>
		</Button>
	</div>
</div>

<style>
	.part.app-error,
	.part.app-error:last-child {
		min-width: 0;
		overflow-wrap: break-word;
		padding-bottom: calc(36px + env(safe-area-inset-bottom));
		--press-ease: ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.part.app-error,
		.part.app-error:last-child {
			--press-ease: linear(0, 0.42 12%, 0.96 28%, 1.07 46%, 1.01 66%, 0.995 84%, 1);
		}
	}

	.app-error .error-title {
		font-size: clamp(2rem, 7.5vw, 3.5rem);
		line-height: 1.06;
		color: var(--ui-ink);
	}

	.lede {
		font-size: clamp(1rem, 3vw, 1.35rem);
		line-height: 1.45;
		color: var(--ui-muted);
		max-width: 48ch;
	}

	.actions {
		margin-top: clamp(24px, 5vw, 32px);
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.actions :global(.ui-btn) {
		min-height: 46px;
		padding: 0 22px;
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

	@media (max-width: 480px) {
		.actions :global(.ui-btn) {
			width: 100%;
		}
	}
</style>
