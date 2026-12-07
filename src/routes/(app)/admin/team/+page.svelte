<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import type { Attachment } from 'svelte/attachments';
	import Field from '#lib/components/Field.svelte';
	import Alert from '#ui/Alert.svelte';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import Checkbox from '#ui/Checkbox.svelte';
	import '#ui/tokens.css';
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

	// the kit checkbox has no name, so it cant send itself. every ticked box that isnt greyed out
	// sends a hidden roles field instead, the same fields plain checkboxes sent.
	// a box shows what the server has until someone ticks it. like a plain checkbox, the tick stays
	// until the server says something new about that box. by slack id for a row, 'add' for the add form
	let ticks = $state<Record<string, Record<string, { on: boolean; saved: boolean }>>>({});

	function ticked(key: string, role: string, roles: readonly string[]): boolean {
		const mine = ticks[key]?.[role];
		const saved = roles.includes(role);
		return mine && mine.saved === saved ? mine.on : saved;
	}

	function tick(key: string, role: string, roles: readonly string[], on: boolean) {
		ticks[key] = { ...ticks[key], [role]: { on, saved: roles.includes(role) } };
	}

	// after each answer, drop the ticks the server made old, and the rows of people who left
	function forgetOldTicks() {
		const now = new Map<string, readonly string[]>([['add', addValues.roles]]);
		for (const member of data.members) now.set(member.slackId, member.roles);
		for (const [key, mine] of Object.entries(ticks)) {
			const roles = now.get(key);
			if (!roles) {
				delete ticks[key];
				continue;
			}
			for (const role in mine) {
				if (mine[role].saved !== roles.includes(role)) delete mine[role];
			}
		}
	}

	// the kit checkbox cant take aria-describedby yet, so this points a row box at its line in the
	// key, the same way the kit tooltip points at what it wraps
	const describedBy =
		(id: string): Attachment<HTMLElement> =>
		(node) => {
			node.querySelector('input[type="checkbox"]')?.setAttribute('aria-describedby', id);
		};

	// which form is sending, like 'roles U0123ABCDE', so only its button waits
	let sending = $state('');

	function sendAs(key: string, reset = false): SubmitFunction {
		return () => {
			sending = key;
			return async ({ update }) => {
				// rows keep their ticks if something needs fixing. the add form empties once it worked
				await update({ reset });
				forgetOldTicks();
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

<div class="ui-theme">
	<div class="part">
		<p class="back"><a href="/admin">admin</a></p>
		<h1>team</h1>
		<p class="lede">who has which role. a change counts from their next page load.</p>
		<!-- what each role can do, once up here, so the rows below stay small -->
		<div class="key">
			<Card paper seed={523} padding="md" wobble="always">
				<dl>
					{#each ROLES as role (role.value)}
						<dt><Badge size="sm">{role.value}</Badge></dt>
						<dd id="role-{role.value}">{role.hint}</dd>
					{/each}
				</dl>
			</Card>
		</div>
	</div>

	<hr class="perf" />
	<section class="part">
		<h2>the team <Badge>{data.members.length}</Badge></h2>
		{#if removed}
			<div class="note">
				<Alert variant="success">removed {removedName || removed} from the team</Alert>
			</div>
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
					<Card padding="md">
						<div class="member">
							<div class="who">
								<!-- their slack picture, or their initials. the name right next to it says who -->
								<span class="face" aria-hidden="true">
									<Avatar
										src={member.avatar ?? undefined}
										name={label}
										icon={member.name ? undefined : 'user'}
										size="sm"
									/>
								</span>
								<p>
									<span class="name">{label}</span>
									{#if member.name}<span class="id">{member.slackId}</span>{/if}
									{#if you}<Badge size="sm" variant="accent">you</Badge>{/if}
								</p>
								{#if member.removable}
									<!-- two steps, like deleting a project: open it, then say yes -->
									<details class="remove">
										<summary>remove <span class="sr-only">{label}</span></summary>
										<form method="POST" action="?/remove" use:enhance={removeAs(removeKey, label)}>
											<input type="hidden" name="slackId" value={member.slackId} />
											<Button
												type="submit"
												variant="danger"
												size="sm"
												wobble="interact"
												disabled={sending === removeKey}
											>
												{sending === removeKey ? 'removing...' : `yes, remove ${label}`}
											</Button>
										</form>
									</details>
								{/if}
							</div>
							<form class="roles" method="POST" action="?/roles" use:enhance={sendAs(rolesKey)}>
								<input type="hidden" name="slackId" value={member.slackId} />
								<fieldset aria-label="roles for {label}">
									{#each ROLES as role (role.value)}
										{@const off = Boolean(member.locked) || !canGrant(role.value)}
										{@const on = ticked(member.slackId, role.value, member.roles)}
										<div class="box" {@attach describedBy(`role-${role.value}`)}>
											<Checkbox
												label={role.value}
												disabled={off}
												bind:checked={
													() => on, (now) => tick(member.slackId, role.value, member.roles, now)
												}
											/>
											<!-- a greyed out box never sends, like a disabled checkbox. the server keeps those roles -->
											{#if on && !off}<input type="hidden" name="roles" value={role.value} />{/if}
										</div>
									{/each}
									{#if !member.locked}
										<!-- the last cell of the grid, so save stays on a line with the boxes -->
										<div class="save">
											<Button
												type="submit"
												variant="primary"
												wobble="interact"
												disabled={sending === rolesKey}
											>
												{sending === rolesKey ? 'saving...' : 'save'}
												<span class="sr-only">roles for {label}</span>
											</Button>
										</div>
									{/if}
								</fieldset>
							</form>
							{#if member.locked}
								<!-- why someone cant change this row, instead of a save button -->
								<p class="locked">{member.locked}</p>
							{/if}
							{#if problem}
								<div class="note"><Alert variant="danger">{problem}</Alert></div>
							{:else if mine?.action === 'roles'}
								<div class="note"><Alert variant="success">saved</Alert></div>
							{/if}
						</div>
					</Card>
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
				{@const on = ticked('add', role.value, addValues.roles)}
				<Checkbox
					label={role.value}
					description={role.hint}
					bind:checked={() => on, (now) => tick('add', role.value, addValues.roles, now)}
				/>
				{#if on}<input type="hidden" name="roles" value={role.value} />{/if}
			{/each}
			{#if addErrors.roles}
				<div class="note" id="add-roles-error">
					<Alert variant="danger">{addErrors.roles}</Alert>
				</div>
			{/if}
		</fieldset>
		<div class="actions">
			<Button type="submit" variant="primary" wobble="interact" disabled={sending === 'add'}>
				{sending === 'add' ? 'adding...' : 'add'}
			</Button>
			{#if added}
				<div class="note"><Alert variant="success">added {added}</Alert></div>
			{/if}
		</div>
	</form>
</div>

<style>
	.back {
		margin-bottom: 8px;
	}

	.key {
		margin-top: 32px;
	}

	.key dl {
		display: grid;
		gap: 4px;
	}

	.key dd {
		color: var(--ui-muted);
		margin-bottom: 10px;
	}

	h2 {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 2rem;
	}

	/* a short notice, as wide as what it says */
	.note {
		width: fit-content;
		max-width: 100%;
	}

	h2 + .note {
		margin-top: 16px;
	}

	.members {
		display: grid;
		gap: 16px;
		margin-top: 16px;
		padding: 0;
		list-style: none;
	}

	/* each row lays itself out by its own width, so it fits the narrow sheet and the wide one */
	.members li {
		container-type: inline-size;
	}

	.member {
		display: grid;
		gap: 14px;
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

	/* its own column, so a long name wraps next to the picture instead of under it */
	.face {
		display: flex;
		flex: none;
	}

	.name {
		font-family: var(--ui-font-heading);
		font-size: 1.25rem;
		overflow-wrap: anywhere;
	}

	.id {
		color: var(--ui-muted);
	}

	/* on the right, also when a long name pushes it onto its own line */
	.remove {
		display: grid;
		justify-items: end;
		margin-left: auto;
	}

	.remove summary {
		cursor: pointer;
		list-style: none;
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
		text-decoration: underline 2px;
		text-underline-offset: 3px;
	}

	.remove summary::-webkit-details-marker {
		display: none;
	}

	.remove[open] summary {
		margin-bottom: 8px;
	}

	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	/* the boxes in a grid, so every role sits in the same spot on every row. save takes the last
	   cell, so it stays on a line with the boxes instead of dropping under them */
	.roles fieldset {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: center;
		gap: 10px 12px;
	}

	.save {
		grid-column: -2 / -1;
		justify-self: end;
	}

	/* why someone cant change this row, instead of a save button */
	.locked {
		color: var(--ui-muted);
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
		font-family: var(--ui-font-heading);
		margin-bottom: 8px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px;
	}

	@container (min-width: 17rem) {
		.roles fieldset {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@container (min-width: 26rem) {
		.roles fieldset {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@container (min-width: 33rem) {
		.roles fieldset {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	@media (min-width: 640px) {
		.key dl {
			grid-template-columns: max-content 1fr;
			align-items: baseline;
			gap: 6px 24px;
		}

		.key dd {
			margin-bottom: 0;
		}
	}
</style>
