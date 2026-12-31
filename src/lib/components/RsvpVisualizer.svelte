<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#ui/Icon.svelte';
	import Progress from '#ui/Progress.svelte';
	import { createSmoothedValue } from '#ui/motion.svelte.ts';
	import type { RsvpStats } from '#lib/server/rsvps.ts';

	const RSVP_GOAL = 250;

	interface Props {
		initialStats: RsvpStats;
		/** Bump this (e.g. after a form submit) to force an immediate stats refresh. */
		refreshKey?: number;
	}

	let { initialStats, refreshKey = 0 }: Props = $props();

	let polledStats = $state<RsvpStats | null>(null);
	const stats = $derived(polledStats ?? initialStats);
	let justBumped = $state(false);
	let mounted = $state(false);

	const smoothTotal = createSmoothedValue(() => (mounted ? stats.total : 0));
	const displayTotal = $derived(Math.round(smoothTotal.current));
	const pct = $derived(Math.min(100, Math.round((stats.total / RSVP_GOAL) * 100)));

	async function fetchLatestStats() {
		try {
			const res = await fetch('/api/rsvps/stats', {
				headers: { accept: 'application/json' }
			});
			if (!res.ok) return;
			const next = (await res.json()) as RsvpStats;
			if (typeof next?.total !== 'number' || !Array.isArray(next?.series)) return;
			if (next.total > stats.total) {
				justBumped = true;
				setTimeout(() => {
					justBumped = false;
				}, 650);
			}
			polledStats = next;
		} catch {
			// silent network fallback; keep showing last known counts
		}
	}

	onMount(() => {
		mounted = true;
		const id = setInterval(() => {
			if (document.visibilityState === 'visible') {
				void fetchLatestStats();
			}
		}, 15_000);
		return () => clearInterval(id);
	});

	$effect(() => {
		if (refreshKey > 0) {
			void fetchLatestStats();
		}
	});
</script>

<div class="rsvp-goal" aria-live="polite">
	<div class="rsvp-goal-head">
		<div class="rsvp-left">
			<Icon name="users-sharp" size={14} class="viz-ico" />
			<span class="rsvp-count" class:is-bumped={justBumped}>
				{displayTotal.toLocaleString()}
			</span>
			<span class="rsvp-of">/ {RSVP_GOAL.toLocaleString()} rsvps</span>
		</div>

		<span class="rsvp-pct">
			<Icon name="trending-up" size={13} />
			{pct}% of goal
		</span>
	</div>

	<Progress
		value={mounted ? Math.min(stats.total, RSVP_GOAL) : 0}
		max={RSVP_GOAL}
		variant="solid"
		thickness="sm"
		tone="accent"
		showValue={false}
	/>
</div>

<style>
	.rsvp-goal {
		--ui-accent-track: var(--ui-bg, #fff5ed);
		--ui-accent-border: var(--ui-border, #2b0f54);
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		margin-top: 12px;
		padding: 10px 12px;
		border-radius: 10px;
		border: 1.5px dashed var(--ui-border-soft, rgba(43, 15, 84, 0.2));
		background: color-mix(in srgb, var(--ui-surface-muted, #f1e6dc) 55%, transparent);
		display: flex;
		flex-direction: column;
		gap: 7px;
	}

	.rsvp-goal-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 6px 12px;
		min-width: 0;
		font-size: 0.84rem;
		color: var(--ui-ink-muted, var(--color-muted));
	}

	.rsvp-left {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}

	.rsvp-left :global(.viz-ico) {
		color: var(--ui-ink-muted, var(--color-muted));
		flex-shrink: 0;
	}

	.rsvp-count {
		font-family: var(--ui-font-body, var(--font-body));
		font-weight: normal;
		color: var(--ui-ink, var(--color-ink));
		font-variant-numeric: tabular-nums;
		transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.rsvp-count.is-bumped {
		transform: scale(1.1);
	}

	.rsvp-of {
		color: var(--ui-ink-muted, var(--color-muted));
	}

	.rsvp-pct {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		min-width: 0;
		font-family: var(--ui-font-body, var(--font-body));
		font-size: 0.8rem;
		font-weight: normal;
		color: var(--ui-ink-muted, var(--color-muted));
		font-variant-numeric: tabular-nums;
	}

	@media (max-width: 480px) {
		.rsvp-goal {
			padding: 9px 10px;
		}

		.rsvp-goal-head {
			gap: 4px 8px;
			font-size: 0.8rem;
		}
	}

	:global([data-ui-motion='reduced']) .rsvp-count {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.rsvp-count {
			transition: none;
		}
	}
</style>
