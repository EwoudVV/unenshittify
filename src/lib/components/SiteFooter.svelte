<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';

	interface Props {
		showMascot?: boolean;
		homeLink?: boolean;
		docsLink?: boolean;
		showPhotoCredit?: boolean;
		version?: string;
	}

	let {
		showMascot = false,
		homeLink = false,
		docsLink = false,
		showPhotoCredit = false,
		version
	}: Props = $props();
</script>

<footer class="site-footer ui-theme">
	<div class="footer-card" class:with-mascot={showMascot}>
		<div class="footer-layout">
			{#if showMascot}
				<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />
			{/if}

			<div class="footer-inner">
				{#if homeLink || docsLink || version}
					<div class="footer-top">
						<div class="footer-links">
							{#if homeLink}
								<a class="footer-pill" href="/">← back to home</a>
							{/if}
							{#if docsLink}
								<a class="footer-pill" href="/docs">read the docs →</a>
							{/if}
						</div>
						{#if version}
							<span class="footer-version">v{version}</span>
						{/if}
					</div>
				{/if}

				<p class="footer-credits">
					mascot by <span class="credit-name">httperry</span>
					<span class="sep" aria-hidden="true">·</span>
					fonts: <span class="credit-name">pirkkala</span> by otto ojala,
					<span class="credit-name">pixellari</span> by zacchary dempsey-plante
					{#if showPhotoCredit}
						<span class="sep" aria-hidden="true">·</span>
						event photos from outernet by hack club (<a
							href="https://creativecommons.org/licenses/by/4.0/"
							target="_blank"
							rel="noreferrer">cc by 4.0</a
						>)
					{/if}
				</p>

				<p class="footer-privacy">no trackers, no popups, and no cookies unless you log in.</p>
			</div>
		</div>

		<Wobble radius={6} jitter={1.6} seed={77} strokeOnly />
	</div>
</footer>

<style>
	.site-footer {
		box-sizing: border-box;
		padding: 24px 12px calc(32px + env(safe-area-inset-bottom, 0px));
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		text-align: center;
	}

	@media (min-width: 520px) {
		.site-footer {
			padding: 32px 16px calc(60px + env(safe-area-inset-bottom, 0px));
		}
	}

	.footer-layout {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
	}

	.mascot {
		display: block;
		width: 56px;
		height: auto;
		flex-shrink: 0;
		rotate: -6deg;
	}

	.footer-card {
		position: relative;
		isolation: isolate;
		width: 100%;
		max-width: 640px;
		--fill: var(--ui-bg, var(--color-paper));
		--wobble-stroke: var(--ui-border, var(--color-ink));
		color: var(--ui-ink, var(--color-ink));
		background: var(--fill);
		border-radius: 6px;
		padding: 16px 20px;
		box-sizing: border-box;
	}

	.footer-inner {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
	}

	@media (min-width: 520px) {
		.footer-card.with-mascot .footer-layout {
			flex-direction: row;
			align-items: center;
			gap: 18px;
		}

		.footer-card.with-mascot .mascot {
			width: 64px;
		}

		.footer-card.with-mascot .footer-inner {
			align-items: flex-start;
			text-align: left;
		}

		.footer-card.with-mascot .footer-top {
			justify-content: space-between;
		}
	}

	.footer-top {
		width: 100%;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding-bottom: 6px;
		border-bottom: 2px dashed var(--ui-border-soft, #d5c6bd);
	}

	.footer-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}

	@media (min-width: 520px) {
		.footer-card.with-mascot .footer-links {
			justify-content: flex-start;
		}
	}

	.footer-pill {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		padding: 3px 10px;
		border-radius: 999px;
		background: var(--ui-accent, var(--color-blush));
		color: var(--ui-accent-ink, var(--color-ink));
		border: 2px solid var(--ui-border, var(--color-ink));
		font-size: 0.78rem;
		text-decoration: none;
		line-height: 1.3;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 300ms ease-out,
			background-color 120ms ease;
		transition-timing-function: linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1), ease;
	}

	.footer-pill:hover {
		background: var(--ui-accent-hover, var(--color-blush));
	}

	.footer-pill:active {
		transform: scale(0.95);
		transition:
			transform 80ms ease-out,
			background-color 120ms ease;
	}

	@media (pointer: coarse) {
		.footer-pill {
			min-height: 44px;
			padding: 0 14px;
		}
	}

	:global([data-ui-motion='reduced']) .footer-pill {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.footer-pill {
			transition: none;
		}
	}

	.footer-version {
		display: inline-flex;
		align-items: center;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--ui-surface-muted, var(--color-perf));
		color: var(--ui-muted, var(--color-eyes));
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
		font-size: 0.72rem;
		line-height: 1.4;
	}

	.footer-credits {
		margin: 0;
		font-size: 0.8rem;
		line-height: 1.55;
		color: var(--ui-ink, var(--color-ink));
		overflow-wrap: break-word;
	}

	.credit-name {
		font-family: var(--ui-font-heading, var(--font-heading));
	}

	.sep {
		margin: 0 5px;
		color: var(--ui-muted, var(--color-eyes));
	}

	.footer-credits a {
		color: var(--ui-ink, var(--color-ink));
		text-decoration: underline;
		text-underline-offset: 2px;
		overflow-wrap: anywhere;
	}

	.footer-privacy {
		margin: 0;
		padding: 3px 10px;
		border-radius: 6px;
		background: var(--ui-surface-muted, var(--color-perf));
		color: var(--ui-muted, var(--color-eyes));
		font-size: 0.74rem;
		line-height: 1.45;
	}
</style>
