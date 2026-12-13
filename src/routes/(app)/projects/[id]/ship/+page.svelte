<script lang="ts">
	import { onDestroy } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import Choices from '#lib/components/Choices.svelte';
	import Field from '#lib/components/Field.svelte';
	import Wobble from '#lib/components/Wobble.svelte';
	import {
		DEMO_TYPES,
		type DemoType,
		formatAmount,
		formatDate,
		MAX_SCREENSHOT_BYTES
	} from '#lib/ships.ts';
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import Checkbox from '#ui/Checkbox.svelte';
	import Input from '#ui/Input.svelte';
	import '#ui/tokens.css';
	import { createWobbleState } from '#ui/wobble.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived((form?.values ?? {}) as Record<string, string | string[] | undefined>);
	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);
	const text = (name: string) => {
		const value = values[name];
		return typeof value === 'string' ? value : '';
	};

	let sending = $state(false);
	let demoType = $state('');
	let stage = $state('');
	// the kit's Checkbox has no name or value, so these go in hidden inputs that send exactly
	// what the ticked boxes did: usedAi=on, and hackatime=<name> for each ticked project
	let usedAi = $state(false);
	// starts with the hackatime project picked on the project, so its not asked twice
	// svelte-ignore state_referenced_locally
	let hackatime = $state<string[]>(
		data.project.hackatimeProject ? [data.project.hackatimeProject] : []
	);
	$effect(() => {
		// after a failed send, the form comes back with what they picked
		if (form?.values) {
			demoType = text('demoType');
			stage = text('stage');
			usedAi = text('usedAi') === 'on';
			hackatime = Array.isArray(values.hackatime) ? [...values.hackatime] : [];
		}
	});
	function tick(name: string, on: boolean) {
		hackatime = on ? [...hackatime, name] : hackatime.filter((picked) => picked !== name);
	}

	// people with lots of hackatime projects get a search box. ticked ones stay in the list
	// so you can always see what you picked
	let projectSearch = $state('');
	const hackatimeProjects = $derived(data.hackatime?.projects ?? []);
	const shownProjects = $derived.by(() => {
		const query = projectSearch.trim().toLowerCase();
		if (!query) return hackatimeProjects;
		return hackatimeProjects.filter(
			(project) => hackatime.includes(project.name) || project.name.toLowerCase().includes(query)
		);
	});
	const pickedProjects = $derived(
		hackatimeProjects.filter((project) => hackatime.includes(project.name))
	);

	const rule = $derived(demoType in DEMO_TYPES ? DEMO_TYPES[demoType as DemoType].rule : '');
	const isSoftware = $derived(data.project.kind === 'software');
	// with kairos the list holds kairos and hackatime projects, so the words cant say hackatime
	const fromKairos = $derived(data.hackatime?.source === 'kairos');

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
	// the image picker wobbles when pressed, like the kit's buttons
	const pickWobble = createWobbleState(() => 'interact');

	const hackatimeHelp: Record<string, string> = $derived(
		fromKairos
			? {
					not_found:
						'we cant find you in kairos or hackatime. log in to hackatime.hackclub.com with slack, then come back.',
					private:
						'your hackatime stats are private. turn on public stats in hackatime settings, then reload this page.',
					unavailable:
						'kairos didnt answer. type your project name below, reviewers check the hours.',
					no_slack:
						'your hack club account isnt linked to slack yet, so we cant find your hours. type your project name below.'
				}
			: {
					not_found:
						'we cant find your hackatime. log in to hackatime.hackclub.com with slack, then come back.',
					private:
						'your hackatime stats are private. turn on public stats in hackatime settings, then reload this page.',
					unavailable:
						'hackatime didnt answer. type your project name below, reviewers check the hours.',
					no_slack:
						'your hack club account isnt linked to slack yet, so we cant find your hackatime. type your project name below.'
				}
	);

	// kairos answered, but without their hackatime time. what counts stays the same, this says why
	const gapHelp: Record<string, string> = $derived({
		private: fromKairos
			? 'kairos couldnt get your hackatime hours because your hackatime stats are private, so only kairos time shows. turn on public stats in hackatime settings, then reload this page.'
			: 'your hackatime stats are private. turn on public stats in hackatime settings, then reload this page.',
		unreachable: fromKairos
			? 'kairos couldnt get your hackatime hours because hackatime didnt answer, so only kairos time shows. reload this page in a bit.'
			: 'hackatime didnt answer. type your project name below, reviewers check the hours.',
		no_slack_id: fromKairos
			? 'kairos couldnt get your hackatime hours because the kairos account it found has no slack id, so only kairos time shows.'
			: 'we cant find your hackatime yet. link it from your projects page, or type your project name below.',
		unknown: fromKairos
			? 'kairos couldnt get your hackatime hours, so only kairos time shows.'
			: 'hackatime didnt answer. type your project name below, reviewers check the hours.'
	});
</script>

<svelte:head>
	<title>ship {data.project.name} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/projects/{data.project.id}">{data.project.name}</a></p>
		<h1>{data.isUpdate ? 'ship an update' : 'ship it'}</h1>
		<p class="lede">one page, top to bottom. a reviewer looks at it within 3 days.</p>
		{#if !data.shippingOpen}
			<div class="note">
				<Alert>shipping isnt open yet. we still have to set up screenshot uploads.</Alert>
			</div>
		{/if}
		{#if data.repo}
			<div class="note">
				<Alert variant="danger">
					{data.repo.message}.
					{#if data.repo.addLicenseUrl}
						<a href={data.repo.addLicenseUrl} target="_blank" rel="noreferrer">
							add one on github
						</a>: hit "choose a license template", pick one and commit it. gpl and agpl are
						encouraged.
					{:else}
						<a href="/projects/{data.project.id}">edit the project</a>
					{/if}
				</Alert>
			</div>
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
						<Alert>
							for a design review, reviewers look at your repo: the schematic, pcb, cad and bom.
						</Alert>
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
				<!-- a real file input, not the kit's FileInput: that one has no name, so the browser
					wouldnt send the files. this one sits see-through on top of its label and gets the
					clicks, drops and keys, and the label is drawn like the kit's outline button -->
				<label
					class="files"
					class:has-wobble={pickWobble.active}
					onpointerdown={pickWobble.onpointerdown}
				>
					{#if pickWobble.active}<Wobble radius={10} jitter={1} />{/if}
					<span>{previews.length > 0 ? 'pick different images' : 'pick images'}</span>
					<input
						type="file"
						name="screenshots"
						accept="image/png,image/jpeg,image/webp"
						multiple
						required
						onchange={showPreviews}
						onkeydown={(event) => {
							if (event.key === 'Enter' || event.key === ' ') pickWobble.onkeydown(false);
						}}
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
						we read your hours from {fromKairos ? 'kairos' : 'hackatime'}, you dont type them.
						{#if !fromKairos}ai coding counts for a third of its time.{/if}
						{#if data.since}only hours since {formatDate(data.since)} count.{/if}
					</p>
					{#if data.hackatime.state === 'ok' && data.hackatime.gap}
						<Alert variant="accent">{gapHelp[data.hackatime.gap]}</Alert>
					{/if}
					{#if data.hackatime.state === 'ok' && data.hackatime.projects.length > 0}
						<fieldset
							class="hackatime"
							aria-describedby={errors.hackatime ? 'hackatime-error' : undefined}
						>
							<legend>
								{fromKairos ? 'which projects are this?' : 'which hackatime projects are this?'}
							</legend>
							{#if fromKairos}
								<p class="hint">
									if kairos and hackatime list the same project under two names, like owner/app and
									app, tick both.
								</p>
							{/if}
							{#if hackatimeProjects.length > 6}
								<!-- a text box, not type=search, so theres only the kit's clear button -->
								<Input
									role="searchbox"
									enterkeyhint="search"
									bind:value={projectSearch}
									aria-label={fromKairos ? 'find a project' : 'find a hackatime project'}
									placeholder="find a project"
									clearable
									onkeydown={(event: KeyboardEvent) => {
										// enter in here shouldnt send the whole ship form
										if (event.key === 'Enter') event.preventDefault();
									}}
								/>
							{/if}
							{#each shownProjects as project (project.name)}
								<Checkbox
									bind:checked={
										() => hackatime.includes(project.name), (on) => tick(project.name, on)
									}
									label={project.name}
									description="{formatAmount(project.hours)} h"
									wobble="interact"
								/>
							{/each}
							{#if shownProjects.length === 0}
								<p class="hint">no project matches that</p>
							{/if}
						</fieldset>
						<!-- outside the list, so a ticked project still gets sent while the search hides it -->
						{#each pickedProjects as project (project.name)}
							<input type="hidden" name="hackatime" value={project.name} />
						{/each}
					{:else}
						<Alert>
							{data.hackatime.state === 'ok'
								? `${fromKairos ? 'kairos' : 'hackatime'} has no hours for you yet. type your project name below.`
								: hackatimeHelp[data.hackatime.state]}
						</Alert>
						<Field
							name="hackatimeTyped"
							label={fromKairos ? 'your project name' : 'your hackatime project name'}
							hint={fromKairos
								? 'as kairos or hackatime calls it. if theres more than one, put commas between them'
								: 'if theres more than one, put commas between them'}
							value={text('hackatimeTyped')}
							error={errors.hackatime}
							maxlength={500}
						/>
					{/if}
					{#if errors.hackatime && data.hackatime.state === 'ok' && data.hackatime.projects.length > 0}
						<p class="error" id="hackatime-error" role="alert">{errors.hackatime}</p>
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
							label="what your bom costs with shipping and tax, in $"
							hint="you can turn rolls into parts money up to this (docs section 6). customs and import fees arent covered"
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
				<Checkbox
					bind:checked={usedAi}
					label="i used ai for some of it"
					description={isSoftware
						? 'thats fine for software if you say what for (docs section 2).'
						: 'hardware design has to be your own work (docs section 2).'}
					wobble="interact"
				/>
				{#if usedAi}
					<input type="hidden" name="usedAi" value="on" />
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
					<Alert variant="danger">
						{errors.repo}.
						{#if form?.addLicenseUrl}
							<a href={form.addLicenseUrl} target="_blank" rel="noreferrer">add one on github</a>,
							then ship again. github can take a minute to notice a new license.
						{:else}
							<a href="/projects/{data.project.id}">edit the project</a>
						{/if}
					</Alert>
				{:else if Object.keys(errors).length > 0}
					<Alert variant="danger">a few things need fixing, theyre marked above.</Alert>
				{/if}
				<div class="actions">
					<Button type="submit" variant="primary" wobble="interact" loading={sending}>
						{sending ? 'shipping...' : 'ship it'}
					</Button>
					<Button
						variant="outline"
						wobble="interact"
						onclick={() => void goto(`/projects/${data.project.id}`)}
					>
						cancel
					</Button>
				</div>
			</div>
		</form>
	{/if}
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	.note {
		margin-top: 16px;
	}

	section,
	.send {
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
		--fill: var(--ui-accent, var(--color-blush));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-accent-ink, var(--color-ink));
		--line: 3px;
		display: inline-grid;
		place-items: center;
		width: 48px;
		height: 48px;
		flex: none;
		font-size: 1.5rem;
	}

	.hint {
		color: var(--ui-muted);
	}

	/* drawn like the kit's outline button, which cant hold a file input */
	.files {
		position: relative;
		isolation: isolate;
		--fill: transparent;
		--wobble-stroke: var(--ui-border);
		--line: var(--ui-border-width);
		--wobble-inset: calc(-0.5 * var(--ui-border-width));
		display: inline-flex;
		align-items: center;
		justify-self: start;
		height: 42px;
		padding: 0 18px;
		background: var(--fill);
		background-clip: padding-box;
		border: var(--ui-border-width) solid var(--wobble-stroke);
		border-radius: var(--ui-radius);
		font-size: 1rem;
		cursor: pointer;
	}

	.files:hover {
		--fill: var(--ui-surface-muted);
	}

	.files.has-wobble {
		background: transparent;
		border-color: transparent;
	}

	.files input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	.files:has(input:focus-visible) {
		outline: 2px dashed var(--ui-ring);
		outline-offset: 3px;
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
		border: var(--ui-border-width) solid var(--ui-border);
		border-radius: var(--ui-radius-sm);
		background: var(--ui-surface-muted);
	}

	fieldset {
		display: grid;
		gap: 10px;
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	/* 16px and no fake bold, like the field labels */
	legend {
		font-size: 1rem;
		margin-bottom: 8px;
	}

	/* long hackatime project names wrap instead of running off the page */
	.hackatime {
		overflow-wrap: anywhere;
	}

	/* like the kit's own field errors */
	.error {
		font-size: 1rem;
		color: var(--ui-danger);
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
