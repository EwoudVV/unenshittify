<script lang="ts">
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import '#ui/tokens.css';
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

<div class="part ui-theme">
	{#if data.user && canShip}
		<h1>hi {data.user.firstName || 'there'}</h1>
		<p class="lede">youre logged in with your hack club account.</p>

		<div class="details">
			<Card paper seed={311} padding="lg" wobble="always">
				<dl>
					<dt>name</dt>
					<dd>{data.user.firstName} {data.user.lastName}</dd>
					<dt>email</dt>
					<dd>{data.user.email}</dd>
					<dt>slack</dt>
					<dd>
						{#if data.user.slackLinked}
							<Badge size="sm" variant="accent">linked</Badge>
						{:else}
							not linked yet. hackatime hours are found through it, so
							<a href="https://auth.hackclub.com" rel="noopener">link slack on hack club auth</a>,
							then log in here again
						{/if}
					</dd>
					<dt>hackatime</dt>
					<dd>
						{#if data.user.hackatimeLinked}
							<Badge size="sm" variant="accent">linked</Badge>
						{:else if data.hackatimeLinkOpen}
							not linked. its optional,
							<a href="/projects">link it on your projects page</a> if your hours dont show up when you
							ship
						{:else if data.user.slackLinked}
							found through your slack
						{:else}
							found through slack, once you link it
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
			</Card>
		</div>
		<p class="small">this comes from hack club auth and updates every time you log in.</p>

		<form method="POST" action="/auth/logout">
			<Button type="submit" variant="primary" wobble="interact">log out</Button>
		</form>
	{:else}
		<h1>log in</h1>
		<p class="lede">unenshittify uses your hack club account, the same one other ysws use.</p>

		<div class="actions">
			{#if data.error}
				<Alert variant="danger">{loginErrors[data.error]}</Alert>
			{/if}
			{#if data.loginOpen}
				<Button
					variant="primary"
					wobble="interact"
					onclick={() => (window.location.href = '/auth/login?next=/projects')}
				>
					log in with hack club
				</Button>
			{:else}
				<p class="note">logging in isnt open yet.</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	.details {
		margin: 32px 0 16px;
	}

	/* on a phone each label sits above its value, so a long email has the whole width */
	dl {
		display: grid;
		gap: 2px;
	}

	dt {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
	}

	dd {
		overflow-wrap: anywhere;
		margin-bottom: 10px;
	}

	/* a yes gets the pink highlight, like a ticked box */
	dd.yes {
		justify-self: start;
		background: var(--ui-accent);
		padding: 0 6px;
	}

	.small {
		font-size: 1rem;
		color: var(--ui-muted);
		margin-bottom: 32px;
	}

	.actions {
		display: grid;
		justify-items: start;
		gap: 24px;
		margin-top: 32px;
	}

	.note {
		color: var(--ui-muted);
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
