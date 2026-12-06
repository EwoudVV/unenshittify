<script lang="ts">
	import { page } from '$app/state';
	import PaperButton from '#lib/components/PaperButton.svelte';

	// a 404 also covers someone elses project or a staff page: it shouldnt say which
	const missing = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{missing ? 'nothing here' : 'something broke'} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<h1>{missing ? 'nothing here' : 'something broke'}</h1>
	<p class="lede">
		{missing
			? 'this page doesnt exist, or its not yours.'
			: 'try again in a bit. if it keeps happening, tell us in #unenshittify-help.'}
	</p>
	<div class="actions"><PaperButton href="/projects">your projects</PaperButton></div>
</div>

<style>
	.actions {
		margin-top: 32px;
	}
</style>
