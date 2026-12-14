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
		margin: -16px auto 64px;
		padding: 16px 0 32px;
	}

	.part {
		position: relative;
		padding: 128px var(--pad) 56px;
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
		font-size: 3rem;
		line-height: 1;
		color: var(--ui-ink);
	}

	.lede {
		margin-top: 16px;
		color: var(--ui-muted);
	}

	.actions {
		margin-top: 32px;
	}

	@media (min-width: 640px) {
		.sheet {
			--pad: 48px;
		}

		.mascot {
			top: 40px;
			right: 40px;
			width: 140px;
		}

		h1 {
			font-size: 4rem;
		}

		.lede {
			font-size: 1.5rem;
		}
	}
</style>
