<script lang="ts">
	import type { Snippet } from 'svelte';
	import SvgIcon from './SvgIcon.svelte';
	import { ICON_CLOSE } from './builtin-icons.ts';
	import { focusTrap } from './focusTrap.ts';

	interface Props {
		open?: boolean;
		side?: 'bottom' | 'right' | 'left';
		title?: string;
		description?: string;
		closeOnBackdrop?: boolean;
		class?: string;
		footer?: Snippet;
		children: Snippet;
	}

	let {
		open = $bindable(false),
		side = 'bottom',
		title = '',
		description = '',
		closeOnBackdrop = true,
		class: className = '',
		footer,
		children
	}: Props = $props();

	const drawerId = $props.id();
	const titleId = `${drawerId}-title`;
	const descId = `${drawerId}-desc`;

	function close() {
		open = false;
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (open && e.key === 'Escape') {
			e.preventDefault();
			close();
		}
	}}
/>

{#if open}
	<div class="ui-drawer-backdrop ui-drawer-wrap-{side}">
		<button
			type="button"
			class="ui-backdrop-btn"
			aria-label="Close drawer"
			tabindex="-1"
			onclick={() => {
				if (closeOnBackdrop) close();
			}}
		></button>
		<div
			class="ui-drawer ui-drawer-{side} {className}"
			role="dialog"
			aria-modal="true"
			aria-labelledby={title ? titleId : undefined}
			aria-label={title ? undefined : 'Drawer'}
			aria-describedby={description ? descId : undefined}
			tabindex="-1"
			use:focusTrap
		>
			{#if side === 'bottom'}
				<div class="ui-drawer-handle" aria-hidden="true"></div>
			{/if}

			<div class="ui-drawer-head">
				<div class="ui-drawer-titles">
					{#if title}<h3 id={titleId} class="ui-drawer-title">{title}</h3>{/if}
					{#if description}<p id={descId} class="ui-drawer-desc">{description}</p>{/if}
				</div>
				<button type="button" class="ui-drawer-close" onclick={close} aria-label="Close drawer">
					<SvgIcon def={ICON_CLOSE} size={16} />
				</button>
			</div>

			<div class="ui-drawer-body">
				{@render children()}
			</div>

			{#if footer}
				<footer class="ui-drawer-foot">
					{@render footer()}
				</footer>
			{/if}
		</div>
	</div>
{/if}

<style>
	.ui-drawer-backdrop {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: flex;
		background: rgba(12, 8, 22, 0.56);
		backdrop-filter: blur(3px);
	}

	.ui-backdrop-btn {
		position: absolute;
		inset: 0;
		border: 0;
		padding: 0;
		background: transparent;
		cursor: default;
	}

	.ui-drawer-wrap-bottom {
		align-items: flex-end;
		justify-content: center;
	}
	.ui-drawer-wrap-right {
		justify-content: flex-end;
	}
	.ui-drawer-wrap-left {
		justify-content: flex-start;
	}

	.ui-drawer {
		position: relative;
		z-index: 1;
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		border: var(--ui-border-width, 2px) solid var(--ui-border, #2b0f54);
		display: grid;
		align-content: start;
		gap: 14px;
		padding: 18px 22px 24px;
		font-family: var(--ui-font, inherit);
		overflow-y: auto;
	}

	.ui-drawer-bottom {
		width: min(640px, 100%);
		max-height: 82dvh;
		border-bottom: 0;
		border-radius: 16px 16px 0 0;
		animation: ui-slide-up 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.ui-drawer-right {
		width: min(380px, 92vw);
		height: 100dvh;
		border-right: 0;
		border-radius: 16px 0 0 16px;
		animation: ui-slide-left 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.ui-drawer-left {
		width: min(380px, 92vw);
		height: 100dvh;
		border-left: 0;
		border-radius: 0 16px 16px 0;
		animation: ui-slide-right 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.ui-drawer-handle {
		width: 42px;
		height: 4px;
		border-radius: 9999px;
		background: var(--ui-border-soft, #d5c6bd);
		margin: -4px auto 2px;
	}

	.ui-drawer-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.ui-drawer-titles {
		display: grid;
		gap: 4px;
	}

	.ui-drawer-title {
		margin: 0;
		font-family: var(--ui-font-heading, inherit);
		font-size: 1.12rem;
		font-weight: var(--ui-heading-weight, normal);
	}

	.ui-drawer-desc {
		margin: 0;
		font-size: 0.86rem;
		color: var(--ui-muted, #6b4718);
	}

	.ui-drawer-close {
		border: 0;
		background: var(--ui-surface-muted, #f1e6dc);
		color: var(--ui-ink, #2b0f54);
		width: 28px;
		height: 28px;
		border-radius: 7px;
		font-size: 1.2rem;
		line-height: 1;
		cursor: pointer;
		flex: none;
	}

	.ui-drawer-close:focus-visible {
		outline: 2px dashed var(--ui-ring, #2b0f54);
		outline-offset: 2px;
	}

	.ui-drawer-body {
		font-size: 0.94rem;
		line-height: 1.5;
	}

	.ui-drawer-foot {
		padding-top: 12px;
		border-top: 1.5px solid var(--ui-border-soft, #d5c6bd);
		display: flex;
		justify-content: flex-end;
		gap: 8px;
	}

	@keyframes ui-slide-up {
		from {
			translate: 0 24px;
			opacity: 0;
		}
		to {
			translate: 0 0;
			opacity: 1;
		}
	}
	@keyframes ui-slide-left {
		from {
			translate: 24px 0;
			opacity: 0;
		}
		to {
			translate: 0 0;
			opacity: 1;
		}
	}
	@keyframes ui-slide-right {
		from {
			translate: -24px 0;
			opacity: 0;
		}
		to {
			translate: 0 0;
			opacity: 1;
		}
	}
</style>
