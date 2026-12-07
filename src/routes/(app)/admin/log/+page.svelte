<script lang="ts">
	import PaperButton from '#lib/components/PaperButton.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>log · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<p class="back"><a href="/admin">admin</a></p>
	<h1>log</h1>
	<p class="lede">every change on the site, by staff and makers. newest first, times in utc.</p>
</div>

<hr class="perf" />
<section class="part">
	{#if data.events.length === 0}
		<p class="empty">{data.paged ? 'nothing older than that.' : 'nothing yet.'}</p>
	{:else}
		<ol class="events">
			{#each data.events as event (event.id)}
				<li>
					<time datetime={event.at}>{event.when}</time>
					<p class="what">
						<span class="who">{event.who}</span>
						<span class="action">{event.action}</span>
						{#if event.target}<span>{event.target}</span>{/if}
						{#if event.project}
							<a href="/admin/projects/{event.project.id}">{event.project.text}</a>
						{/if}
					</p>
					{#if event.details}
						<p class="details">{event.details}</p>
					{/if}
				</li>
			{/each}
		</ol>
	{/if}

	{#if data.paged || data.older}
		<div class="pages">
			{#if data.paged}<PaperButton href="/admin/log" quiet>newest</PaperButton>{/if}
			{#if data.older}
				<PaperButton href="/admin/log?before={data.older}" quiet>older</PaperButton>
			{/if}
		</div>
	{/if}
</section>

<style>
	.back {
		margin-bottom: 8px;
	}

	.empty {
		color: var(--color-eyes);
	}

	.events {
		display: grid;
		list-style: none;
		padding: 0;
	}

	.events li {
		display: grid;
		gap: 2px 24px;
		padding: 12px 0;
	}

	.events li + li {
		border-top: 2px solid var(--color-perf);
	}

	time {
		font-family: var(--font-heading);
		color: var(--color-eyes);
		white-space: nowrap;
	}

	.what {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 10px;
		overflow-wrap: anywhere;
	}

	.who {
		font-family: var(--font-heading);
	}

	.action {
		background: var(--color-perf);
		padding: 0 6px;
	}

	/* the json, as it was saved */
	.details {
		color: var(--color-eyes);
		overflow-wrap: anywhere;
	}

	.pages {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		margin-top: 32px;
	}

	/* on a wide sheet the times line up in a column of their own */
	@media (min-width: 640px) {
		.events {
			grid-template-columns: max-content 1fr;
			column-gap: 24px;
		}

		.events li {
			grid-column: 1 / -1;
			grid-template-columns: subgrid;
		}

		.what,
		.details {
			grid-column: 2;
		}
	}
</style>
