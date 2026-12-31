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
						{#if ship.quickCheckedBy || ship.reviewedBy}
							<p class="small">
								{#if ship.quickCheckedBy}quick check: {ship.quickCheckedBy}.{/if}
								{#if ship.reviewedBy}review: {ship.reviewedBy}{#if ship.reviewedAt}, {formatDate(
											ship.reviewedAt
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
	.ui-theme,
	.part {
		min-width: 0;
	}

	.back {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 6px;
		margin-bottom: 8px;
	}

	.back a,
	.when a {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	h1 {
		font-size: clamp(1.65rem, 6.2vw, 2.75rem);
		line-height: 1.08;
		overflow-wrap: anywhere;
	}

	h2 {
		font-size: clamp(1.35rem, 4.8vw, 2rem);
		line-height: 1.15;
		margin-bottom: 16px;
	}

	.lede code {
		overflow-wrap: anywhere;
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
		min-width: 0;
	}

	dt,
	.label {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	dd {
		min-width: 0;
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	.hide {
		display: grid;
		gap: 8px;
		justify-items: start;
	}

	.hide :global(button) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.24s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.hide :global(button) {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.hide :global(button:active:not(:disabled)) {
		transform: scale(0.96, 0.93);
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

	.ships li {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 6px;
		font-family: var(--ui-font-heading);
	}

	@media (max-width: 640px) {
		.tags {
			flex-wrap: nowrap;
			overflow-x: auto;
			-webkit-overflow-scrolling: touch;
			overscroll-behavior-x: contain;
			scroll-snap-type: x proximity;
			scrollbar-width: none;
			padding-bottom: 4px;
		}

		.tags::-webkit-scrollbar {
			display: none;
		}

		.tags > :global(*) {
			flex: none;
			scroll-snap-align: start;
		}

		.hide {
			justify-items: stretch;
		}

		.hide :global(button) {
			min-height: 44px;
			justify-content: center;
		}

		.ships {
			gap: 16px;
		}

		.ships li + li {
			padding-top: 16px;
			border-top: 1px dashed var(--ui-border-soft);
		}
	}

	@media (pointer: coarse), (max-width: 640px) {
		.back a,
		.when a {
			display: inline-flex;
			align-items: center;
			min-height: 44px;
		}
	}

	@media (min-width: 640px) {
		dl {
			grid-template-columns: max-content minmax(0, 1fr);
			gap: 8px 24px;
		}

		dd {
			margin-bottom: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.hide :global(button:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .hide :global(button:active:not(:disabled)) {
		transform: none;
	}
</style>
