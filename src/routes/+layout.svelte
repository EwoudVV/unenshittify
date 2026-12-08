<script lang="ts">
	import './layout.css';
	import { page } from '$app/state';
	import WorkspaceSidebar from '#lib/components/WorkspaceSidebar.svelte';
	import type { WorkspaceShellData } from '#lib/server/workspaceShell.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const workspaceShell = $derived.by<WorkspaceShellData | null>(() => {
		const path = page.url.pathname;
		if (
			path === '/' ||
			path.startsWith('/ui') ||
			path.startsWith('/auth') ||
			path === '/projects/new' ||
			/^\/projects\/[^/]+\/(edit|ship)$/.test(path) ||
			/^\/review\/[^/]+$/.test(path) ||
			/^\/admin\/projects\/[^/]+$/.test(path)
		) {
			return null;
		}
		const d = page.data as Record<string, unknown>;
		const candidate = (d.shell ?? d) as Partial<WorkspaceShellData> | undefined;
		return candidate?.signedIn && candidate?.staff ? (candidate as WorkspaceShellData) : null;
	});
</script>

<svelte:head>
	<link rel="icon" href="/favicon.svg" />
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

{#if workspaceShell}
	<WorkspaceSidebar data={workspaceShell} />
{/if}

{@render children()}
