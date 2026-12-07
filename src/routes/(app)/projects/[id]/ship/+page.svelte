<script lang="ts">
	import { onDestroy } from 'svelte';
	import { enhance } from '$app/forms';
	import Choices from '#lib/components/Choices.svelte';
	import Field from '#lib/components/Field.svelte';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import {
		DEMO_TYPES,
		type DemoType,
		formatAmount,
		formatDate,
		MAX_SCREENSHOT_BYTES
	} from '#lib/ships.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived((form?.values ?? {}) as Record<string, string | string[] | undefined>);
	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);
	const text = (name: string) => {
		const value = values[name];
		return typeof value === 'string' ? value : '';
	};
	const ticked = (name: string) => {
		const value = values.hackatime;
		return Array.isArray(value) && value.includes(name);
	};

	let sending = $state(false);
	let demoType = $state('');
	let stage = $state('');
	let usedAi = $state(false);
	$effect(() => {
		// after a failed send, the form comes back with what they picked
		if (form?.values) {
			demoType = text('demoType');
			stage = text('stage');
			usedAi = text('usedAi') === 'on';
		}
	});

	const rule = $derived(demoType in DEMO_TYPES ? DEMO_TYPES[demoType as DemoType].rule : '');
	const isSoftware = $derived(data.project.kind === 'software');

	// little previews of the picked screenshots, before anything is sent. too many or too big
	// gets caught here, so nobody waits for a slow upload just to hear it was over 8 mb
	let previews = $state<{ name: string; url: string }[]>([]);
	let pickProblem = $state('');
	function showPreviews(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		for (const preview of previews) URL.revokeObjectURL(preview.url);
		const files = Array.from(input.files ?? []);
		const tooBig = files
			.filter((file) => file.size > MAX_SCREENSHOT_BYTES)
			.map((file) => file.name);
		if (files.length > data.maxScreenshots) {
			pickProblem = `thats ${files.length}, pick at most ${data.maxScreenshots}`;
		} else if (tooBig.length > 0) {
			pickProblem = `${tooBig.join(', ')} ${tooBig.length === 1 ? 'is' : 'are'} over 8 mb. make ${tooBig.length === 1 ? 'it' : 'them'} smaller and pick again`;
		} else {
			pickProblem = '';
		}
		if (pickProblem) {
			// nothing gets sent until they pick again
			input.value = '';
			previews = [];
			return;
		}
		previews = files.map((file) => ({ name: file.name, url: URL.createObjectURL(file) }));
	}
	onDestroy(() => previews.forEach((preview) => URL.revokeObjectURL(preview.url)));

	const hackatimeHelp: Record<string, string> = {
		not_found:
			'we cant find your hackatime. log in to hackatime.hackclub.com with slack, then come back.',
		private:
			'your hackatime stats are private. turn on public stats in hackatime settings, then reload this page.',
		unavailable: 'hackatime didnt answer. type your project name below, reviewers check the hours.',
		no_slack:
			'your hack club account isnt linked to slack yet, so we cant find your hackatime. type your project name below.'
	};
</script>

<svelte:head>
	<title>ship {data.project.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<p class="back"><a href="/projects/{data.project.id}">{data.project.name}</a></p>
	<h1>{data.isUpdate ? 'ship an update' : 'ship it'}</h1>
	<p class="lede">one page, top to bottom. a reviewer looks at it within 3 days.</p>
	{#if !data.shippingOpen}
		<p class="note">shipping isnt open yet. we still have to set up screenshot uploads.</p>
	{/if}
	{#if data.repo}
		<p class="problem first" role="alert">
			{data.repo.message}.
			{#if data.repo.addLicenseUrl}
				<a href={data.repo.addLicenseUrl} target="_blank" rel="noreferrer">add one on github</a>:
				hit "choose a license template", pick one and commit it. gpl and agpl are encouraged.
			{:else}
				<a href="/projects/{data.project.id}/edit">edit the project</a>
			{/if}
		</p>
	{/if}
</div>

{#if data.shippingOpen}
	<form
		method="POST"
		enctype="multipart/form-data"
		use:enhance={() => {
			sending = true;
			return async ({ update }) => {
				// keep what they typed and picked, files included, if something needs fixing
				await update({ reset: false });
				sending = false;
			};
		}}
	>
		<hr class="perf" />
		<section class="part">
			<h2><span class="num"><Wobble radius={99} />1</span>the demo</h2>
			{#if isSoftware}
				<Choices
					name="demoType"
					legend="what kind of software is it?"
					bind:value={demoType}
					error={errors.demoType}
					options={Object.entries(DEMO_TYPES).map(([value, type]) => ({
						value,
						label: type.label
					}))}
				/>
				<Field
					name="demoUrl"
					label="your demo link"
					hint={rule
						? `hq's rule for this: ${rule}`
						: 'pick the kind first, and its rule shows here'}
					type="url"
					inputmode="url"
					placeholder="https://"
					value={text('demoUrl') || data.project.demoUrl}
					error={errors.demoUrl}
					required
					maxlength={500}
				/>
			{:else}
				<Choices
					name="stage"
					legend="which review is this?"
					bind:value={stage}
					error={errors.stage}
					options={[
						{ value: 'design', label: 'design review', hint: 'before you build it' },
						{ value: 'build', label: 'final ship', hint: 'its built and it works' }
					]}
				/>
				{#if stage === 'build'}
					<Field
						name="demoUrl"
						label="photos or a video of it working"
						hint="a link to them, like a youtube video or a folder of photos"
						type="url"
						inputmode="url"
						placeholder="https://"
						value={text('demoUrl') || data.project.demoUrl}
						error={errors.demoUrl}
						required
						maxlength={500}
					/>
				{:else if stage === 'design'}
					<p class="note">
						for a design review, reviewers look at your repo: the schematic, pcb, cad and bom.
					</p>
				{/if}
			{/if}
		</section>

		<hr class="perf" />
		<section class="part">
			<h2><span class="num"><Wobble radius={99} />2</span>screenshots</h2>
			<p class="hint">
				1 to {data.maxScreenshots} pictures of it running, or photos of your hardware. png, jpg or webp,
				each under 8 mb and not animated. hack club doesnt take gifs or videos.
			</p>
			<label class="files">
				<Wobble radius={12} />
				<span>{previews.length > 0 ? 'pick different images' : 'pick images'}</span>
				<input
					type="file"
					name="screenshots"
					accept="image/png,image/jpeg,image/webp"
					multiple
					required
					onchange={showPreviews}
					aria-describedby={pickProblem || errors.screenshots ? 'screenshots-error' : undefined}
				/>
			</label>
			{#if previews.length > 0}
				<ul class="previews">
					{#each previews as preview (preview.url)}
						<li><img src={preview.url} alt={preview.name} /></li>
					{/each}
				</ul>
			{/if}
			{#if pickProblem || errors.screenshots}
				<p class="error" id="screenshots-error" role="alert">
					{pickProblem || errors.screenshots}
				</p>
			{/if}
		</section>

		<hr class="perf" />
		<section class="part">
			<h2><span class="num"><Wobble radius={99} />3</span>hours</h2>
			{#if isSoftware && data.hackatime}
				<p class="hint">
					we read your hours from hackatime, you dont type them.
					{#if data.since}only hours since {formatDate(data.since)} count.{/if}
				</p>
				{#if data.hackatime.state === 'ok' && data.hackatime.projects.length > 0}
					<fieldset class="hackatime">
						<legend>which hackatime projects are this?</legend>
						{#each data.hackatime.projects as project (project.name)}
							<label class="check">
								<input
									type="checkbox"
									name="hackatime"
									value={project.name}
									checked={ticked(project.name)}
								/>
								<span class="name">{project.name}</span>
								<span class="hours">{formatAmount(project.hours)} h</span>
							</label>
						{/each}
					</fieldset>
				{:else}
					<p class="note">
						{data.hackatime.state === 'ok'
							? 'hackatime has no hours for you yet. type your project name below.'
							: hackatimeHelp[data.hackatime.state]}
					</p>
					<Field
						name="hackatimeTyped"
						label="your hackatime project name"
						hint="if theres more than one, put commas between them"
						value={text('hackatimeTyped')}
						error={errors.hackatime}
						maxlength={500}
					/>
				{/if}
				{#if errors.hackatime && data.hackatime.state === 'ok' && data.hackatime.projects.length > 0}
					<p class="error">{errors.hackatime}</p>
				{/if}
			{:else}
				<Field
					name="journalLink"
					label="your journal"
					hint="a link to it, with a picture for every work session (docs section 4)"
					type="url"
					inputmode="url"
					placeholder="https://"
					value={text('journalLink')}
					error={errors.journalLink}
					required
					maxlength={500}
				/>
				{#if stage === 'design'}
					<Field
						name="bomTotal"
						label="what the parts in your bom cost, in $"
						hint="you can turn rolls into parts money up to this (docs section 6)"
						inputmode="decimal"
						placeholder="70"
						value={text('bomTotal')}
						error={errors.bomTotal}
						required
						maxlength={20}
					/>
				{/if}
			{/if}
		</section>

		<hr class="perf" />
		<section class="part">
			<h2><span class="num"><Wobble radius={99} />4</span>ai</h2>
			<label class="check">
				<input type="checkbox" name="usedAi" bind:checked={usedAi} />
				<span>i used ai for some of it</span>
			</label>
			<p class="hint">
				{isSoftware
					? 'thats fine for software if you say what for (docs section 2).'
					: 'hardware design has to be your own work (docs section 2).'}
			</p>
			{#if usedAi}
				<Field
					name="aiUsageDetails"
					label="what did you use it for?"
					value={text('aiUsageDetails')}
					error={errors.aiUsageDetails}
					multiline
					rows={3}
					required
					maxlength={1000}
				/>
			{/if}
		</section>

		<hr class="perf" />
		<section class="part">
			<h2><span class="num"><Wobble radius={99} />5</span>anything else</h2>
			<Field
				name="makerNotes"
				label="anything reviewers should know"
				hint="a demo login, what changed since last time, anything"
				value={text('makerNotes')}
				error={errors.makerNotes}
				multiline
				rows={3}
				maxlength={1000}
			/>
		</section>

		{#if data.needsPersonal}
			<hr class="perf" />
			<section class="part personal">
				<h2><span class="num"><Wobble radius={99} />6</span>for hq</h2>
				<p class="hint">
					hq needs this once, to count your project in the unified ysws database. only the team
					members who send prizes can see it.
				</p>
				<Field
					name="birthday"
					label="your birthday"
					type="date"
					autocomplete="bday"
					value={text('birthday')}
					error={errors.birthday}
					required
				/>
				<Field
					name="addressLine1"
					label="street address"
					autocomplete="address-line1"
					value={text('addressLine1')}
					error={errors.addressLine1}
					required
					maxlength={200}
				/>
				<Field
					name="addressLine2"
					label="apartment, unit or floor"
					autocomplete="address-line2"
					value={text('addressLine2')}
					error={errors.addressLine2}
					maxlength={200}
				/>
				<Field
					name="city"
					label="city"
					autocomplete="address-level2"
					value={text('city')}
					error={errors.city}
					required
					maxlength={100}
				/>
				<Field
					name="stateProvince"
					label="state or province"
					autocomplete="address-level1"
					value={text('stateProvince')}
					error={errors.stateProvince}
					maxlength={100}
				/>
				<Field
					name="zipCode"
					label="zip or postal code"
					autocomplete="postal-code"
					value={text('zipCode')}
					error={errors.zipCode}
					maxlength={20}
				/>
				<Field
					name="country"
					label="country"
					autocomplete="country-name"
					value={text('country')}
					error={errors.country}
					required
					maxlength={100}
				/>
			</section>
		{/if}

		<hr class="perf" />
		<div class="part send">
			{#if errors.repo}
				<p class="problem" role="alert">
					{errors.repo}.
					{#if form?.addLicenseUrl}
						<a href={form.addLicenseUrl} target="_blank" rel="noreferrer">add one on github</a>,
						then ship again. github can take a minute to notice a new license.
					{:else}
						<a href="/projects/{data.project.id}/edit">edit the project</a>
					{/if}
				</p>
			{:else if Object.keys(errors).length > 0}
				<p class="problem" role="alert">a few things need fixing, theyre marked above.</p>
			{/if}
			<div class="actions">
				<PaperButton disabled={sending}>{sending ? 'shipping...' : 'ship it'}</PaperButton>
				<PaperButton href="/projects/{data.project.id}" quiet>cancel</PaperButton>
			</div>
		</div>
	</form>
{/if}

<style>
	.back {
		margin-bottom: 8px;
	}

	.note {
		color: var(--color-eyes);
		margin-top: 16px;
	}

	section {
		display: grid;
		gap: 24px;
	}

	/* the docs' section titles: a number in a hand-drawn circle */
	h2 {
		display: flex;
		align-items: center;
		gap: 16px;
		font-size: 2rem;
		line-height: 1.25;
	}

	.num {
		position: relative;
		isolation: isolate;
		--fill: var(--color-blush);
		--line: 3px;
		display: inline-grid;
		place-items: center;
		width: 48px;
		height: 48px;
		flex: none;
		font-size: 1.5rem;
	}

	.hint {
		color: var(--color-eyes);
	}

	.files {
		position: relative;
		isolation: isolate;
		--fill: var(--color-perf);
		display: inline-flex;
		align-items: center;
		justify-self: start;
		height: 48px;
		padding: 0 20px;
		font-family: var(--font-heading);
		cursor: pointer;
	}

	.files:hover {
		--fill: #fff;
	}

	/* the real file input stays for keyboards, screen readers and form checks */
	.files input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	.files:has(input:focus-visible) {
		outline: 2px dashed var(--color-ink);
		outline-offset: 4px;
	}

	.previews {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
		gap: 12px;
		list-style: none;
		padding: 0;
	}

	.previews img {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border: 2px solid var(--color-ink);
		background: var(--color-perf);
	}

	fieldset {
		display: grid;
		gap: 8px;
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	legend {
		font-family: var(--font-heading);
		margin-bottom: 8px;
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

	.hackatime .name {
		overflow-wrap: anywhere;
	}

	.hackatime .hours {
		margin-left: auto;
		font-family: var(--font-heading);
		white-space: nowrap;
	}

	.error {
		color: var(--color-eyes);
		background: var(--color-blush);
		justify-self: start;
		padding: 0 6px;
	}

	.problem {
		background: var(--color-blush);
		justify-self: start;
		padding: 2px 8px;
		margin-bottom: 24px;
	}

	/* the repo problem up top, before the form */
	.problem.first {
		margin: 16px 0 0;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}

	@media (min-width: 640px) {
		.personal {
			grid-template-columns: 1fr 1fr;
		}

		.personal h2,
		.personal .hint,
		.personal :global(.field-row:has([name='addressLine1'])),
		.personal :global(.field-row:has([name='addressLine2'])) {
			grid-column: 1 / -1;
		}
	}
</style>
