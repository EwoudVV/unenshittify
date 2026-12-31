<!--
	the email box and the rsvp button. it works without javascript too:
	then the browser posts the form and the page comes back with the answer.
	when signed in via hack club auth (or detected via HCA's /api/external/whoami),
	collapses to a single "rsvp as <name>" button (or "continue as <name>" once you've rsvp'd).
-->
<script module lang="ts">
	let cachedWhoamiUrl = '';
	let cachedWhoamiPromise: Promise<{ name: string; email: string } | null> | null = null;

	function lookupHcaWhoami(hcaUrl: string): Promise<{ name: string; email: string } | null> {
		if (typeof window === 'undefined') return Promise.resolve(null);
		const normalized = hcaUrl.replace(/\/+$/, '');
		const isLoopback =
			window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
		// auth.hackclub.com only sets CORS headers for allowlisted Hack Club origins, not loopback dev
		if (isLoopback && normalized === 'https://auth.hackclub.com') {
			return Promise.resolve(null);
		}
		if (cachedWhoamiPromise && cachedWhoamiUrl === normalized) {
			return cachedWhoamiPromise;
		}
		cachedWhoamiUrl = normalized;
		cachedWhoamiPromise = fetch(`${normalized}/api/external/whoami`, {
			credentials: 'include',
			headers: { accept: 'application/json' }
		})
			.then(async (res) => {
				if (!res.ok) return null;
				const body = (await res.json().catch(() => null)) as {
					signed_in?: boolean;
					email?: string | null;
					first_name?: string | null;
				} | null;
				if (!body?.signed_in || !body.email) return null;
				return {
					name: body.first_name?.trim() || body.email,
					email: body.email
				};
			})
			.catch(() => null);
		return cachedWhoamiPromise;
	}
</script>

<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import Button from '#ui/Button.svelte';
	import Input from '#ui/Input.svelte';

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
		/** signed-in HCA user, if any */
		user?: { name: string; email: string } | null;
		alreadyRsvped?: boolean;
		hcaEnabled?: boolean;
		hcaUrl?: string;
	}
	let {
		where,
		answer,
		user = null,
		alreadyRsvped = false,
		hcaEnabled = false,
		hcaUrl = 'https://auth.hackclub.com'
	}: Props = $props();

	const id = $derived(`email-${where}`);
	const mine = $derived(answer?.where === where ? answer : null);
	let email = $state('');
	let sending = $state(false);
	let focused = $state(false);
	// the request never reached the server (wifi dropped, server down)
	let unreachable = $state(false);
	let whoamiUser = $state<{ name: string; email: string } | null>(null);

	const activeUser = $derived(user ?? whoamiUser);

	$effect(() => {
		if (mine?.email !== undefined) {
			email = mine.email;
		}
	});

	$effect(() => {
		if (user) {
			whoamiUser = null;
			return;
		}
		let cancelled = false;
		void lookupHcaWhoami(hcaUrl).then((found) => {
			if (!cancelled && found) whoamiUser = found;
		});
		return () => {
			cancelled = true;
		};
	});
</script>

{#if activeUser}
	{#if (user && alreadyRsvped) || mine?.ok}
		<div class="continue-wrap">
			<Button variant="primary" size="lg" wobble="interact" onclick={() => void goto('/home')}>
				continue as {activeUser.name} →
			</Button>
			<p class="note" aria-live="polite">
				you're on the list! look for <a href={CHANNEL}>#unenshittify</a> in slack, or head home.
			</p>
		</div>
	{:else}
		<form
			class="rsvp-form"
			method="POST"
			action={where === 'bottom' ? '#in' : undefined}
			use:enhance={() => {
				sending = true;
				return async ({ result, update }) => {
					unreachable = result.type === 'error';
					if (!unreachable) await update();
					sending = false;
				};
			}}
		>
			<input type="hidden" name="where" value={where} />
			<input type="hidden" name="email" value={activeUser.email} />
			<div class="trap" aria-hidden="true">
				<label>
					leave this empty <input name="leave_empty" tabindex="-1" autocomplete="off" />
				</label>
			</div>
			<Button type="submit" variant="primary" size="lg" wobble="interact" loading={sending}>
				{sending ? '...' : `rsvp as ${activeUser.name}`}
			</Button>
			<p class="note" aria-live="polite">
				{#if unreachable}
					couldn't reach the server. check your internet and try again?
				{:else if mine?.problem === 'slow'}
					too many tries. wait a few minutes, then try again.
				{:else if mine?.problem === 'broken'}
					something broke on our end. try again in a bit?
				{:else}
					rsvps with {activeUser.email} and adds you to #unenshittify on the hack club slack.
				{/if}
			</p>
		</form>
	{/if}
{:else}
	<form
		class="rsvp-form"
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
			<div class="field">
				<Input
					{id}
					name="email"
					type="email"
					size="lg"
					required
					maxlength={254}
					autocomplete="email"
					placeholder="your email"
					bind:value={email}
					wobble={focused ? 'always' : 'off'}
					aria-invalid={mine?.problem === 'email' || undefined}
					aria-describedby="{id}-note"
					onfocus={() => (focused = true)}
					onblur={() => (focused = false)}
				/>
			</div>
			<Button type="submit" variant="primary" size="lg" wobble="interact" loading={sending}>
				{sending ? '...' : 'rsvp'}
			</Button>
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
				<a href="https://hackclub.com/slack">hack club slack</a> yet? join with this email and you'll
				be added.
			{:else if mine?.problem === 'email'}
				that doesn't look like an email. try again?
			{:else if mine?.problem === 'slow'}
				too many tries. wait a few minutes, then try again.
			{:else if mine?.problem === 'broken'}
				something broke on our end. try again in a bit?
			{:else}
				we'll add you to #unenshittify on the hack club slack.
				{#if hcaEnabled}
					or <a href="/auth/login?next=/">continue with hack club auth</a>.
				{/if}
			{/if}
		</p>
	</form>
{/if}

<style>
	.rsvp-form {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		align-items: center;
		width: 100%;
		min-width: 0;
	}

	.field {
		flex: 1 1 190px;
		min-width: 0;
	}

	.field :global(input) {
		font-size: max(16px, 1.05rem);
	}

	.rsvp-form :global(.ui-btn),
	.continue-wrap :global(.ui-btn) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 320ms ease-out,
			background-color 150ms ease,
			color 150ms ease;
		transition-timing-function: linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1), ease, ease;
	}

	.rsvp-form :global(.ui-btn:active:not(:disabled)),
	.continue-wrap :global(.ui-btn:active:not(:disabled)) {
		transform: scale(0.96);
		transition:
			transform 80ms ease-out,
			background-color 150ms ease,
			color 150ms ease;
	}

	.continue-wrap {
		display: grid;
		justify-items: start;
		width: 100%;
		min-width: 0;
	}

	.note {
		margin-top: 12px;
		color: var(--ui-muted, var(--color-eyes));
		overflow-wrap: break-word;
		text-wrap: pretty;
	}

	.note a {
		overflow-wrap: anywhere;
	}

	@media (max-width: 480px) {
		.row {
			flex-direction: column;
			align-items: stretch;
			gap: 10px;
		}

		.field {
			flex: none;
			width: 100%;
		}

		.continue-wrap {
			justify-items: stretch;
		}

		.rsvp-form :global(.ui-btn),
		.continue-wrap :global(.ui-btn) {
			width: 100%;
			height: auto;
			min-height: 48px;
			padding-block: 10px;
			padding-inline: 16px;
			white-space: normal;
			text-align: center;
			line-height: 1.2;
		}
	}

	@media (pointer: coarse) {
		.rsvp-form :global(.ui-btn),
		.continue-wrap :global(.ui-btn) {
			min-height: 48px;
		}
	}

	:global([data-ui-motion='reduced']) .rsvp-form :global(.ui-btn),
	:global([data-ui-motion='reduced']) .continue-wrap :global(.ui-btn) {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.rsvp-form :global(.ui-btn),
		.continue-wrap :global(.ui-btn) {
			transition: none;
		}
	}

	.trap {
		position: absolute;
		left: -10000px;
		width: 1px;
		height: 1px;
		overflow: hidden;
	}
</style>
