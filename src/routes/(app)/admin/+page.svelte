<script lang="ts">
	import Card from '#ui/Card.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// only the pages this persons roles open
	const pages = $derived([
		...(data.team ? [{ href: '/admin/team', name: 'team', what: 'who has which role' }] : []),
		...(data.log ? [{ href: '/admin/log', name: 'log', what: 'everything staff did' }] : []),
		...(data.fulfillment
			? [{ href: '/fulfillment', name: 'fulfillment', what: 'the shop orders and items' }]
			: [])
	]);
</script>

<svelte:head>
	<title>admin · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<h1>admin</h1>
		<p class="lede">the staff pages your roles let you open.</p>
	</div>

	<hr class="perf" />
	<section class="part">
		<!-- a little stack of sheets for each page -->
		<ul class="pages">
			{#each pages as page (page.href)}
				<li>
					<Card layered paper padding="lg">
						<h2><a href={page.href}>{page.name}</a></h2>
						<p class="what">{page.what}</p>
					</Card>
				</li>
			{/each}
		</ul>
	</section>
</div>

<style>
	.pages {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: 24px;
		padding: 0;
		list-style: none;
	}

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
		color: var(--ui-muted);
	}
</style>
