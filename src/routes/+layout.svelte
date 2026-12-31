<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { applyA11yPrefs, loadA11yPrefs } from '#lib/accessibility.ts';
	import { initCrashTracker, trackNavigation } from '#lib/crashTracker.ts';
	import AdminCommandPalette from '#lib/components/AdminCommandPalette.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import WorkspaceSidebar from '#lib/components/WorkspaceSidebar.svelte';
	import type { WorkspaceShellData } from '#lib/server/workspaceShell.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		applyA11yPrefs(loadA11yPrefs());
		const stopCrashTracker = initCrashTracker();
		// only matters for people who picked auto
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		const onDeviceThemeChange = () => {
			const prefs = loadA11yPrefs();
			if (prefs.theme === 'auto') applyA11yPrefs(prefs);
		};
		mq.addEventListener('change', onDeviceThemeChange);
		return () => {
			mq.removeEventListener('change', onDeviceThemeChange);
			stopCrashTracker();
		};
	});

	afterNavigate((nav) => {
		trackNavigation(
			nav.from?.url ? nav.from.url.pathname + nav.from.url.search : null,
			nav.to?.url ? nav.to.url.pathname + nav.to.url.search : page.url.pathname + page.url.search
		);
	});

	const workspaceShell = $derived.by<WorkspaceShellData | null>(() => {
		const path = page.url.pathname;
		if (
			path === '/' ||
			path.startsWith('/ui') ||
			path.startsWith('/auth') ||
			/^\/projects\/[^/]+\/(edit|ship)$/.test(path) ||
			(!path.startsWith('/review/pitches') && /^\/review\/[^/]+$/.test(path)) ||
			/^\/admin\/projects\/[^/]+$/.test(path)
		) {
			return null;
		}
		const d = page.data as Record<string, unknown>;
		const candidate = (d.shell ?? d) as Partial<WorkspaceShellData> | undefined;
		return candidate?.signedIn && candidate?.staff ? (candidate as WorkspaceShellData) : null;
	});

	const shellCandidate = $derived.by<Partial<WorkspaceShellData> | null>(() => {
		const d = page.data as Record<string, unknown>;
		return ((d.shell ?? d) as Partial<WorkspaceShellData> | undefined) ?? null;
	});

	const isAdminUser = $derived.by(() => {
		const candidate = shellCandidate;
		return Boolean(candidate?.signedIn && (candidate?.isTrueAdmin || candidate?.staff?.admin));
	});

	$effect(() => {
		document.documentElement.style.zoom = isAdminUser ? '0.9' : '';
		return () => {
			document.documentElement.style.zoom = '';
		};
	});

	const showAdminCommandPalette = $derived.by(() => {
		const path = page.url.pathname;
		if (path === '/' || path.startsWith('/auth')) return false;
		return isAdminUser;
	});

	async function exitMakerPreview() {
		await fetch('/api/admin/command', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action: 'view_as_maker' })
		});
		await invalidateAll();
	}
</script>

<svelte:head>
	<link rel="icon" href="/favicon.svg" />
	{#if isAdminUser}
		{@html '<style>html{zoom:0.9;}</style>'}
	{/if}
	<!-- start loading the fonts right away, so the page doesn't flash in a normal font -->
	<link
		rel="preload"
		href="/fonts/pixellari.ttf"
		as="font"
		type="font/ttf"
		crossorigin="anonymous"
	/>
	<link
		rel="preload"
		href="/fonts/pirkkala.ttf"
		as="font"
		type="font/ttf"
		crossorigin="anonymous"
	/>
	{#if !page.url.pathname.startsWith('/ui')}
		<meta name="theme-color" content="#ffbfea" />
	{/if}
</svelte:head>

{#if shellCandidate?.siteBanner && page.url.pathname !== '/'}
	<div class="site-banner ui-theme" role="status">
		<span>{shellCandidate.siteBanner}</span>
	</div>
{/if}

{#if shellCandidate?.viewAsMaker}
	<button type="button" class="maker-preview-pill ui-theme" onclick={exitMakerPreview}>
		maker preview · click to exit
	</button>
{/if}

{#if workspaceShell}
	<WorkspaceSidebar data={workspaceShell} />
{/if}

{#if showAdminCommandPalette}
	<AdminCommandPalette />
{/if}

{#if !page.url.pathname.startsWith('/ui')}
	<ThemeToggle raised={Boolean(workspaceShell)} />
{/if}

{@render children()}

<style>
	.site-banner {
		position: relative;
		z-index: 40;
		padding: 8px 16px;
		text-align: center;
		font-size: 0.88rem;
		font-weight: 600;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		border-bottom: 2px solid var(--ui-border, #230b47);
	}

	.maker-preview-pill {
		position: fixed;
		right: 16px;
		bottom: 16px;
		z-index: 60;
		padding: 7px 12px;
		border-radius: 999px;
		border: 2px solid var(--ui-border, #230b47);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-family: var(--ui-font-heading, var(--font-heading));
		font-size: 0.82rem;
		font-weight: 700;
		cursor: pointer;
	}

	@media (max-width: 767px) {
		.maker-preview-pill {
			right: 12px;
			bottom: calc(164px + env(safe-area-inset-bottom, 0px));
			font-size: 0.78rem;
			padding: 6px 11px;
		}
	}
</style>
