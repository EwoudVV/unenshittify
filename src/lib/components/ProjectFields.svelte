<!--
	the questions about a project, for adding one and for editing it. only the name and
	software or hardware are needed to start: the rest is needed before it can ship
-->
<script lang="ts">
	import Badge from '#ui/Badge.svelte';
	import Select from '#ui/Select.svelte';
	import Separator from '#ui/Separator.svelte';
	import { formatDuration } from '#lib/time.ts';
	import Choices from './Choices.svelte';
	import Field from './Field.svelte';

	/** why the hackatime list is empty, when it is. mirrors HackatimeProjectsState on the server */
	type HackatimeState = 'ok' | 'not_linked' | 'not_found' | 'private' | 'unavailable';

	interface Props {
		values: Record<string, string | null | undefined>;
		errors: Record<string, string | undefined>;
		/** software or hardware cant change once a project has ships */
		kindLocked?: boolean;
		/** hackatime projects, with their tracked time, to pick from. only asked for software */
		hackatimeProjects?: { name: string; seconds: number }[];
		hackatimeState?: HackatimeState;
		/** whether the site can link hackatime accounts yet */
		hackatimeLinkOpen?: boolean;
	}

	let {
		values,
		errors,
		kindLocked = false,
		hackatimeProjects = [],
		hackatimeState = 'ok',
		hackatimeLinkOpen = false
	}: Props = $props();
	const text = (name: string) => values[name] ?? '';

	const hackatimeOptions = $derived(
		hackatimeProjects.map((project) => ({
			value: project.name,
			label: `${project.name} · ${formatDuration(project.seconds)}`
		}))
	);

	// software asks which hackatime project it is. the picker only shows for software
	let kind = $state(text('kind'));
	let hackatimeProject = $state(text('hackatimeProject'));

	const hackatimeProblem = $derived(
		hackatimeState === 'not_linked'
			? hackatimeLinkOpen
				? 'we find your hackatime through slack or a linked hackatime account, and you have neither yet.'
				: 'we find your hackatime through slack, and your account doesnt have slack yet.'
			: hackatimeState === 'not_found'
				? 'we cant find your hackatime. log in to hackatime.hackclub.com, then reload.'
				: hackatimeState === 'private'
					? 'your hackatime stats are private. turn on public stats in hackatime settings, then reload.'
					: hackatimeState === 'unavailable'
						? 'hackatime didnt answer. reload the page to try again.'
						: 'hackatime has no projects for you yet.'
	);
</script>

<Field
	name="name"
	label="whats it called?"
	value={text('name')}
	error={errors.name}
	required
	maxlength={80}
/>

{#if kindLocked}
	<input type="hidden" name="kind" value={text('kind')} />
	<p class="locked">
		its <Badge variant="outline" size="sm">{text('kind')}</Badge>. that cant change once its
		shipped.
	</p>
{:else}
	<Choices
		name="kind"
		legend="software or hardware?"
		bind:value={kind}
		error={errors.kind}
		options={[
			{ value: 'software', label: 'software', hint: 'an app, site, extension, tool or firmware' },
			{ value: 'hardware', label: 'hardware', hint: 'a device you design and build' }
		]}
	/>
{/if}

{#if kind === 'software'}
	<div class="hackatime">
		{#if hackatimeProjects.length > 0}
			<Select
				id="field-hackatimeProject"
				label="which hackatime project is this?"
				hint="needed to ship: we read your hours from it"
				placeholder="pick your hackatime project"
				options={hackatimeOptions}
				bind:value={hackatimeProject}
				error={errors.hackatimeProject}
				wobble="interact"
			/>
		{:else}
			<p class="hackatime-problem">
				{hackatimeProblem}
				{#if hackatimeState === 'not_linked'}
					<a href={hackatimeLinkOpen ? '/projects' : '/account'}>
						{hackatimeLinkOpen ? 'link it on your projects page' : 'check your account'}
					</a>
				{/if}
			</p>
		{/if}
		<!-- the kit's Select has no name, so a hidden input sends the pick -->
		<input type="hidden" name="hackatimeProject" value={hackatimeProject} />
	</div>
{/if}

<div class="later">
	<Separator decorative />
	<p>the rest can wait. you need it before you ship.</p>
</div>

<Field
	name="replacesWhat"
	later="needed to ship"
	label="what does it replace?"
	hint="the thing that got worse, like youtube or an hp printer"
	value={text('replacesWhat')}
	error={errors.replacesWhat}
	maxlength={80}
/>

<Field
	name="whatGotWorse"
	later="needed to ship"
	label="what got worse?"
	hint="what they changed, on purpose, that made it worse"
	value={text('whatGotWorse')}
	error={errors.whatGotWorse}
	multiline
	rows={3}
	maxlength={500}
/>

<Field
	name="gotWorseLink"
	later="needed to ship"
	label="a link about it"
	hint="an article or changelog that shows it happened"
	type="url"
	inputmode="url"
	placeholder="https://"
	value={text('gotWorseLink')}
	error={errors.gotWorseLink}
	maxlength={500}
/>

<Field
	name="repoUrl"
	later="needed to ship"
	label="your repo"
	hint="it has to be public, with an open source license, by the time you ship"
	type="url"
	inputmode="url"
	placeholder="https://github.com/you/your-project"
	value={text('repoUrl')}
	error={errors.repoUrl}
	maxlength={300}
/>

<Field
	name="demoUrl"
	label="a demo link"
	hint="somewhere people can try it, if theres one yet. the ship form starts with it"
	type="url"
	inputmode="url"
	placeholder="https://"
	value={text('demoUrl')}
	error={errors.demoUrl}
	maxlength={500}
/>

<Field
	name="description"
	later="needed to ship"
	label="what does it do?"
	hint="a sentence or two"
	value={text('description')}
	error={errors.description}
	multiline
	rows={3}
	maxlength={500}
/>

<style>
	.locked,
	.later p,
	.hackatime-problem {
		color: var(--ui-muted, #6b4718);
	}

	.later {
		display: grid;
		gap: 16px;
	}

	.later p {
		font-family: var(--ui-font-heading, var(--font-heading));
	}

	.hackatime {
		display: grid;
		gap: 6px;
	}

	.hackatime-problem {
		font-family: var(--ui-font-heading, var(--font-heading));
	}
</style>
