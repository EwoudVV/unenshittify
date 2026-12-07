<script lang="ts">
	import PaperButton from '#lib/components/PaperButton.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const loginErrors = {
		cancelled: 'the login got cancelled on hack clubs page.',
		expired: 'that login took too long or came from an old link. try again.',
		failed: 'something went wrong talking to hack club. try again in a bit.'
	};

	// what hack club auth says about their id check, in plain words
	const canShip = $derived.by(() => {
		const user = data.user;
		if (!user) return null;
		if (user.yswsEligible) return { yes: true, text: 'yes, hack club verified your id.' };
		switch (user.verificationStatus) {
			case 'pending':
				return { yes: false, text: 'not yet, hack club is still checking your id.' };
			case 'needs_submission':
				return { yes: false, text: 'not yet, verify your id with hack club first.', verify: true };
			case 'verified':
				return {
					yes: false,
					text: 'no. hack club verified you, but ysws is for 13 to 18 year olds.'
				};
			case 'ineligible':
				return { yes: false, text: 'no, hack club says youre not eligible for ysws.' };
			default:
				return { yes: false, text: 'not sure. log out and back in to check again.' };
		}
	});
</script>

<svelte:head>
	<title>{data.user ? 'account' : 'log in'} · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part">
	{#if data.user && canShip}
		<h1>hi {data.user.firstName || 'there'}</h1>
		<p class="lede">youre logged in with your hack club account.</p>

		<dl>
			<dt>name</dt>
			<dd>{data.user.firstName} {data.user.lastName}</dd>
			<dt>email</dt>
			<dd>{data.user.email}</dd>
			<dt>slack</dt>
			<dd>
				{#if data.user.slackLinked}
					linked
				{:else}
					not linked yet. hackatime hours are found through it, so
					<a href="https://auth.hackclub.com" rel="noopener">link slack on hack club auth</a>, then
					log in here again
				{/if}
			</dd>
			<dt>can you ship?</dt>
			<dd class:yes={canShip.yes}>
				{canShip.text}
				{#if canShip.verify}
					<a href="https://auth.hackclub.com" rel="noopener">verify on hack club auth</a>
				{/if}
			</dd>
		</dl>
		<p class="small">this comes from hack club auth and updates every time you log in.</p>

		<form method="POST" action="/auth/logout">
			<PaperButton>log out</PaperButton>
		</form>
	{:else}
		<h1>log in</h1>
		<p class="lede">unenshittify uses your hack club account, the same one other ysws use.</p>

		<div class="actions">
			{#if data.error}
				<p class="note" role="alert">{loginErrors[data.error]}</p>
			{/if}
			{#if data.loginOpen}
				<PaperButton href="/auth/login?next=/projects" reload>log in with hack club</PaperButton>
			{:else}
				<p class="note">logging in isnt open yet.</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	/* on a phone each label sits above its value, so a long email has the whole width */
	dl {
		display: grid;
		gap: 2px;
		margin: 32px 0 16px;
	}

	dt {
		font-family: var(--font-heading);
		color: var(--color-eyes);
	}

	dd {
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	/* a yes gets the blush highlight, like a ticked box */
	dd.yes {
		justify-self: start;
		background: var(--color-blush);
		padding: 0 6px;
	}

	.small {
		font-size: 0.875rem;
		color: var(--color-eyes);
		margin-bottom: 32px;
	}

	.actions {
		margin-top: 32px;
	}

	.note {
		color: var(--color-eyes);
		margin-bottom: 24px;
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
