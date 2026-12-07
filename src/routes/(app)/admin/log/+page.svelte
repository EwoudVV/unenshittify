<script lang="ts">
	import { goto } from '$app/navigation';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type LogEvent = (typeof data.events)[number];

	// a role change like "+reviewer −admin" gets a badge per role. anything else stays as text
	function roleChanges(event: LogEvent): string[] | null {
		if (!event.action.startsWith('team.') || !event.details) return null;
		const changes = event.details.split(' ');
		return changes.every((change) => /^[+−]\S+$/.test(change)) ? changes : null;
	}
</script>

<svelte:head>
	<title>log · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/admin">admin</a></p>
		<h1>log</h1>
		<p class="lede">every change on the site, by staff and makers. newest first, times in utc.</p>
	</div>

	<hr class="perf" />
	<section class="part">
		{#if data.events.length === 0}
			<EmptyState
				icon="clock"
				title={data.paged ? 'nothing older than that.' : 'nothing yet.'}
				description=""
			/>
		{:else}
			<ol class="events">
				{#each data.events as event (event.id)}
					{@const changes = roleChanges(event)}
					<li>
						<time datetime={event.at}>{event.when}</time>
						<p class="what">
							<span class="who">{event.who}</span>
							<Badge size="sm">{event.action}</Badge>
							{#if event.target}<span>{event.target}</span>{/if}
							{#if event.project}
								<a href="/admin/projects/{event.project.id}">{event.project.text}</a>
							{/if}
						</p>
						{#if changes}
							<!-- added roles in pink, taken away ones plain -->
							<p class="details changes">
								{#each changes as change, i (i)}
									<Badge size="sm" variant={change.startsWith('+') ? 'accent' : 'outline'}>
										{change}
									</Badge>
								{/each}
							</p>
						{:else if event.details}
							<!-- the json, as it was saved -->
							<p class="details">{event.details}</p>
						{/if}
					</li>
				{/each}
			</ol>
		{/if}

		{#if data.paged || data.older}
			<div class="pages">
				{#if data.paged}
					<Button variant="outline" wobble="interact" onclick={() => void goto('/admin/log')}>
						newest
					</Button>
				{/if}
				{#if data.older}
					<Button
						variant="outline"
						wobble="interact"
						onclick={() => void goto(`/admin/log?before=${data.older}`)}
					>
						older
					</Button>
				{/if}
			</div>
		{/if}
	</section>
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	.events {
		display: grid;
		list-style: none;
		padding: 0;
	}

	.events li {
		display: grid;
		gap: 4px 24px;
		padding: 12px 0;
	}

	.events li + li {
		border-top: 2px solid var(--ui-border-soft);
	}

	time {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
		white-space: nowrap;
	}

	.what {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 10px;
		overflow-wrap: anywhere;
	}

	.who {
		font-family: var(--ui-font-heading);
	}

	.details {
		color: var(--ui-muted);
		overflow-wrap: anywhere;
	}

	.changes {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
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
