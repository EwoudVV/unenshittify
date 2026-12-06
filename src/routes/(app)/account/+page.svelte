<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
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

<main class="sheet">
	<Wobble tear={28} jitter={2} radius={6} />

	<header>
		<a class="home" href="/">
			<svg class="arrow" viewBox="0 0 24 12" aria-hidden="true">
				<path d="M1 6.5C8 5.5 14 7 21 6M16.5 2.5 21 6l-4.5 3.5" />
			</svg>
			unenshittify
		</a>
		<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />

		{#if data.user}
			<h1>hi {data.user.firstName || 'there'}</h1>
			<p class="lede">youre logged in with your hack club account.</p>
		{:else}
			<h1>log in</h1>
			<p class="lede">unenshittify uses your hack club account, the same one other ysws use.</p>
		{/if}
	</header>

	<section>
		{#if data.user && canShip}
			<dl>
				<dt>name</dt>
				<dd>{data.user.firstName} {data.user.lastName}</dd>
				<dt>email</dt>
				<dd>{data.user.email}</dd>
				<dt>slack</dt>
				<dd>{data.user.slackLinked ? 'linked' : 'not linked to your hack club account yet'}</dd>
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
				<button><Wobble radius={12} />log out</button>
			</form>
		{:else}
			{#if data.error}
				<p class="note" role="alert">{loginErrors[data.error]}</p>
			{/if}
			{#if data.loginOpen}
				<a class="button" href="/auth/login?next=/account" data-sveltekit-reload>
					<Wobble radius={12} />log in with hack club
				</a>
			{:else}
				<p class="note">logging in isnt open yet.</p>
			{/if}
		{/if}
	</section>
</main>

<footer>
	<p>mascot by httperry. fonts: pirkkala by otto ojala, pixellari by zacchary dempsey-plante.</p>
	<p>no trackers, no popups, and no cookies unless you log in.</p>
</footer>

<style>
	/* the same sheet as the docs, just one square long */
	.sheet {
		position: relative;
		isolation: isolate;
		--fill: var(--color-paper);
		--line: 4px;
		--pad: 20px;
		width: min(640px, 100% - 32px);
		margin: -16px auto 0;
		padding: 16px 0 32px;
	}

	header,
	section {
		padding: 40px var(--pad);
	}

	header {
		position: relative;
		padding-top: 128px;
		padding-bottom: 0;
	}

	section {
		padding-bottom: 56px;
	}

	.home {
		position: absolute;
		top: 32px;
		left: var(--pad);
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-family: var(--font-heading);
		text-decoration: none;
	}

	.home:hover {
		background: none;
	}

	.arrow {
		width: 24px;
		height: 12px;
		scale: -1 1;
		transition: translate 0.15s;
	}

	.home:hover .arrow {
		translate: -4px 0;
	}

	svg path {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2px;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.mascot {
		position: absolute;
		top: 24px;
		right: 12px;
		width: 96px;
		height: auto;
		rotate: 6deg;
	}

	h1 {
		font-size: 3rem;
		line-height: 1;
	}

	.lede {
		margin-top: 16px;
	}

	/* on a phone each label sits above its value, so a long email has the whole width */
	dl {
		display: grid;
		gap: 2px;
		margin-bottom: 16px;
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

	.note {
		color: var(--color-eyes);
		margin-bottom: 24px;
	}

	/* the rsvp button, so the site has one kind of button */
	button,
	.button {
		position: relative;
		isolation: isolate;
		--fill: var(--color-blush);
		display: inline-flex;
		align-items: center;
		height: 48px;
		padding: 0 20px;
		font-family: var(--font-heading);
		font-size: 1rem;
		text-decoration: none;
		cursor: pointer;
	}

	button:hover,
	.button:hover {
		--fill: color-mix(in srgb, var(--color-blush), var(--color-ink) 12%);
		background: none;
	}

	button:active,
	.button:active {
		translate: 0 2px;
	}

	footer {
		padding: 40px 16px 64px;
		text-align: center;
	}

	footer p {
		display: inline;
		background: var(--color-blush);
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
		padding: 2px 6px;
		line-height: 2;
	}

	footer p + p::before {
		content: '\A';
		white-space: pre;
	}

	@media (min-width: 640px) {
		.sheet {
			--pad: 48px;
		}

		header {
			padding-top: 112px;
		}

		.mascot {
			top: 40px;
			right: 40px;
			width: 140px;
		}

		h1 {
			font-size: 4rem;
		}

		.lede {
			font-size: 1.5rem;
		}

		/* wide enough for labels on the left */
		dl {
			grid-template-columns: max-content 1fr;
			gap: 8px 24px;
		}

		dd {
			margin-bottom: 0;
		}
	}

	@media (min-width: 1040px) {
		.mascot {
			top: 64px;
			right: -128px;
			width: 216px;
		}
	}
</style>
