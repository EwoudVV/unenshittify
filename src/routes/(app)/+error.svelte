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

<div class="part ui-theme">
	<h1>{missing ? 'nothing here' : 'something broke'}</h1>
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
	h1 {
		color: var(--ui-ink);
	}

	.lede {
		color: var(--ui-muted);
	}

	.actions {
		margin-top: 32px;
	}
</style>
