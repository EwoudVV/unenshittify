<script lang="ts">
	import PaperButton from '#lib/components/PaperButton.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>shop · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<h1>shop</h1>
	<p class="lede">spend your rolls on stuff here once the shop opens.</p>
	{#if data.rolls !== null}
		<p class="banked">
			you have <strong>{data.rolls}</strong>
			{data.rolls === 1 ? 'roll' : 'rolls'} banked.
		</p>
	{/if}
	<div class="actions">
		<PaperButton href="/projects">back to projects</PaperButton>
	</div>
</div>

<style>
	.banked {
		margin-top: 20px;
		color: var(--color-eyes);
	}

	.actions {
		margin-top: 28px;
	}
</style>
