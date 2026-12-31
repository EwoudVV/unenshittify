<script lang="ts">
	import Wobble from '#lib/components/Wobble.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import { prefersReducedMotion } from '#ui/motion.svelte.ts';
	import { createWobbleState } from '#ui/wobble.svelte.ts';

	export interface RealFixExample {
		id: string;
		category: 'software' | 'extension' | 'hardware';
		categoryLabel: string;
		problemTitle: string;
		when: string;
		was: string;
		now: string;
		fixName: string;
		fixSummary: string;
		fixUrl: string;
		fixRepo: string;
		repoLabel: string;
		image: string;
		imageAlt: string;
		imageFit: 'cover' | 'contain';
		imageBg: string;
	}

	interface Props {
		example: RealFixExample;
		seed: number;
	}

	let { example: ex, seed }: Props = $props();
	const wob = createWobbleState(() => 'interact');
	let hovered = $state(false);
	const boiling = $derived(wob.active || hovered);

	function onCardPointerEnter() {
		if (typeof window === 'undefined' || prefersReducedMotion()) return;
		if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
			hovered = true;
		}
	}

	function onCardPointerLeave() {
		hovered = false;
	}

	function onCardPointerDown(e: PointerEvent) {
		const target = e.target as HTMLElement | null;
		if (target?.closest('.ex-actions')) return;
		wob.onpointerdown();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<article
	class={['ex-card', boiling && 'has-wobble']}
	onpointerenter={onCardPointerEnter}
	onpointerleave={onCardPointerLeave}
	onpointerdown={onCardPointerDown}
>
	{#if boiling}
		<Wobble strokeOnly radius={12} jitter={1.45} {seed} />
	{/if}

	<div class="ex-card-inner">
		<a
			class="ex-media"
			href={ex.fixUrl}
			target="_blank"
			rel="noreferrer"
			style:background-color={ex.imageBg}
		>
			<img
				src={ex.image}
				alt={ex.imageAlt}
				width="960"
				height="540"
				loading="lazy"
				decoding="async"
				style:object-fit={ex.imageFit}
				style:object-position={ex.id === 'freetube' ? 'top left' : 'center'}
			/>
			<span class="ex-pill">{ex.categoryLabel}</span>
		</a>

		<div class="ex-body">
			<div class="ex-diff-row">
				<span class="ex-problem">{ex.problemTitle}</span>
				<Badge size="sm">{ex.when}</Badge>
			</div>
			<p class="ex-diff">
				<s>{ex.was}</s>
				<span class="ex-arrow" aria-hidden="true">→</span>
				<strong>{ex.now}</strong>
			</p>

			<div class="ex-fix">
				<h3>
					<a href={ex.fixUrl} target="_blank" rel="noreferrer">{ex.fixName}</a>
				</h3>
				<p>{ex.fixSummary}</p>
			</div>

			<div class="ex-actions">
				<Button
					href={ex.fixUrl}
					target="_blank"
					rel="noreferrer"
					variant="primary"
					size="sm"
					wobble="interact"
				>
					visit site ↗
				</Button>
				<Button
					href={ex.fixRepo}
					target="_blank"
					rel="noreferrer"
					variant="outline"
					size="sm"
					wobble="interact"
				>
					{ex.repoLabel} ↗
				</Button>
			</div>
		</div>
	</div>
</article>

<style>
	.ex-card {
		position: relative;
		isolation: isolate;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		width: 100%;
		min-width: 0;
		height: 100%;
		overflow: visible;
		--line: 3px;
		--wobble-inset: -1.5px;
		--wobble-stroke: var(--ui-border, #2b0f54);
		border: 3px solid var(--ui-border, #2b0f54);
		border-radius: 12px;
		background: var(--ui-surface, #ffffff);
		box-shadow: 5px 5px 0 var(--ui-border, #2b0f54);
		transform: translate3d(0, 0, 0);
		transform-origin: center;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 320ms ease-out,
			box-shadow 180ms var(--ease-out-expo, cubic-bezier(0.16, 1, 0.3, 1));
		transition-timing-function:
			linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1),
			var(--ease-out-expo, cubic-bezier(0.16, 1, 0.3, 1));
	}

	.ex-card.has-wobble {
		border-color: transparent;
		box-shadow: none;
		filter: drop-shadow(5px 5px 0 var(--ui-border, #2b0f54));
	}

	@media (hover: hover) and (pointer: fine) {
		.ex-card:hover {
			box-shadow: 7px 7px 0 var(--ui-border, #2b0f54);
		}

		.ex-card.has-wobble:hover {
			box-shadow: none;
			filter: drop-shadow(7px 7px 0 var(--ui-border, #2b0f54));
		}

		.ex-media:hover img {
			transform: scale(1.03);
		}
	}

	.ex-card:active:not(:has(.ex-actions :active)) {
		transform: scale(0.985, 0.97);
		box-shadow: 2px 2px 0 var(--ui-border, #2b0f54);
		transition:
			transform 80ms ease-out,
			box-shadow 80ms ease-out;
	}

	.ex-card.has-wobble:active:not(:has(.ex-actions :active)) {
		box-shadow: none;
		filter: drop-shadow(2px 2px 0 var(--ui-border, #2b0f54));
	}

	.ex-card-inner {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		overflow: hidden;
		border-radius: 9px;
		background: var(--ui-surface, #ffffff);
	}

	.ex-media {
		position: relative;
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-bottom: 3px solid var(--ui-border, #2b0f54);
	}

	.ex-media:hover {
		background: none;
	}

	.ex-media img {
		display: block;
		width: 100%;
		height: 100%;
		transition: transform 280ms var(--ease-snap, cubic-bezier(0.22, 1, 0.36, 1));
	}

	.ex-pill {
		position: absolute;
		top: 10px;
		left: 10px;
		padding: 3px 10px;
		border-radius: 999px;
		border: 2px solid var(--ui-border, #2b0f54);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.76rem;
		box-shadow: 2px 2px 0 var(--ui-border, #2b0f54);
	}

	.ex-body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 16px 18px 18px;
	}

	.ex-diff-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-width: 0;
	}

	.ex-problem {
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.9rem;
		color: var(--ui-muted, #6b4718);
	}

	.ex-diff {
		margin: 0;
		padding: 8px 10px;
		border-radius: 8px;
		background: var(--ui-bg, #fff5ed);
		border: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		font-size: 0.86rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.ex-diff s {
		color: var(--ui-muted, #6b4718);
		text-decoration: line-through 2px;
	}

	.ex-arrow {
		color: var(--ui-ink, #2b0f54);
		font-weight: normal;
	}

	.ex-fix h3 {
		margin: 0 0 4px;
		font-size: 1.25rem;
	}

	.ex-fix h3 a {
		text-decoration: none;
	}

	.ex-fix h3 a:hover {
		text-decoration: underline 2px;
	}

	.ex-fix p {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.48;
		color: var(--ui-muted, #6b4718);
	}

	.ex-actions {
		margin-top: auto;
		padding-top: 6px;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.ex-actions :global(.ui-btn-outline:not(.has-wobble)) {
		background: var(--ui-surface, #ffffff);
	}

	.ex-actions :global(.ui-btn) {
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		filter: drop-shadow(2px 2px 0 var(--ui-border, #2b0f54));
		transition:
			transform 320ms ease-out,
			filter 140ms ease-out,
			background-color 150ms ease;
		transition-timing-function: linear(0, 0.45 15%, 1.08 35%, 0.97 55%, 1.01 75%, 1), ease-out, ease;
	}

	.ex-actions :global(.ui-btn:active:not(:disabled)) {
		transform: scale(0.95);
		filter: drop-shadow(1px 1px 0 var(--ui-border, #2b0f54));
		transition:
			transform 80ms ease-out,
			filter 80ms ease-out,
			background-color 150ms ease;
	}

	@media (max-width: 480px) {
		.ex-body {
			padding: 14px;
		}

		.ex-actions {
			flex-direction: column;
		}

		.ex-actions :global(.ui-btn) {
			width: 100%;
			min-height: 44px;
		}
	}

	@media (pointer: coarse) {
		.ex-actions :global(.ui-btn) {
			min-height: 44px;
		}
	}

	:global([data-ui-motion='reduced']) .ex-card,
	:global([data-ui-motion='reduced']) .ex-media img,
	:global([data-ui-motion='reduced']) .ex-actions :global(.ui-btn) {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.ex-card,
		.ex-media img,
		.ex-actions :global(.ui-btn) {
			transition: none;
		}
	}
</style>
