<!--
	the email box and the rsvp button. it works without javascript too:
	then the browser posts the form and the page comes back with the answer.
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import Wobble from './Wobble.svelte';

	const CHANNEL = 'https://hackclub.slack.com/archives/C0CLFFLE84B';

	interface Props {
		/** which form on the page this is, so the answer shows up under the right one */
		where: 'top' | 'bottom';
		/** what the server answered: the page's `form` prop */
		answer?: {
			where: string;
			ok?: boolean;
			email?: string;
			problem?: 'email' | 'slow' | 'broken';
		} | null;
	}
	let { where, answer }: Props = $props();

	const id = $derived(`email-${where}`);
	const mine = $derived(answer?.where === where ? answer : null);
	let sending = $state(false);
	// the request never reached the server (wifi dropped, server down)
	let unreachable = $state(false);
</script>

<form
	method="POST"
	action={where === 'bottom' ? '#in' : undefined}
	use:enhance={() => {
		sending = true;
		return async ({ result, update }) => {
			// without this, sveltekit would swap the whole page for an error page
			unreachable = result.type === 'error';
			if (!unreachable) await update();
			sending = false;
		};
	}}
>
	<input type="hidden" name="where" value={where} />
	<label class="sr-only" for={id}>your email</label>
	<div class="row">
		<span class="field">
			<Wobble radius={12} />
			<input
				{id}
				name="email"
				type="email"
				required
				maxlength="254"
				autocomplete="email"
				placeholder="your email"
				value={mine?.email ?? ''}
				aria-invalid={mine?.problem === 'email' || undefined}
				aria-describedby="{id}-note"
			/>
		</span>
		<button disabled={sending}>
			<Wobble radius={12} />
			{sending ? '...' : 'rsvp'}
		</button>
	</div>

	<!-- bots fill in every field. people never see this one.
		the name means nothing on purpose, so browsers don't autofill it for real people -->
	<div class="trap" aria-hidden="true">
		<label>leave this empty <input name="leave_empty" tabindex="-1" autocomplete="off" /></label>
	</div>

	<p class="note" id="{id}-note" aria-live="polite">
		{#if unreachable}
			couldn't reach the server. check your internet and try again?
		{:else if mine?.ok}
			you're on the list! look for <a href={CHANNEL}>#unenshittify</a> in slack. not on the
			<a href="https://hackclub.com/slack">hack club slack</a> yet? join with this email and you'll be
			added.
		{:else if mine?.problem === 'email'}
			that doesn't look like an email. try again?
		{:else if mine?.problem === 'slow'}
			too many tries. wait a few minutes, then try again.
		{:else if mine?.problem === 'broken'}
			something broke on our end. try again in a bit?
		{:else}
			you will be added to #unenshittify on the hack club slack.
		{/if}
	</p>
</form>

<style>
	.row {
		display: flex;
		gap: 12px;
	}

	.field {
		position: relative;
		isolation: isolate;
		flex: 1;
		min-width: 0;
		--fill: var(--color-perf);
	}

	.field:focus-within {
		--fill: #fff;
	}

	input {
		width: 100%;
		height: 48px;
		padding: 0 16px;
		border: 0;
		background: none;
		/* 16px or more, or phones zoom in when you tap the box */
		font-size: 1rem;
	}

	input::placeholder {
		color: var(--color-eyes);
		opacity: 1;
	}

	input:focus-visible {
		outline-offset: 6px;
	}

	button {
		position: relative;
		isolation: isolate;
		--fill: var(--color-blush);
		height: 48px;
		min-width: 96px;
		padding: 0 20px;
		font-family: var(--font-heading);
		font-size: 1rem;
		cursor: pointer;
	}

	button:hover {
		--fill: color-mix(in srgb, var(--color-blush), var(--color-ink) 12%);
	}

	button:active {
		translate: 0 2px;
	}

	button:disabled {
		cursor: progress;
	}

	.note {
		margin-top: 12px;
		color: var(--color-eyes);
	}

	.trap {
		position: absolute;
		left: -10000px;
		width: 1px;
		height: 1px;
		overflow: hidden;
	}
</style>
