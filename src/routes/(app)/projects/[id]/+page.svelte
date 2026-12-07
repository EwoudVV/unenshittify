<script lang="ts">
	import { goto } from '$app/navigation';
	import Struck from '#lib/components/Struck.svelte';
	import { formatAmount, formatDate, SHIP_STATUS, shipStatusBadge } from '#lib/ships.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Receipt from '#ui/Receipt.svelte';
	import type { ReceiptLine } from '#ui/receiptStamp.ts';
	import '#ui/tokens.css';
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

	// the ships that arent receipts: waiting, sent back or rejected
</script>

<svelte:head>
	<title>{project.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/projects">your projects</a></p>
		<h1>{project.name}</h1>
		<p class="tags">
			<Badge variant="outline" size="sm">{project.kind}</Badge>
			{#if project.tier}<Badge variant="outline" size="sm">tier {project.tier}</Badge>{/if}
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
				<Alert variant="success">shipped! a reviewer looks at it within 3 days.</Alert>
			{:else if data.waiting}
				<Alert>
					your last ship is waiting for review. reviews take up to 3 days, and you can ship again
					after.
				</Alert>
			{:else if data.missing.length > 0 || !data.canShip}
				<!-- everything thats left, at once, so nobody fills in the project and only then hears about their id -->
				<Card paper seed={project.id} padding="lg" wobble="always">
					<div class="todo-card">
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
							<Button
								variant="primary"
								wobble="interact"
								onclick={() => void goto(`/projects/${project.id}/edit`)}
							>
								edit the project
							</Button>
						{/if}
					</div>
				</Card>
			{:else}
				<Button
					variant="primary"
					wobble="interact"
					onclick={() => void goto(`/projects/${project.id}/ship`)}
				>
					{data.ships.length > 0 ? 'ship an update' : 'ship it'}
				</Button>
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
								<Badge variant={shipStatusBadge(ship.status)}>
									{SHIP_STATUS[ship.status].label}
								</Badge>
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
		margin-bottom: 24px;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 16px;
	}

	.edit {
		font-family: var(--ui-font-heading);
		margin-left: auto;
	}

	/* the card body is a bit smaller, but these pixel fonts are sharpest at 16px */
	.todo-card {
		font-size: 1rem;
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
		border: var(--ui-border-width) solid var(--ui-border);
		border-radius: 3px;
		background: var(--ui-surface);
		translate: 0 1px;
	}

	.small {
		font-size: 0.875rem;
		color: var(--ui-muted);
		margin-top: 12px;
	}

	dl {
		display: grid;
		gap: 2px;
		margin: 32px 0;
	}

	dt {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	dd {
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	.note {
		color: var(--ui-muted);
	}

	.ship {
		margin-top: 32px;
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
		font-family: var(--ui-font-heading);
	}

	.reviewer-note {
		margin-top: 12px;
		overflow-wrap: anywhere;
	}

	.reviewer-note span {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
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
