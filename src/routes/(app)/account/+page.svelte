<script lang="ts">
	import Alert from '#ui/Alert.svelte';
	import Button from '#ui/Button.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const loginErrors = {
		cancelled: 'the login got cancelled on hack clubs page.',
		expired: 'that login took too long or came from an old link. try again.',
		failed: 'something went wrong talking to hack club. try again in a bit.'
	};
</script>

<svelte:head>
	<title>log in · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="part ui-theme">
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
</div>

<style>
	.actions {
		display: grid;
		justify-items: start;
		gap: 24px;
		margin-top: 32px;
	}

	.note {
		color: var(--ui-muted);
	}
</style>
