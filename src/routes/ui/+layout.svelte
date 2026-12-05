<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import '#lib/components/ui/tokens.css';

	let { data, children } = $props();

	let password = $state('');
	let submitting = $state(false);
	let errorMsg = $state('');

	let urlError = $derived(
		page.url.searchParams.get('authError') === '1' ? 'Incorrect password.' : ''
	);
	let displayError = $derived(errorMsg || urlError);

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!data.configured || submitting) return;
		errorMsg = '';
		submitting = true;
		try {
			const res = await fetch('/ui/auth', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					password,
					next: `${page.url.pathname}${page.url.search}`
				})
			});
			const body = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) {
				errorMsg = body.error || 'Incorrect password.';
				return;
			}
			password = '';
			await invalidateAll();
		} catch {
			errorMsg = 'Could not verify password. Try again.';
		} finally {
			submitting = false;
		}
	}
</script>

{#if data.authorized}
	{@render children()}
{:else}
	<div class="ui-theme ui-auth-gate">
		<div class="ui-auth-card">
			<Card padding="lg" wobble="off">
				<div class="ui-auth-head">
					<span class="ui-auth-eyebrow">dev gate</span>
					<h1>Unlock /ui</h1>
					<p>
						{#if data.configured}
							Enter the dev password once to unlock the UI kit on this browser.
						{:else}
							<code>UI_DEV_PASSWORD</code> is not configured on this server yet.
						{/if}
					</p>
				</div>

				{#if data.configured}
					<form class="ui-auth-form" method="POST" action="/ui/auth" onsubmit={handleSubmit}>
						<input
							type="hidden"
							name="next"
							value={`${page.url.pathname}${page.url.search}`}
						/>
						<Input
							name="password"
							type="password"
							label="Dev password"
							placeholder="Enter password"
							autocomplete="current-password"
							bind:value={password}
							error={displayError}
							required
						/>
						<Button type="submit" variant="primary" loading={submitting} disabled={!password}>
							Unlock
						</Button>
					</form>
				{/if}
			</Card>
		</div>
	</div>
{/if}

<style>
	.ui-auth-gate {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: 24px;
		background: var(--ui-bg, #fff5ed);
	}

	.ui-auth-card {
		width: 100%;
		max-width: 400px;
	}

	.ui-auth-head {
		margin-bottom: 18px;
	}

	.ui-auth-eyebrow {
		display: inline-block;
		font-family: var(--ui-font-mono, monospace);
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--ui-muted, #6b4718);
		margin-bottom: 4px;
	}

	.ui-auth-head h1 {
		margin: 0 0 6px;
		font-family: var(--ui-font-heading);
		font-size: 1.5rem;
		line-height: 1.15;
		color: var(--ui-ink, #2b0f54);
	}

	.ui-auth-head p {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.45;
		color: var(--ui-muted, #6b4718);
	}

	.ui-auth-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
</style>
