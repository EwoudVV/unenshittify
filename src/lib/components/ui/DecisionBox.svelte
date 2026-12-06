<script lang="ts">
	import type { TornEdge } from '#lib/wobble.ts';
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import type { WobbleMode } from './wobble.svelte.ts';

	interface Props {
		title?: string;
		subtitle?: string;
		variant?: 'default' | 'muted' | 'outline' | 'accent';
		padding?: 'sm' | 'md' | 'lg';
		torn?: boolean;
		tornEdges?: TornEdge[];
		tornIntensity?: number;
		seed?: number;
		paper?: boolean;
		wobble?: WobbleMode;
		confirmLabel?: string;
		cancelLabel?: string;
		confirmVariant?: 'primary' | 'danger';
		onConfirm?: () => void;
		onCancel?: () => void;
		class?: string;
		children?: Snippet;
	}

	let {
		title = 'Confirm action',
		subtitle = '',
		variant = 'default',
		padding = 'md',
		torn = false,
		tornEdges = ['bottom'],
		tornIntensity = 12,
		seed = 77,
		paper = false,
		wobble = 'off',
		confirmLabel = 'Confirm',
		cancelLabel = 'Cancel',
		confirmVariant = 'primary',
		onConfirm,
		onCancel,
		class: className = '',
		children
	}: Props = $props();
</script>

<Card
	{title}
	{subtitle}
	{variant}
	{padding}
	{torn}
	{tornEdges}
	{tornIntensity}
	{seed}
	{paper}
	{wobble}
	class="ui-decision-box {className}"
>
	{#if children}
		{@render children()}
	{/if}

	{#snippet footer()}
		<div
			class="ui-decision-actions"
			role="group"
			aria-label={title ? `${title} actions` : 'Decision actions'}
		>
			{#if cancelLabel}
				<Button size="sm" variant="outline" onclick={onCancel}>{cancelLabel}</Button>
			{/if}
			{#if confirmLabel}
				<Button size="sm" variant={confirmVariant} onclick={onConfirm}>{confirmLabel}</Button>
			{/if}
		</div>
	{/snippet}
</Card>

<style>
	.ui-decision-actions {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
</style>
