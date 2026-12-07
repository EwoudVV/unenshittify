<script lang="ts">
	import PaperButton from '#lib/components/PaperButton.svelte';
	import Struck from '#lib/components/Struck.svelte';
	import Receipt from '#ui/Receipt.svelte';
	import type { ReceiptLine } from '#ui/receiptStamp.ts';
	import { formatAmount, formatDate, SHIP_STATUS } from '#lib/ships.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const project = $derived(data.project);

	function shortUrl(url: string): string {
		return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
	}

	type Ship = (typeof data.ships)[number];

	// an approved ship is a receipt: hours times the tier rate is the rolls
	function receiptLines(ship: Ship): ReceiptLine[] {
		const lines: ReceiptLine[] = [];
		if (ship.approvedHours !== null) {
			lines.push({ label: 'approved hours', value: `${formatAmount(ship.approvedHours)} h` });
			if (ship.rolls !== null && ship.approvedHours > 0) {
				lines.push({
					label: 'rolls per hour',
					value: formatAmount(ship.rolls / ship.approvedHours)
				});
			}
		}
		if (ship.status === 'approved_with_hours_cut') {
			lines.push({ label: 'some hours cut', value: 'see the note', tone: 'deflation' });
		}
		return lines;
	}

	const isApproved = (ship: Ship) =>
		ship.status === 'approved' || ship.status === 'approved_with_hours_cut';
</script>

<svelte:head>
	<title>{project.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<p class="back"><a href="/projects">your projects</a></p>
	<h1>{project.name}</h1>
	<p class="tags">
		<span class="tag">{project.kind}</span>
		{#if project.tier}<span class="tag">tier {project.tier}</span>{/if}
		<a class="edit" href="/projects/{project.id}/edit">edit</a>
	</p>
	<p class="lede">{project.description}</p>

	{#if project.replacesWhat || project.whatGotWorse || data.demoUrl || project.repoUrl}
		<dl>
			{#if project.replacesWhat}
				<dt>replaces</dt>
				<dd><Struck text={project.replacesWhat} /></dd>
			{/if}
			{#if project.whatGotWorse}
				<dt>what got worse</dt>
				<dd>
					{project.whatGotWorse}
					{#if project.gotWorseLink}
						<a href={project.gotWorseLink} rel="noopener nofollow">the source</a>
					{/if}
				</dd>
			{/if}
			{#if data.demoUrl}
				<dt>demo</dt>
				<dd><a href={data.demoUrl} rel="noopener nofollow">{shortUrl(data.demoUrl)}</a></dd>
			{/if}
			{#if project.repoUrl}
				<dt>repo</dt>
				<dd><a href={project.repoUrl} rel="noopener nofollow">{shortUrl(project.repoUrl)}</a></dd>
			{/if}
		</dl>
	{/if}

	<div class="ship">
		{#if data.justShipped && data.waiting}
			<p class="shipped" role="status">shipped! a reviewer looks at it within 3 days.</p>
		{:else if data.waiting}
			<p class="note">
				your last ship is waiting for review. reviews take up to 3 days, and you can ship again
				after.
			</p>
		{:else if data.missing.length > 0 || !data.canShip}
			<!-- everything thats left, at once, so nobody fills in the project and only then hears about their id -->
			<p class="note">before you can ship it:</p>
			<ul class="todo">
				{#each data.missing as item (item)}
					<li>add {item}</li>
				{/each}
				{#if !data.canShip}
					<li>hack club has to verify your id. <a href="/account">check your account</a></li>
				{/if}
			</ul>
			{#if data.missing.length > 0}
				<PaperButton href="/projects/{project.id}/edit">edit the project</PaperButton>
			{/if}
		{:else}
			<PaperButton href="/projects/{project.id}/ship">
				{data.ships.length > 0 ? 'ship an update' : 'ship it'}
			</PaperButton>
			<p class="small">you add the demo link and screenshots when you ship.</p>
		{/if}
	</div>
</div>

{#if data.ships.length > 0}
	<hr class="perf" />
	<section class="part">
		<h2>ships</h2>
		<ol class="ships">
			{#each data.ships as ship (ship.id)}
				<li>
					{#if isApproved(ship)}
						<Receipt
							title="ship {ship.number}"
							subtitle={formatDate(ship.createdAt)}
							ticketId={`#UN-${String(ship.id).padStart(3, '0')}`}
							items={receiptLines(ship)}
							totalLabel="rolls"
							totalValue={ship.rolls === null ? 'on the way' : formatAmount(ship.rolls)}
							stamp={SHIP_STATUS[ship.status].label}
							stampVariant="approved"
							torn
							paper
							seed={ship.id}
						/>
					{:else}
						<p class="row">
							<span class="when">ship {ship.number}, {formatDate(ship.createdAt)}</span>
							<span class="stamp {SHIP_STATUS[ship.status].stamp}">
								{SHIP_STATUS[ship.status].label}
							</span>
						</p>
					{/if}
					{#if ship.noteToMaker}
						<p class="reviewer-note"><span>from the reviewer:</span> {ship.noteToMaker}</p>
					{/if}
				</li>
			{/each}
		</ol>
	</section>
{/if}

<style>
	.back {
		margin-bottom: 8px;
	}

	h1 {
		overflow-wrap: anywhere;
	}

	h2 {
		font-size: 2rem;
		margin-bottom: 24px;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 16px;
	}

	.tag {
		font-family: var(--font-heading);
		background: var(--color-perf);
		padding: 0 6px;
	}

	/* whats left before shipping, as empty boxes to tick off */
	.todo {
		list-style: none;
		padding: 0;
		margin: 8px 0 16px;
		display: grid;
		gap: 6px;
	}

	.todo li {
		display: flex;
		align-items: baseline;
		gap: 10px;
	}

	.todo li::before {
		content: '';
		flex: none;
		width: 12px;
		height: 12px;
		border: 2px solid var(--color-ink);
		translate: 0 1px;
	}

	.edit {
		font-family: var(--font-heading);
		margin-left: auto;
	}

	.small {
		font-size: 0.875rem;
		color: var(--color-eyes);
		margin-top: 12px;
	}

	dl {
		display: grid;
		gap: 2px;
		margin: 32px 0;
	}

	dt {
		font-family: var(--font-heading);
		color: var(--color-eyes);
	}

	dd {
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	.note {
		color: var(--color-eyes);
	}

	.shipped {
		justify-self: start;
		background: var(--color-blush);
		padding: 2px 8px;
		display: inline-block;
	}

	.ships {
		display: grid;
		gap: 32px;
		list-style: none;
		padding: 0;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}

	.when {
		font-family: var(--font-heading);
	}

	.stamp {
		font-family: var(--font-heading);
		border: 2px solid var(--color-ink);
		padding: 0 6px;
		rotate: -2deg;
	}

	.stamp.changes {
		border-style: dashed;
	}

	.stamp.rejected {
		background: var(--color-ink);
		color: var(--color-paper);
	}

	.stamp.neutral {
		border-color: var(--color-eyes);
		color: var(--color-eyes);
	}

	.reviewer-note {
		margin-top: 12px;
		overflow-wrap: anywhere;
	}

	.reviewer-note span {
		font-family: var(--font-heading);
		color: var(--color-eyes);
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
