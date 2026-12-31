<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import Choices from '#lib/components/Choices.svelte';
	import Field from '#lib/components/Field.svelte';
	import Struck from '#lib/components/Struck.svelte';
	import { isTier, QUICK_CHECKS, rollsFor, TIERS, waitedText } from '#lib/review.ts';
	import {
		DEMO_TYPES,
		type DemoType,
		formatAmount,
		formatDate,
		shipStatusBadge,
		shipStatusLabel
	} from '#lib/ships.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Checkbox from '#ui/Checkbox.svelte';
	import Input from '#ui/Input.svelte';
	import Table from '#ui/Table.svelte';
	import '#ui/tokens.css';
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
	// the kit checkbox has no name, so each one below also writes a hidden "on", like a native one
	let checkedDuplicates = $state(false);
	let secondLook = $state(false);
	let fraud = $state(false);
	$effect(() => {
		decision = values.decision ?? '';
		// not filled in from the makers own pick: the tier decides the pay, so the reviewer picks it
		tier = values.tier ?? '';
		approvedHours =
			values.approvedHours ?? (data.hours?.state === 'ok' ? String(data.hours.total) : '');
		checkedDuplicates = values.checkedDuplicates === 'on';
		secondLook = values.secondLook === 'on';
		fraud = values.fraud === 'on';
	});
	const ticked = $state<Record<string, boolean>>(
		Object.fromEntries(QUICK_CHECKS.map((check) => [check.key, false]))
	);

	// below what kairos or hackatime says means hours got cut, and a cut needs a reason (the server
	// checks too)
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

	const lastTier = $derived(data.history.find((past) => past.tier !== null)?.tier ?? null);

	// picking a tier that doesnt match the pitch is allowed, but it should never be by accident
	const tierWarning = $derived.by(() => {
		if (decision !== 'approve' || !tier) return '';
		if (tier === '4' && !project.pitchApproved) return 'this project has no approved tier 4 pitch.';
		if (tier !== '4' && project.tier === 4 && project.pitchApproved) {
			return `this project has an approved tier 4 pitch. approving it as tier ${tier} moves it down.`;
		}
		return '';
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

	// where this ships hours come from. it keeps the one it was shipped with
	const tracker = $derived(data.hours?.source === 'kairos' ? 'kairos' : 'hackatime');

	const hoursHelp: Record<string, string> = $derived(
		tracker === 'kairos'
			? {
					not_found: 'kairos and hackatime cant find them by their slack id.',
					private: 'their hackatime stats are private.',
					unavailable: 'kairos didnt answer.',
					no_slack: 'their hack club account has no slack id, so kairos cant be looked up.',
					none: 'they didnt list any projects.'
				}
			: {
					not_found: 'hackatime cant find them by their slack id.',
					private: 'their hackatime stats are private.',
					unavailable: 'hackatime didnt answer.',
					no_slack: 'their hack club account has no slack id, so hackatime cant be looked up.',
					none: 'they didnt list any hackatime projects.'
				}
	);

	// kairos answered, but without their hackatime time. the total below is kairos time only
	const gapHelp: Record<string, string> = {
		private:
			'kairos couldnt get their hackatime hours because their hackatime stats are private, so only kairos time shows. anything they tracked only in hackatime is missing.',
		unreachable:
			'kairos couldnt get their hackatime hours because hackatime didnt answer, so only kairos time shows. reload in a bit before you decide.',
		no_slack_id:
			'kairos couldnt get their hackatime hours because the kairos account it found has no slack id, so only kairos time shows. check that account is really theirs.',
		unknown: 'kairos couldnt get their hackatime hours, so only kairos time shows.'
	};

	// how an earlier ship went, as a badge color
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

<div class="ui-theme">
	<div class="part">
		<p class="back">
			<a href="/review">review</a> ·
			<a href="/admin/projects/{project.id}">every ship of this project</a>
		</p>
		<h1>{project.name}</h1>
		<p class="tags">
			<Badge variant="outline" size="sm">{project.kind}</Badge>
			<Badge variant="outline" size="sm">{stageLabel}</Badge>
			{#if lastTier}
				<Badge variant="outline" size="sm">reviewed as tier {lastTier} last time</Badge>
			{/if}
			{#if project.tier === 4 && project.pitchApproved}
				<Badge variant="outline" size="sm">tier 4 pitch approved</Badge>
			{:else if project.tier && project.tier !== lastTier}
				<Badge variant="outline" size="sm">tier {project.tier} picked by the maker</Badge>
			{/if}
			{#if project.hidden}<Badge variant="outline" size="sm">hidden</Badge>{/if}
		</p>
		<p class="lede">
			ship {ship.number} by {project.maker || 'someone'}, sent {formatDate(ship.createdAt)}
			{#if ship.status === 'pending'}<span class="small">
					(waiting {waitedText(ship.createdAt)})
				</span>{/if}
		</p>

		{#if ship.status !== 'pending'}
			<div class="notice">
				<Alert variant="accent">this ship got a decision: {shipStatusLabel(ship.status)}.</Alert>
			</div>
		{:else if data.own}
			<div class="notice">
				<Alert variant="accent">this is your own project, so someone else has to review it.</Alert>
			</div>
		{:else if data.claim && !data.claim.mine}
			<div class="notice">
				<Alert variant="accent">
					{data.claim.holder} has this open right now. you can look, but not decide.
				</Alert>
			</div>
		{:else if lostClaim}
			<div class="notice">
				<Alert variant="danger">
					you were away too long and someone else opened it. reload before deciding.
				</Alert>
			</div>
		{:else if ship.quickCheckedBy}
			<p class="note">passed the quick check ({ship.quickCheckedBy}).</p>
		{/if}
		{#if data.canAct && data.claim?.mine && !lostClaim}
			<!-- opening it claimed it. say so, and give a way to let go -->
			<form method="POST" action="?/release" class="release">
				<p>its yours while this page is open, so nobody else decides it at the same time.</p>
				<Button type="submit" variant="outline" wobble="interact">let go of it</Button>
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
			{#if (project.kind === 'software' || ship.shipType === 'build') && ship.demoUrl}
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
					<dt>bom total, with shipping and tax</dt>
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
			<h3>{tracker}</h3>
			{#if data.hours.state === 'ok'}
				{#if data.hours.gap}
					<div class="gap">
						<Alert variant="accent">{gapHelp[data.hours.gap]}</Alert>
					</div>
				{/if}
				<div class="table-scroll">
					<Table
						columns={[
							{ key: 'name', label: 'project' },
							{ key: 'hours', label: 'hours', align: 'right' }
						]}
						rows={[
							...data.hours.projects.map((p) => ({
								name: p.name,
								hours: `${formatAmount(p.hours)} h`
							})),
							// hackatime counts ai coding in full, so the two thirds that dont count come off
							...(data.hours.aiHours > 0
								? [
										{
											name: 'ai coding, counted as a third',
											hours: `−${formatAmount(data.hours.tracked - data.hours.total)} h`
										}
									]
								: []),
							{ name: 'total', hours: `${formatAmount(data.hours.total)} h` }
						]}
						caption="{data.hours.since
							? `from ${formatDate(data.hours.since)}`
							: 'from the start'} until this ship. {tracker === 'kairos'
							? 'kairos already leaves out time an ai agent runs on its own.'
							: data.hours.aiHours > 0
								? `${formatAmount(data.hours.aiHours)} h of it is ai coding, which counts as a third.`
								: 'none of it is ai coding.'}"
						compact
					/>
				</div>
			{:else if data.hours.state === 'no_key'}
				<!-- never swapped for hackatime: the project names and the counting differ -->
				<Alert variant="danger">
					this ship reads its hours from kairos, but the site has no kairos key right now, so they
					cant be checked. ask an admin before you decide.
				</Alert>
				<p class="note">projects they listed: {ship.hackatimeProjects.join(', ')}</p>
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
							{formatDate(old.createdAt)}:
							<Badge variant={shipStatusBadge(old.status)} size="sm">
								{shipStatusLabel(old.status)}
							</Badge>{#if old.reviewedBy}{' '}({old.reviewedBy}){/if}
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
						<div class="check" class:missing={missing.has(check.key)}>
							<Checkbox bind:checked={ticked[check.key]} label={check.label} />
							{#if ticked[check.key]}<input type="hidden" name={check.key} value="on" />{/if}
						</div>
					{/each}
					{#if form && 'form' in form && form.form === 'quick_check' && form.problem}
						<Alert variant="danger">{form.problem}</Alert>
					{/if}
					<div>
						<Button type="submit" variant="primary" wobble="interact" disabled={sending}>
							pass it on to a reviewer
						</Button>
					</div>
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
					<div>
						<Button type="submit" variant="outline" wobble="interact" disabled={sending}>
							send it back
						</Button>
					</div>
				</form>
			</section>
		{:else if ship.stage === 'review' && data.canReview}
			<form method="POST" action="?/review" use:enhance={submit} class="part review">
				<h2>review</h2>
				{#if form && 'form' in form && form.form === 'review' && 'problem' in form && form.problem}
					<Alert variant="danger">{form.problem}</Alert>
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
								: `what ${tracker} says, in hours`}
							inputmode="decimal"
							value={values.claimedHours ?? ''}
							error={errors.claimedHours}
							required
						/>
					{:else}
						<p class="note">
							{tracker} says {formatAmount(data.hours.total)} h{#if data.hours.gap}, without their
								hackatime time{/if}. hours can only go down from there.
						</p>
					{/if}
					<!-- bound, so the rolls below update as they type -->
					<Input
						id="approvedHours"
						name="approvedHours"
						label="approved hours"
						hint="lower it for time that doesnt count, and say why in the note"
						inputmode="decimal"
						bind:value={approvedHours}
						error={errors.approvedHours}
					/>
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
					{#if tierWarning}
						<Alert variant="neutral">{tierWarning}</Alert>
					{/if}
					{#if preview !== null}
						<p class="pays">
							<Badge variant="accent">this pays {formatAmount(preview)} rolls.</Badge>
						</p>
					{/if}
					<div>
						<Checkbox
							bind:checked={checkedDuplicates}
							label="i checked the repo isnt already in unified or on another project here"
							error={errors.checkedDuplicates}
						/>
						{#if checkedDuplicates}<input type="hidden" name="checkedDuplicates" value="on" />{/if}
					</div>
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
				<div>
					<Checkbox bind:checked={secondLook} label="needs a second look" />
					{#if secondLook}<input type="hidden" name="secondLook" value="on" />{/if}
				</div>
				<div>
					<Checkbox bind:checked={fraud} label="looks like fraud" />
					{#if fraud}<input type="hidden" name="fraud" value="on" />{/if}
				</div>
				<div>
					<Button type="submit" variant="primary" wobble="interact" loading={sending}>
						{sending ? 'sending...' : submitLabel}
					</Button>
					<p class="after">wipey dms them your decision and notes right away.</p>
				</div>
			</form>
		{/if}
	{/if}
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

	.back a {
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

	h3 {
		margin: 24px 0 8px;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 16px;
	}

	.table-scroll {
		max-width: 100%;
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		overscroll-behavior-x: contain;
	}

	.small,
	.hint {
		font-size: 0.875rem;
		color: var(--ui-muted);
	}

	.note {
		color: var(--ui-muted);
		margin-top: 12px;
	}

	.notice {
		margin-top: 16px;
	}

	/* kairos answered without their hackatime time: said right above the numbers */
	.gap {
		margin-bottom: 12px;
	}

	dl {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	dt {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	dd {
		min-width: 0;
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	.shots {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 160px), 1fr));
		gap: 12px;
		list-style: none;
		padding: 0;
		margin-top: 16px;
	}

	.shots a {
		display: block;
		border-radius: var(--ui-radius);
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.24s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.shots a {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.shots a:active {
		transform: scale(0.97, 0.94);
	}

	.shots img {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border: var(--ui-border-width) solid var(--ui-border);
		border-radius: var(--ui-radius);
		background: var(--ui-surface-muted);
	}

	.history {
		display: grid;
		gap: 16px;
		list-style: none;
		padding: 0;
	}

	.history li {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.when {
		font-family: var(--ui-font-heading);
	}

	.label {
		color: var(--ui-muted);
	}

	.checks,
	.send-back,
	.review {
		display: grid;
		gap: 16px;
		min-width: 0;
	}

	.send-back {
		margin-top: 40px;
	}

	.ui-theme :global(button) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.24s ease-out;
	}

	@supports (transition-timing-function: linear(0, 1)) {
		.ui-theme :global(button) {
			transition-timing-function: linear(0, 0.35 10%, 0.79 22%, 1.04 36%, 1.06 46%, 1.01 64%, 1);
		}
	}

	.ui-theme :global(button:active:not(:disabled)) {
		transform: scale(0.97, 0.94);
	}

	/* a box the server says wasnt ticked */
	.check.missing {
		background: var(--ui-danger-bg);
		border-radius: var(--ui-radius-sm);
		padding: 6px 8px;
		margin: -6px -8px;
	}

	.release {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
		margin-top: 16px;
		color: var(--ui-muted);
	}

	/* what happens when they press it */
	.after {
		color: var(--ui-muted);
		margin-top: 8px;
	}

	.pays {
		justify-self: start;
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

		.ui-theme :global(input),
		.ui-theme :global(textarea),
		.ui-theme :global(select) {
			font-size: max(16px, 1rem);
		}

		.ui-theme :global(button),
		.release :global(button) {
			min-height: 44px;
		}

		.release :global(button),
		.checks :global(button),
		.send-back :global(button),
		.review :global(button[type='submit']) {
			width: 100%;
			justify-content: center;
		}
	}

	@media (pointer: coarse), (max-width: 640px) {
		.back a {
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
		.shots a:active,
		.ui-theme :global(button:active:not(:disabled)) {
			transform: none;
		}
	}

	:global([data-ui-motion='reduced']) .shots a:active,
	:global([data-ui-motion='reduced']) .ui-theme :global(button:active:not(:disabled)) {
		transform: none;
	}
</style>
