<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#ui/Icon.svelte';
	import { loadA11yPrefs, resolveEffectiveTheme, saveA11yPrefs } from '#lib/accessibility.ts';

	interface Props {
		/** sit above the staff sidebar's account button, which has the same corner */
		raised?: boolean;
	}

	let { raised = false }: Props = $props();

	// null until mounted: the server can't know the theme, so the icon comes from css until then
	let dark = $state<boolean | null>(null);

	const label = $derived(
		dark === null
			? 'switch light or dark mode'
			: dark
				? 'switch to light mode'
				: 'switch to dark mode'
	);

	function sync() {
		dark = resolveEffectiveTheme(loadA11yPrefs().theme) === 'dark';
	}

	function toggle() {
		const prefs = loadA11yPrefs();
		const nowDark = resolveEffectiveTheme(prefs.theme) === 'dark';
		saveA11yPrefs({ ...prefs, theme: nowDark ? 'light' : 'dark' });
		sync();
		// the settings page listens for this so its theme picker follows along
		window.dispatchEvent(new CustomEvent('ue-theme-change'));
	}

	onMount(() => {
		sync();
		const onStorage = (event: StorageEvent) => {
			if (event.key === null || event.key === 'ue_a11y_prefs_v1') sync();
		};
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		mq.addEventListener('change', sync);
		window.addEventListener('ue-theme-change', sync);
		window.addEventListener('storage', onStorage);
		return () => {
			mq.removeEventListener('change', sync);
			window.removeEventListener('ue-theme-change', sync);
			window.removeEventListener('storage', onStorage);
		};
	});
</script>

<button
	type="button"
	class="theme-toggle ui-theme"
	class:raised
	aria-label={label}
	title={label}
	onclick={toggle}
>
	<span class="icon icon-moon" aria-hidden="true"><Icon name="moon" size="28px" /></span>
	<span class="icon icon-sun" aria-hidden="true"><Icon name="sun" size="28px" /></span>
</button>

<style>
	.theme-toggle {
		position: fixed;
		left: 18px;
		bottom: 18px;
		z-index: 44;
		display: inline-grid;
		place-items: center;
		width: 56px;
		height: 56px;
		padding: 0;
		border-radius: 9999px;
		border: 3px solid var(--ui-accent, #ffbfea);
		/* inverted against the page, so it stands out on both the pink and the dark background */
		background: var(--ui-ink, #2b0f54);
		color: var(--ui-ink-inverse, #fff5ed);
		box-shadow: 0 6px 14px color-mix(in srgb, #230b47 28%, transparent);
		cursor: pointer;
		transition:
			transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
			background-color 0.15s ease;
	}

	/* the staff sidebar's 54px account button sits at left 18 / bottom 18, so stack above it */
	.theme-toggle.raised {
		left: 17px;
		bottom: 84px;
	}

	.theme-toggle:hover {
		background: color-mix(in srgb, var(--ui-ink, #2b0f54) 85%, var(--ui-accent, #ffbfea));
		transform: translateY(-2px) rotate(-8deg);
	}

	.theme-toggle:focus-visible {
		outline: 3px solid var(--ui-ring, #7655f2);
		outline-offset: 2px;
	}

	.icon {
		display: inline-flex;
		line-height: 0;
	}

	/* light mode shows the moon (go dark), dark mode shows the sun (go light) */
	.icon-sun {
		display: none;
	}

	:global(:root[data-ui-mode='dark']) .icon-moon {
		display: none;
	}

	:global(:root[data-ui-mode='dark']) .icon-sun {
		display: inline-flex;
	}

	.theme-toggle:active {
		transform: scale(0.92, 0.89);
		transition:
			transform 0.22s ease-out,
			background-color 0.12s ease;
		transition-timing-function: linear(0, 0.5 18%, 1.09 42%, 0.97 65%, 1.01 84%, 1), ease;
	}

	@media (max-width: 767px) {
		.theme-toggle {
			width: 44px;
			height: 44px;
			border-width: 2.5px;
			left: 12px;
			bottom: calc(14px + env(safe-area-inset-bottom, 0px));
		}

		/* When the stacked mobile taskbar occupies the bottom edge, park cleanly above the peeking role stack */
		.theme-toggle.raised {
			left: auto;
			right: 12px;
			bottom: calc(114px + env(safe-area-inset-bottom, 0px));
			width: 42px;
			height: 42px;
		}

		.theme-toggle :global(svg) {
			width: 22px;
			height: 22px;
		}
	}

	:global(:root[data-ui-motion='reduced']) .theme-toggle {
		transition: none;
	}

	:global(:root[data-ui-motion='reduced']) .theme-toggle:hover,
	:global(:root[data-ui-motion='reduced']) .theme-toggle:active {
		transform: none;
	}

	@media print {
		.theme-toggle {
			display: none;
		}
	}
</style>
