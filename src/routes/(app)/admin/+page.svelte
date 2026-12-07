<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>admin · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<h1>admin</h1>
	<p class="lede">the staff pages your roles let you open.</p>
</div>

{#if data.team}
	<hr class="perf" />
	<section class="part">
		<h2><a href="/admin/team">team</a></h2>
		<p class="what">who has which role</p>
	</section>
{/if}

{#if data.log}
	<hr class="perf" />
	<section class="part">
		<h2><a href="/admin/log">log</a></h2>
		<p class="what">everything staff did</p>
	</section>
{/if}

<style>
	h2 {
		font-size: 2rem;
		line-height: 1.25;
		margin-bottom: 8px;
	}

	h2 a {
		text-decoration: none;
	}

	h2 a:hover {
		text-decoration: underline 2px;
		text-underline-offset: 3px;
	}

	.what {
		color: var(--color-eyes);
	}
</style>
