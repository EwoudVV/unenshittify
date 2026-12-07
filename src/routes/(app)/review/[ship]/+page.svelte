<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import Choices from '#lib/components/Choices.svelte';
	import Field from '#lib/components/Field.svelte';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import Struck from '#lib/components/Struck.svelte';
	import { isTier, QUICK_CHECKS, rollsFor, TIERS, waitedText } from '#lib/review.ts';
	import {
		DEMO_TYPES,
		type DemoType,
		formatAmount,
		formatDate,
		shipStatusLabel
	} from '#lib/ships.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ship = $derived(data.ship);
	const project = $derived(data.project);
	const values = $derived(
		(form && 'values' in form ? form.values : {}) as Record<string, string | undefined>
	);
	const errors = $derived(
		(form && 'errors' in form ? form.errors : {}) as Record<string, string | undefined>
	);
	const missing = $derived(new Set((form && 'missing' in form ? form.missing : []) as string[]));

	let sending = $state(false);
	let decision = $state('');
	let tier = $state('');
	let approvedHours = $state('');
	$effect(() => {
		decision = values.decision ?? '';
		tier = values.tier ?? (project.tier ? String(project.tier) : '');
		approvedHours =
			values.approvedHours ?? (data.hours?.state === 'ok' ? String(data.hours.total) : '');
	});

	// below what hackatime says means hours got cut, and a cut needs a reason (the server checks too)
	const cutting = $derived(
		decision === 'approve' &&
			data.hours?.state === 'ok' &&
			Number(approvedHours) > 0 &&
			Number(approvedHours) < data.hours.total - 0.001
	);

	// the button says what it does, since wipey tells the maker straight away
	const submitLabel = $derived.by(() => {
		if (decision === 'approve') {
			return preview === null ? 'approve' : `approve and pay ${formatAmount(preview)} rolls`;
		}
		if (decision === 'send_back') return 'send it back';
		if (decision === 'reject') return 'reject it';
		return 'submit review';
	});

	// what this review would pay, while they type
	const preview = $derived.by(() => {
		const hours = Number(approvedHours);
		const t = Number(tier);
		if (decision !== 'approve' || !hours || !isTier(t)) return null;
		return rollsFor(hours, t);
	});

	const demoRule = $derived(
		ship.demoType && ship.demoType in DEMO_TYPES ? DEMO_TYPES[ship.demoType as DemoType] : null
	);
	const stageLabel = $derived(
		project.kind === 'hardware'
			? ship.shipType === 'design'
				? 'design review'
				: 'final ship'
			: (demoRule?.label ?? 'software')
	);

	const hoursHelp: Record<string, string> = {
		not_found: 'hackatime cant find them by their slack id.',
		private: 'their hackatime stats are private.',
		unavailable: 'hackatime didnt answer.',
		no_slack: 'their hack club account has no slack id, so hackatime cant be looked up.',
		none: 'they didnt list any hackatime projects.'
	};

	// keep the claim while the page is open. it lapses a few minutes after they leave
	let lostClaim = $state(false);
	onMount(() => {
		if (!data.canAct || !data.claim?.mine) return;
		const ping = async () => {
			const res = await fetch(`/review/${ship.id}/claim`, { method: 'POST' }).catch(() => null);
			if (res?.status === 409) lostClaim = true;
		};
		const timer = setInterval(ping, 60_000);
		return () => clearInterval(timer);
	});

	const submit = () => {
		sending = true;
		return async ({ update }: { update: (opts?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			sending = false;
		};
	};
</script>

<svelte:head>
	<title>review {project.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<p class="back">
		<a href="/review">review</a> ·
		<a href="/admin/projects/{project.id}">every ship of this project</a>
	</p>
	<h1>{project.name}</h1>
	<p class="tags">
		<span class="tag">{project.kind}</span>
		<span class="tag">{stageLabel}</span>
		{#if project.tier}<span class="tag">tier {project.tier} so far</span>{/if}
		{#if project.hidden}<span class="tag">hidden</span>{/if}
	</p>
	<p class="lede">
		ship {ship.number} by {project.maker || 'someone'}, sent {formatDate(ship.createdAt)}
		{#if ship.status === 'pending'}<span class="small">
				(waiting {waitedText(ship.createdAt)})
			</span>{/if}
	</p>

	{#if ship.status !== 'pending'}
		<p class="banner">this ship got a decision: {shipStatusLabel(ship.status)}.</p>
	{:else if data.own}
		<p class="banner">this is your own project, so someone else has to review it.</p>
	{:else if data.claim && !data.claim.mine}
		<p class="banner">{data.claim.holder} has this open right now. you can look, but not decide.</p>
	{:else if lostClaim}
		<p class="banner">you were away too long and someone else opened it. reload before deciding.</p>
	{:else if ship.quickCheckedBy}
		<p class="note">passed the quick check ({ship.quickCheckedBy}).</p>
	{/if}
	{#if data.canAct && data.claim?.mine && !lostClaim}
		<!-- opening it claimed it. say so, and give a way to let go -->
		<form method="POST" action="?/release" class="release">
			<p>its yours while this page is open, so nobody else decides it at the same time.</p>
			<PaperButton quiet>let go of it</PaperButton>
		</form>
	{/if}
</div>

<hr class="perf" />
<section class="part">
	<h2>the project</h2>
	<dl>
		<dt>replaces</dt>
		<dd>
			{#if project.replacesWhat}<Struck text={project.replacesWhat} />{/if}
		</dd>
		<dt>what got worse</dt>
		<dd>
			{project.whatGotWorse}
			{#if project.gotWorseLink}<a href={project.gotWorseLink} rel="noopener nofollow">
					the source
				</a>{/if}
		</dd>
		<dt>what it does</dt>
		<dd>{project.description}</dd>
		<dt>repo</dt>
		<dd>
			{#if project.repoUrl}
				<a href={project.repoUrl} rel="noopener nofollow">
					{project.repoUrl.replace(/^https?:\/\//, '')}
				</a>
				· <a href="{project.repoUrl}#readme" rel="noopener nofollow">the readme</a>
			{/if}
		</dd>
	</dl>
</section>

<hr class="perf" />
<section class="part">
	<h2>this ship</h2>
	<dl>
		{#if project.kind === 'software' || ship.shipType === 'build'}
			<dt>demo</dt>
			<dd>
				<a href={ship.demoUrl} rel="noopener nofollow">
					{ship.demoUrl.replace(/^https?:\/\//, '')}
				</a>
				{#if demoRule}<p class="small">hqs rule for a {demoRule.label}: {demoRule.rule}</p>{/if}
			</dd>
		{/if}
		{#if project.kind === 'hardware'}
			<dt>journal</dt>
			<dd>
				{#if ship.journalLink}<a href={ship.journalLink} rel="noopener nofollow">
						the journal
					</a>{/if}
			</dd>
			{#if ship.bomTotal !== null}
				<dt>bom total</dt>
				<dd>${formatAmount(ship.bomTotal)}</dd>
			{/if}
		{/if}
		<dt>ai</dt>
		<dd>{ship.usedAi ? `yes: ${ship.aiUsageDetails ?? ''}` : 'no'}</dd>
		{#if ship.makerNotes}
			<dt>their notes</dt>
			<dd>{ship.makerNotes}</dd>
		{/if}
	</dl>

	{#if ship.screenshots.length > 0}
		<ul class="shots">
			{#each ship.screenshots as url, i (url)}
				<li>
					<a href={url} rel="noopener nofollow">
						<img src={url} alt="screenshot {i + 1}" loading="lazy" />
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if data.hours}
		<h3>hackatime</h3>
		{#if data.hours.state === 'ok'}
			<table class="hours">
				<tbody>
					{#each data.hours.projects as p (p.name)}
						<tr><td>{p.name}</td><td>{formatAmount(p.hours)} h</td></tr>
					{/each}
				</tbody>
				<tfoot><tr><td>total</td><td>{formatAmount(data.hours.total)} h</td></tr></tfoot>
			</table>
			<p class="small">
				{data.hours.since ? `from ${formatDate(data.hours.since)}` : 'from the start'} until this ship.
				ai time already counts as 1/3.
			</p>
		{:else}
			<p class="note">
				{hoursHelp[data.hours.state]} projects they listed: {ship.hackatimeProjects.join(', ') ||
					'none'}
			</p>
		{/if}
	{/if}
</section>

{#if data.history.length > 0}
	<hr class="perf" />
	<section class="part">
		<h2>earlier ships</h2>
		<ol class="history">
			{#each data.history as old (old.id)}
				<li>
					<p class="when">
						{formatDate(old.createdAt)}: {shipStatusLabel(old.status)}{#if old.reviewedBy}
							({old.reviewedBy}){/if}
					</p>
					{#if old.approvedHours !== null}
						<p>
							{formatAmount(old.approvedHours)} of {formatAmount(
								old.claimedHours ?? old.approvedHours
							)} h approved{#if old.tier}, tier {old.tier}{/if}
						</p>
					{/if}
					{#if old.noteToMaker}<p><span class="label">to them:</span> {old.noteToMaker}</p>{/if}
					{#if old.internalNotes}<p>
							<span class="label">staff only:</span>
							{old.internalNotes}
						</p>{/if}
				</li>
			{/each}
		</ol>
	</section>
{/if}

{#if data.canAct && data.claim?.mine && !lostClaim}
	<hr class="perf" />
	{#if ship.stage === 'quick_check'}
		<section class="part">
			<h2>quick check</h2>
			<p class="hint">
				tick everything that is true. if anything isnt, send it back with what to fix.
			</p>
			<form method="POST" action="?/pass" use:enhance={submit} class="checks">
				{#each QUICK_CHECKS as check (check.key)}
					<label class="check" class:missing={missing.has(check.key)}>
						<input type="checkbox" name={check.key} />
						<span>{check.label}</span>
					</label>
				{/each}
				{#if form && 'form' in form && form.form === 'quick_check' && form.problem}
					<p class="error">{form.problem}</p>
				{/if}
				<div><PaperButton disabled={sending}>pass it on to a reviewer</PaperButton></div>
			</form>

			<form method="POST" action="?/sendBack" use:enhance={submit} class="send-back">
				<Field
					name="noteToMaker"
					label="or send it back"
					hint="they see this, and wipey dms it to them"
					multiline
					rows={3}
					required
					maxlength={2000}
					value={form && 'note' in form ? String(form.note ?? '') : ''}
					error={form && 'form' in form && form.form === 'send_back'
						? (form.problem as string)
						: undefined}
				/>
				<div><PaperButton disabled={sending} quiet>send it back</PaperButton></div>
			</form>
		</section>
	{:else if ship.stage === 'review' && data.canReview}
		<form method="POST" action="?/review" use:enhance={submit} class="part review">
			<h2>review</h2>
			{#if form && 'form' in form && form.form === 'review' && 'problem' in form && form.problem}
				<p class="error">{form.problem}</p>
			{/if}

			<Choices
				name="decision"
				legend="your decision"
				bind:value={decision}
				error={errors.decision}
				options={[
					{ value: 'approve', label: 'approve', hint: 'cut hours below if some dont count' },
					{ value: 'send_back', label: 'send back', hint: 'something to fix, they ship again' },
					{ value: 'reject', label: 'reject', hint: 'it doesnt count here, or fraud' }
				]}
			/>

			{#if decision === 'approve'}
				{#if project.kind === 'hardware' || data.hours?.state !== 'ok'}
					<Field
						name="claimedHours"
						label={project.kind === 'hardware'
							? 'what the journal adds up to, in hours'
							: 'what hackatime says, in hours'}
						inputmode="decimal"
						value={values.claimedHours ?? ''}
						error={errors.claimedHours}
						required
					/>
				{:else}
					<p class="note">
						hackatime says {formatAmount(data.hours.total)} h. hours can only go down from there.
					</p>
				{/if}
				<div class="field-row">
					<label for="approvedHours">approved hours</label>
					<p class="small">lower it for time that doesnt count, and say why in the note</p>
					<input
						id="approvedHours"
						class="plain"
						name="approvedHours"
						inputmode="decimal"
						bind:value={approvedHours}
						aria-invalid={errors.approvedHours ? true : undefined}
					/>
					{#if errors.approvedHours}<p class="error">{errors.approvedHours}</p>{/if}
				</div>
				<Choices
					name="tier"
					legend="tier"
					bind:value={tier}
					error={errors.tier}
					options={Object.entries(TIERS).map(([n, t]) => ({
						value: n,
						label: `tier ${n}: ${t.rate} per hour`,
						hint: t.hint
					}))}
				/>
				{#if preview !== null}
					<p class="pays">this pays {formatAmount(preview)} rolls.</p>
				{/if}
				<label class="check" class:missing={Boolean(errors.checkedDuplicates)}>
					<input
						type="checkbox"
						name="checkedDuplicates"
						checked={values.checkedDuplicates === 'on'}
					/>
					<span>i checked the repo isnt already in unified or on another project here</span>
				</label>
				{#if errors.checkedDuplicates}<p class="error">{errors.checkedDuplicates}</p>{/if}
			{/if}

			<Field
				name="noteToMaker"
				label="note to them"
				hint={cutting
					? 'they see this. say why some hours were cut'
					: decision === 'approve'
						? 'they see this. only needed if you cut hours'
						: 'they see this: what to fix, or why'}
				multiline
				rows={3}
				required={cutting || (decision !== 'approve' && decision !== '')}
				maxlength={2000}
				value={values.noteToMaker ?? ''}
				error={errors.noteToMaker}
			/>
			<Field
				name="internalNotes"
				label="staff only notes"
				hint="never shown to them. like: check their hackatime next time"
				multiline
				rows={2}
				maxlength={2000}
				value={values.internalNotes ?? ''}
				error={errors.internalNotes}
			/>
			<label class="check">
				<input type="checkbox" name="secondLook" checked={values.secondLook === 'on'} />
				<span>needs a second look</span>
			</label>
			<label class="check">
				<input type="checkbox" name="fraud" checked={values.fraud === 'on'} />
				<span>looks like fraud</span>
			</label>
			<div>
				<PaperButton disabled={sending}>{sending ? 'sending...' : submitLabel}</PaperButton>
				<p class="after">wipey dms them your decision and notes right away.</p>
			</div>
		</form>
	{/if}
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
		margin-bottom: 16px;
	}

	h3 {
		margin: 24px 0 8px;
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

	.small,
	.hint {
		font-size: 0.875rem;
		color: var(--color-eyes);
	}

	.note {
		color: var(--color-eyes);
		margin-top: 12px;
	}

	.banner {
		margin-top: 16px;
		background: var(--color-blush);
		padding: 2px 8px;
		display: inline-block;
	}

	dl {
		display: grid;
		gap: 2px;
	}

	dt {
		font-family: var(--font-heading);
		color: var(--color-eyes);
	}

	dd {
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	.shots {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
		gap: 12px;
		list-style: none;
		padding: 0;
		margin-top: 16px;
	}

	.shots img {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border: 2px solid var(--color-ink);
		background: var(--color-perf);
	}

	.hours {
		border-collapse: collapse;
		width: 100%;
	}

	.hours td {
		border-bottom: 2px solid var(--color-perf);
		padding: 4px 0;
	}

	.hours td:last-child {
		text-align: right;
		font-family: var(--font-heading);
	}

	.hours tfoot td {
		border-bottom: 0;
		font-family: var(--font-heading);
	}

	.history {
		display: grid;
		gap: 16px;
		list-style: none;
		padding: 0;
	}

	.when {
		font-family: var(--font-heading);
	}

	.label {
		color: var(--color-eyes);
	}

	.checks,
	.send-back,
	.review {
		display: grid;
		gap: 16px;
	}

	.send-back {
		margin-top: 40px;
	}

	.check {
		display: flex;
		align-items: baseline;
		gap: 12px;
		cursor: pointer;
	}

	.check input {
		width: 20px;
		height: 20px;
		accent-color: var(--color-ink);
		translate: 0 3px;
		flex: none;
	}

	.check.missing span {
		background: var(--color-blush);
	}

	.field-row {
		display: grid;
		gap: 6px;
	}

	.field-row label {
		font-family: var(--font-heading);
	}

	.release {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
		margin-top: 16px;
		color: var(--color-eyes);
	}

	/* what happens when they press it */
	.after {
		color: var(--color-eyes);
		margin-top: 8px;
	}

	/* a plain box for the one field that updates the rolls preview as you type */
	.plain {
		height: 48px;
		padding: 0 16px;
		font-size: 1rem;
		border: 2px solid var(--color-ink);
		border-radius: 12px;
		background: var(--color-perf);
		max-width: 200px;
	}

	.plain:focus {
		background: #fff;
	}

	.pays {
		font-family: var(--font-heading);
		background: var(--color-blush);
		justify-self: start;
		padding: 2px 8px;
	}

	.error {
		color: var(--color-eyes);
		background: var(--color-blush);
		justify-self: start;
		padding: 0 6px;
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
