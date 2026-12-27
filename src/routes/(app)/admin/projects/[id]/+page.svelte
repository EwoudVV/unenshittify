<script lang="ts">
	import { enhance } from '$app/forms';
	import Struck from '#lib/components/Struck.svelte';
	import { formatAmount, formatDate, shipStatusLabel, shipStatusBadge } from '#lib/ships.ts';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import EmptyState from '#ui/EmptyState.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const project = $derived(data.project);
	const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

	// how each ship went, as a badge color
</script>

<svelte:head>
	<title>{project.name} (staff) · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/review">review</a> · <a href="/admin/log">log</a></p>
		<h1>{project.name}</h1>
		<p class="tags">
			<Badge variant="outline" size="sm">{project.kind}</Badge>
			{#if project.tier}<Badge variant="outline" size="sm">tier {project.tier}</Badge>{/if}
			{#if project.hidden}<Badge variant="outline" size="sm">hidden</Badge>{/if}
			{#if project.deleted}<Badge variant="outline" size="sm">deleted</Badge>{/if}
		</p>
		<p class="lede">
			by {project.maker || 'someone'}{#if project.makerSlackId}{' '}(<code>
					{project.makerSlackId}
				</code>){/if}, added {formatDate(project.createdAt)}. {formatAmount(data.totalRolls)} rolls paid
			so far.
		</p>

		<dl>
			{#if project.description}
				<dt>what it does</dt>
				<dd>{project.description}</dd>
			{/if}
			{#if project.replacesWhat}
				<dt>replaces</dt>
				<dd><Struck text={project.replacesWhat} /></dd>
			{/if}
			{#if project.whatGotWorse}
				<dt>what got worse</dt>
				<dd>
					{project.whatGotWorse}
					{#if project.gotWorseLink}<a href={project.gotWorseLink} rel="noopener nofollow">
							the source
						</a>{/if}
				</dd>
			{/if}
			{#if project.repoUrl}
				<dt>repo</dt>
				<dd>
					<a href={project.repoUrl} rel="noopener nofollow">{short(project.repoUrl)}</a>
					· <a href="{project.repoUrl}#readme" rel="noopener nofollow">the readme</a>
				</dd>
			{/if}
			{#if project.demoUrl}
				<dt>demo</dt>
				<dd><a href={project.demoUrl} rel="noopener nofollow">{short(project.demoUrl)}</a></dd>
			{/if}
		</dl>

		{#if data.canHide}
			<form method="POST" action="?/hide" use:enhance class="hide">
				<Button type="submit" variant="outline" wobble="interact">
					{project.hidden ? 'unhide it' : 'hide it'}
				</Button>
				<p class="small">
					hidden projects are test or fraud ones. they dont count in the review stats.
				</p>
			</form>
		{/if}
	</div>

	<hr class="perf" />
	<section class="part">
		<h2>every ship</h2>
		{#if data.ships.length === 0}
			<EmptyState icon="ship" title="it hasnt shipped yet" description="" />
		{:else}
			<ol class="ships">
				{#each data.ships as ship (ship.id)}
					<li>
						<p class="when">
							<a href="/review/{ship.id}">ship {ship.number}</a>, {formatDate(ship.createdAt)}:
							<Badge variant={shipStatusBadge(ship.status)} size="sm">
								{shipStatusLabel(ship.status)}
							</Badge>
							{#if ship.flags.includes('fraud')}<Badge variant="danger" size="sm">fraud</Badge>{/if}
							{#if ship.flags.includes('second_look')}<Badge variant="accent" size="sm">
									second look
								</Badge>{/if}
						</p>
						{#if ship.reviewedBy || ship.secondPassReviewedBy}
							<p class="small">
								{#if ship.reviewedBy}review: {ship.reviewedBy}{#if ship.reviewedAt}, {formatDate(
											ship.reviewedAt
										)}{/if}.{/if}
								{#if ship.secondPassReviewedBy}2nd pass: {ship.secondPassReviewedBy}{#if ship.secondPassReviewedAt}, {formatDate(
											ship.secondPassReviewedAt
										)}{/if}.{/if}
							</p>
						{/if}
						{#if ship.approvedHours !== null}
							<p>
								{formatAmount(ship.approvedHours)} of {formatAmount(
									ship.claimedHours ?? ship.approvedHours
								)} h{ship.hoursSource ? ` from ${ship.hoursSource}` : ''}, tier {ship.tier}{#if ship.rolls !== null},
									{formatAmount(ship.rolls)} rolls{/if}
							</p>
						{/if}
						{#if ship.noteToMaker}<p><span class="label">to them:</span> {ship.noteToMaker}</p>{/if}
						{#if ship.internalNotes}<p>
								<span class="label">staff only:</span>
								{ship.internalNotes}
							</p>{/if}
					</li>
				{/each}
			</ol>
		{/if}
	</section>
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	h1 {
		overflow-wrap: anywhere;
	}

	h2 {
		font-size: 2rem;
		margin-bottom: 16px;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 16px;
	}

	dl {
		display: grid;
		gap: 2px;
		margin: 32px 0;
	}

	dt,
	.label {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	dd {
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	.hide {
		display: grid;
		gap: 8px;
		justify-items: start;
	}

	.small {
		font-size: 1rem;
		color: var(--ui-muted);
	}

	.ships {
		display: grid;
		gap: 24px;
		list-style: none;
		padding: 0;
	}

	.when {
		font-family: var(--ui-font-heading);
	}

	@media (min-width: 640px) {
		dl {
			grid-template-columns: max-content 1fr;
			gap: 8px 24px;
		}

		dd {
			margin-bottom: 0;
		}
	}
</style>
