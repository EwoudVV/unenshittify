<script lang="ts">
	import { enhance } from '$app/forms';
	import Choices from '#lib/components/Choices.svelte';
	import Field from '#lib/components/Field.svelte';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	let sending = $state(false);
	const values = $derived((form?.values ?? {}) as Record<string, string>);
	const errors = $derived((form?.errors ?? {}) as Record<string, string | undefined>);
</script>

<svelte:head>
	<title>add a project · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<h1>add a project</h1>
	<p class="lede">you can ship it once its ready. this is just what it is.</p>
</div>

<form
	method="POST"
	class="part"
	use:enhance={() => {
		sending = true;
		return async ({ update }) => {
			await update({ reset: false });
			sending = false;
		};
	}}
>
	{#if Object.keys(errors).length > 0}
		<p class="problem" role="alert">a few things need fixing, theyre marked below.</p>
	{/if}

	<Field
		name="name"
		label="whats it called?"
		value={values.name}
		error={errors.name}
		required
		maxlength={80}
	/>

	<Choices
		name="kind"
		legend="software or hardware?"
		value={values.kind ?? ''}
		error={errors.kind}
		options={[
			{ value: 'software', label: 'software', hint: 'an app, site, extension, tool or firmware' },
			{ value: 'hardware', label: 'hardware', hint: 'a device you design and build' }
		]}
	/>

	<Field
		name="replacesWhat"
		label="what does it replace?"
		hint="the thing that got worse, like youtube or an hp printer"
		value={values.replacesWhat}
		error={errors.replacesWhat}
		required
		maxlength={80}
	/>

	<Field
		name="whatGotWorse"
		label="what got worse?"
		hint="what they changed, on purpose, that made it worse"
		value={values.whatGotWorse}
		error={errors.whatGotWorse}
		multiline
		rows={3}
		required
		maxlength={500}
	/>

	<Field
		name="gotWorseLink"
		label="a link about it"
		hint="an article or changelog that shows it happened"
		type="url"
		inputmode="url"
		placeholder="https://"
		value={values.gotWorseLink}
		error={errors.gotWorseLink}
		required
		maxlength={500}
	/>

	<Field
		name="repoUrl"
		label="your repo"
		hint="public, with an open source license. we check github repos right away"
		type="url"
		inputmode="url"
		placeholder="https://github.com/you/your-project"
		value={values.repoUrl}
		error={errors.repoUrl}
		required
		maxlength={300}
	/>

	<Field
		name="description"
		label="what does it do?"
		hint="a sentence or two"
		value={values.description}
		error={errors.description}
		multiline
		rows={3}
		required
		maxlength={500}
	/>

	<div class="actions">
		<PaperButton disabled={sending}>{sending ? 'adding...' : 'add project'}</PaperButton>
		<PaperButton href="/projects" quiet>cancel</PaperButton>
	</div>
</form>

<style>
	form {
		display: grid;
		gap: 28px;
	}

	.problem {
		background: var(--color-blush);
		justify-self: start;
		padding: 2px 8px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
</style>
