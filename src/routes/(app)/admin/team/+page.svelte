<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import Field from '#lib/components/Field.svelte';
	import PaperButton from '#lib/components/PaperButton.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// what each role can do (docs/submissions.md, who can do what)
	const ROLES = [
		{ value: 'support', hint: 'helps in #unenshittify-help and does the quick check' },
		{ value: 'reviewer', hint: 'quick check and real reviews' },
		{ value: 'fraud', hint: 'quick check, and hides fraud or test projects' },
		{ value: 'fulfillment', hint: 'sends parts money and shop orders, can see addresses' },
		{ value: 'log', hint: 'sees everything staff did' },
		{ value: 'team', hint: 'adds people and changes roles, but only hands out roles they have' },
		{ value: 'admin', hint: 'everything, and the only ones who can hand out admin' }
	] as const;

	// the boxes this person can tick. admins get all of them
	const canGrant = (role: string) => (data.grantable as readonly string[]).includes(role);
	const addRoles = $derived(ROLES.filter((role) => canGrant(role.value)));

	// which form is sending, like 'roles U0123ABCDE', so only its button waits
	let sending = $state('');

	function sendAs(key: string, reset = false): SubmitFunction {
		return () => {
			sending = key;
			return async ({ update }) => {
				// rows keep their ticks if something needs fixing. the add form empties once it worked
				await update({ reset });
				sending = '';
			};
		};
	}

	const added = $derived(form?.action === 'add' && !form.errors ? form.slackId : null);
	const removed = $derived(form?.action === 'remove' && !form.errors ? form.slackId : null);
	// their name, kept from before they left the list, so the note doesnt show a slack id
	let removedName = $state('');
	function removeAs(key: string, name: string): SubmitFunction {
		const send = sendAs(key);
		return (input) => {
			removedName = name;
			return send(input);
		};
	}
	const addValues = $derived(
		form?.action === 'add' && form.values ? form.values : { slackId: '', roles: [] as string[] }
	);
	const addErrors = $derived(form?.action === 'add' ? (form.errors ?? {}) : {});
</script>

<svelte:head>
	<title>team · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	<p class="back"><a href="/admin">admin</a></p>
	<h1>team</h1>
	<p class="lede">who has which role. a change counts from their next page load.</p>
	<dl class="key">
		{#each ROLES as role (role.value)}
			<dt>{role.value}</dt>
			<dd id="role-{role.value}">{role.hint}</dd>
		{/each}
	</dl>
</div>

<hr class="perf" />
<section class="part">
	<h2>the team <span class="count">{data.members.length}</span></h2>
	{#if removed}
		<p class="done" role="status">removed {removedName || removed} from the team</p>
	{/if}
	<ul class="members">
		{#each data.members as member (member.slackId)}
			{@const you = member.slackId === data.me}
			{@const label = member.name ?? member.slackId}
			{@const rolesKey = `roles ${member.slackId}`}
			{@const removeKey = `remove ${member.slackId}`}
			{@const mine = form?.action !== 'add' && form?.slackId === member.slackId ? form : null}
			{@const problem = mine?.errors?.roles ?? mine?.errors?.slackId}
			<li>
				<div class="who">
					{#if member.avatar}
						<img class="avatar" src={member.avatar} alt="" width="32" height="32" />
					{/if}
					<p>
						<span class="name">{label}</span>
						{#if member.name}<span class="id">{member.slackId}</span>{/if}
						{#if you}<span class="tag">you</span>{/if}
					</p>
					{#if member.removable}
						<!-- two steps, like deleting a project: open it, then say yes -->
						<details class="remove">
							<summary>remove<span class="sr-only"> {label}</span></summary>
							<form method="POST" action="?/remove" use:enhance={removeAs(removeKey, label)}>
								<input type="hidden" name="slackId" value={member.slackId} />
								<PaperButton quiet disabled={sending === removeKey}>
									{sending === removeKey ? 'removing...' : `yes, remove ${label}`}
								</PaperButton>
							</form>
						</details>
					{/if}
				</div>
				<form class="roles" method="POST" action="?/roles" use:enhance={sendAs(rolesKey)}>
					<input type="hidden" name="slackId" value={member.slackId} />
					<fieldset aria-label="roles for {label}">
						{#each ROLES as role (role.value)}
							<label class="check">
								<input
									type="checkbox"
									name="roles"
									value={role.value}
									checked={member.roles.includes(role.value)}
									disabled={Boolean(member.locked) || !canGrant(role.value)}
									aria-describedby="role-{role.value}"
								/>
								<span>{role.value}</span>
							</label>
						{/each}
					</fieldset>
					{#if !member.locked}
						<PaperButton disabled={sending === rolesKey}>
							{sending === rolesKey ? 'saving...' : 'save'}
							<span class="sr-only">roles for {label}</span>
						</PaperButton>
					{/if}
				</form>
				{#if member.locked}
					<p class="locked">{member.locked}</p>
				{/if}
				{#if problem}
					<p class="error" role="alert">{problem}</p>
				{:else if mine?.action === 'roles'}
					<p class="done" role="status">saved</p>
				{/if}
			</li>
		{/each}
	</ul>
</section>

<hr class="perf" />
<form class="part add" method="POST" action="?/add" use:enhance={sendAs('add', true)}>
	<h2>add someone</h2>
	<Field
		name="slackId"
		label="their slack id"
		hint="on their slack profile: the three dots, then copy member id"
		placeholder="U0123ABCDE"
		value={addValues.slackId}
		error={addErrors.slackId}
		required
		maxlength={40}
		autocomplete="off"
	/>
	<fieldset aria-describedby={addErrors.roles ? 'add-roles-error' : undefined}>
		<legend>their roles</legend>
		{#each addRoles as role (role.value)}
			<label class="check">
				<input
					type="checkbox"
					name="roles"
					value={role.value}
					checked={addValues.roles.includes(role.value)}
				/>
				<span class="role">{role.value}</span>
				<span class="hint">{role.hint}</span>
			</label>
		{/each}
		{#if addErrors.roles}
			<p class="error" id="add-roles-error">{addErrors.roles}</p>
		{/if}
	</fieldset>
	<div class="actions">
		<PaperButton disabled={sending === 'add'}>
			{sending === 'add' ? 'adding...' : 'add'}
		</PaperButton>
		{#if added}
			<p class="done" role="status">added {added}</p>
		{/if}
	</div>
</form>

<style>
	.back {
		margin-bottom: 8px;
	}

	/* what each role can do, once up here, so the rows below stay small */
	.key {
		display: grid;
		gap: 2px;
		margin-top: 32px;
	}

	.key dt {
		font-family: var(--font-heading);
	}

	.key dd {
		color: var(--color-eyes);
		margin-bottom: 10px;
	}

	.remove {
		position: relative;
	}

	.remove summary {
		cursor: pointer;
		list-style: none;
		font-family: var(--font-heading);
		color: var(--color-eyes);
		text-decoration: underline 2px;
		text-underline-offset: 3px;
	}

	.remove summary::-webkit-details-marker {
		display: none;
	}

	.remove[open] summary {
		margin-bottom: 8px;
	}

	/* why someone cant change this row, instead of a save button */
	.locked {
		color: var(--color-eyes);
	}

	h2 {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 2rem;
	}

	.count {
		font-size: 1rem;
		background: var(--color-perf);
		padding: 0 8px;
	}

	.members {
		list-style: none;
		padding: 0;
		margin-top: 8px;
	}

	.members li {
		display: grid;
		gap: 12px;
		padding: 20px 0;
	}

	.members li + li {
		border-top: 2px solid var(--color-perf);
	}

	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 16px;
	}

	.who p {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 12px;
		/* takes the room next to remove, so a long slack name wraps there instead of pushing it down */
		flex: 1 1 12rem;
		min-width: 0;
	}

	.name {
		font-family: var(--font-heading);
		font-size: 1.25rem;
		overflow-wrap: anywhere;
	}

	.id {
		color: var(--color-eyes);
	}

	/* their slack picture, in the same ink outline as everything else. its own column, so a long
	   name wraps next to it instead of under it */
	.avatar {
		flex: none;
		width: 32px;
		height: 32px;
		border: 2px solid var(--color-ink);
		border-radius: 8px;
		background: var(--color-perf);
	}

	.tag {
		font-family: var(--font-heading);
		background: var(--color-blush);
		padding: 0 6px;
	}

	.roles {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 12px 24px;
	}

	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	.roles fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 20px;
		/* the boxes wrap in here, so save stays on the right instead of dropping under them */
		flex: 1 1 18rem;
		min-width: 0;
	}

	.check {
		display: flex;
		align-items: baseline;
		gap: 8px;
		cursor: pointer;
	}

	.check input {
		width: 20px;
		height: 20px;
		accent-color: var(--color-ink);
		translate: 0 3px;
		flex: none;
	}

	/* roles this person cant hand out, or a row they cant change */
	.check:has(input:disabled) {
		cursor: default;
		opacity: 0.5;
	}

	.add {
		display: grid;
		gap: 28px;
	}

	.add fieldset {
		display: grid;
		gap: 12px;
	}

	legend {
		font-family: var(--font-heading);
		margin-bottom: 8px;
	}

	/* the box, then the role, with what it can do under it */
	.add .check {
		display: grid;
		grid-template-columns: 20px 1fr;
		gap: 0 12px;
	}

	.role {
		font-family: var(--font-heading);
	}

	.hint {
		grid-column: 2;
		font-size: 0.875rem;
		color: var(--color-eyes);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px;
	}

	.error,
	.done {
		width: fit-content;
		padding: 0 6px;
		background: var(--color-blush);
	}

	.error {
		color: var(--color-eyes);
	}

	h2 + .done {
		margin-top: 16px;
	}

	@media (min-width: 640px) {
		.key {
			grid-template-columns: max-content 1fr;
			gap: 6px 24px;
		}

		.key dd {
			margin-bottom: 0;
		}
	}
</style>
