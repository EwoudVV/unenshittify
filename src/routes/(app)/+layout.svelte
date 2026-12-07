<script lang="ts">
	import { page } from '$app/state';
	import Wobble from '#lib/components/Wobble.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const links = $derived([
		...(data.signedIn ? [{ href: '/projects', label: 'projects' }] : []),
		...(data.staff.review ? [{ href: '/review', label: 'review' }] : []),
		...(data.staff.admin ? [{ href: '/admin', label: 'admin' }] : []),
		{ href: '/account', label: data.signedIn ? 'account' : 'log in' },
		{ href: '/docs', label: 'docs' }
	]);

	function isHere(href: string): boolean {
		return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	}

	const rollsText = $derived(
		data.rolls === null
			? null
			: new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(data.rolls)
	);
</script>

<!-- every logged in page is a sheet of the same roll as the docs -->
<main class="sheet">
	<Wobble tear={28} jitter={2} radius={6} />

	<header class="top">
		<a class="home" href="/">
			<svg class="arrow" viewBox="0 0 24 12" aria-hidden="true">
				<path d="M1 6.5C8 5.5 14 7 21 6M16.5 2.5 21 6l-4.5 3.5" />
			</svg>
			unenshittify
		</a>
		<nav aria-label="the platform">
			{#each links as link (link.href)}
				<a href={link.href} aria-current={isHere(link.href) ? 'page' : undefined}>{link.label}</a>
			{/each}
		</nav>
		{#if rollsText !== null}
			<p class="rolls">{rollsText} {data.rolls === 1 ? 'roll' : 'rolls'}</p>
		{/if}
		<img class="mascot" src="/mascot.svg" width="300" height="300" alt="" />
	</header>

	{@render children()}
</main>

<footer>
	<p>mascot by httperry. fonts: pirkkala by otto ojala, pixellari by zacchary dempsey-plante.</p>
	<p>no trackers, no popups, and no cookies unless you log in.</p>
</footer>

<style>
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

	/* the top of the roll: home, the nav, your rolls, and the mascot on the right */
	.top {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 8px 20px;
		/* room for the mascot on the right */
		padding: 32px 124px 0 var(--pad);
		min-height: 112px;
	}

	.home {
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

	.arrow path {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2px;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
	}

	nav a {
		font-family: var(--font-heading);
		text-decoration: none;
	}

	nav a[aria-current='page'] {
		text-decoration: underline 2px;
		text-underline-offset: 3px;
	}

	.rolls {
		font-family: var(--font-heading);
		background: var(--color-blush);
		padding: 0 6px;
	}

	.mascot {
		position: absolute;
		top: 24px;
		right: 12px;
		width: 96px;
		height: auto;
		rotate: 6deg;
	}

	/* what pages use inside the sheet */

	.sheet :global(.part) {
		padding: 24px var(--pad) 40px;
	}

	/* the torn bottom of the sheet needs room */
	.sheet :global(.part:last-child) {
		padding-bottom: 56px;
	}

	.sheet :global(h1) {
		font-size: 3rem;
		line-height: 1;
	}

	.sheet :global(.lede) {
		margin-top: 16px;
	}

	/* the perforation between two squares, drawn like the pills on the mascot */
	.sheet :global(hr.perf) {
		height: 10px;
		border: 0;
		background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10'><g fill='%23f1e6dc'><rect x='8' y='1' width='26' height='8' rx='4'/><rect x='48' y='0' width='24' height='9' rx='4.5'/><rect x='86' y='1.5' width='27' height='7.5' rx='3.75'/></g></svg>")
			center / 120px 10px;
		background-repeat: round no-repeat;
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

		.top {
			padding-right: 200px;
			min-height: 128px;
		}

		.mascot {
			top: 40px;
			right: 40px;
			width: 140px;
		}

		.sheet :global(h1) {
			font-size: 4rem;
		}

		.sheet :global(.lede) {
			font-size: 1.5rem;
		}
	}

	@media (min-width: 1040px) {
		/* room to spare: the mascot hangs off the edge of the sheet, like on the landing page */
		.top {
			padding-right: var(--pad);
		}

		.mascot {
			top: 64px;
			right: -128px;
			width: 216px;
		}
	}
</style>
