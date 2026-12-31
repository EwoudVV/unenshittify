<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { reportCrash } from '#lib/crashTracker.ts';
	import Wobble from '#lib/components/Wobble.svelte';
	import Button from '#ui/Button.svelte';
	import Icon from '#ui/Icon.svelte';
	import '#ui/tokens.css';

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
			void goto('/');
		}
	}
</script>

<svelte:head>
	<title>{missing ? 'nothing here' : 'something broke'} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- errors outside the logged in pages: the same sheet, one square long -->
<div class="error-stage ui-theme">
	<main class="sheet ui-theme">
		<Wobble tear={28} jitter={2} radius={6} />
		<div class="part">
			<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />
			<h1>{missing ? 'nothing here' : 'something broke'}</h1>
			<p class="lede">
				{missing
					? 'this page doesnt exist.'
					: 'try again in a bit. if it keeps happening, tell us in #unenshittify-help.'}
			</p>
			<div class="actions">
				<Button variant="primary" wobble="interact" onclick={goBack}>
					<Icon name="arrow-left" size={15} />
					<span>go back</span>
				</Button>
			</div>
		</div>
	</main>
</div>

<style>
	.error-stage {
		min-height: 100dvh;
		display: grid;
		align-content: start;
		justify-items: center;
		box-sizing: border-box;
		padding: 0 max(12px, env(safe-area-inset-right)) calc(40px + env(safe-area-inset-bottom))
			max(12px, env(safe-area-inset-left));
		--press-ease: ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.error-stage {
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
		margin: -16px auto 0;
		padding: 16px 0 32px;
	}

	.part {
		position: relative;
		min-width: 0;
		padding: 108px var(--pad) 40px;
		overflow-wrap: break-word;
	}

	.mascot {
		position: absolute;
		top: 20px;
		right: 14px;
		width: 78px;
		height: auto;
		rotate: 6deg;
	}

	h1 {
		font-size: clamp(2.1rem, 8vw, 4rem);
		line-height: 1.04;
		color: var(--ui-ink);
	}

	.lede {
		margin-top: 16px;
		font-size: clamp(1rem, 3.5vw, 1.5rem);
		line-height: 1.45;
		color: var(--ui-muted);
	}

	.actions {
		margin-top: 28px;
		display: flex;
		flex-wrap: wrap;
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

	@media (min-width: 640px) {
		.sheet {
			--pad: 48px;
		}

		.part {
			padding: 128px var(--pad) 56px;
		}

		.mascot {
			top: 40px;
			right: 40px;
			width: 140px;
		}

		.actions {
			margin-top: 32px;
		}
	}
</style>
