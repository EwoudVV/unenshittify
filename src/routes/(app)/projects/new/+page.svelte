<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import EmojiInlineInput from '#lib/components/EmojiInlineInput.svelte';
	import EmojiText from '#lib/components/EmojiText.svelte';
	import { savePitchDraft } from '#lib/pitchDraft.ts';
	import { TIERS, type TierNumber } from '#lib/review.ts';
	import { formatDuration } from '#lib/time.ts';
	import Alert from '#ui/Alert.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import DropdownMenu, { type DropdownMenuItem } from '#ui/DropdownMenu.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Popover from '#ui/Popover.svelte';
	import '#ui/tokens.css';
	import { tick } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let name = $state('');
	let kind = $state<'software' | 'hardware'>('software');
	let tier = $state<'' | 'tier1' | 'tier2' | 'tier3'>('');
	let description = $state('');
	let replacesWhat = $state('');
	let whatGotWorse = $state('');
	let gotWorseLink = $state('');
	let demoUrl = $state('');
	let repoUrl = $state('');
	let hackatimeProject = $state('');
	let coverImageUrl = $state('');

	let initialized = false;
	$effect(() => {
		if (initialized) return;
		initialized = true;
		const v = form?.values;
		if (v) {
			name = v.name ?? '';
			kind = v.kind === 'hardware' ? 'hardware' : 'software';
			tier = v.tier === 'tier1' || v.tier === 'tier2' || v.tier === 'tier3' ? v.tier : '';
			description = v.description ?? '';
			replacesWhat = v.replacesWhat ?? '';
			whatGotWorse = v.whatGotWorse ?? '';
			gotWorseLink = v.gotWorseLink ?? '';
			demoUrl = v.demoUrl ?? '';
			repoUrl = v.repoUrl ?? '';
			hackatimeProject = v.hackatimeProject ?? '';
		}
	});

	// In-place editing
	type EditableField = 'name' | 'description' | 'replacesWhat' | 'whatGotWorse';
	let editingField = $state<EditableField | null>(null);

	// Flyouts
	let demoOverlayOpen = $state(false);
	let demoDraftUrl = $state('');
	let repoOverlayOpen = $state(false);
	let repoDraftUrl = $state('');
	let sourceOverlayOpen = $state(false);
	let sourceDraftUrl = $state('');
	let hackatimeOverlayOpen = $state(false);
	let hackatimeFilter = $state('');
	let tierOverlayOpen = $state(false);

	const TIER_NUMBERS: TierNumber[] = [1, 2, 3, 4];
	const selectedTierNumber = $derived<TierNumber | null>(
		tier ? (Number(tier.replace('tier', '')) as TierNumber) : null
	);

	// First-visitor tip flyout for switching software/hardware
	const KIND_TIP_KEY = 'unenshittify:seen-kind-tip';
	let showKindTip = $state(false);
	let kindAnchorEl = $state<HTMLElement | undefined>(undefined);

	function dismissKindTip() {
		showKindTip = false;
		if (typeof window !== 'undefined') {
			try {
				window.localStorage.setItem(KIND_TIP_KEY, '1');
			} catch {
				// ignore storage errors
			}
		}
	}

	$effect(() => {
		if (typeof window === 'undefined') return;
		try {
			if (!window.localStorage.getItem(KIND_TIP_KEY)) {
				showKindTip = true;
			}
		} catch {
			showKindTip = true;
		}
	});

	$effect(() => {
		if (!showKindTip || !kindAnchorEl || typeof window === 'undefined') return;

		let inViewport = false;
		let windowFocused =
			document.visibilityState === 'visible' &&
			(typeof document.hasFocus !== 'function' || document.hasFocus());
		let activeViewedMs = 0;

		const io = new IntersectionObserver(
			(entries) => {
				inViewport = Boolean(entries[0]?.isIntersecting);
			},
			{ threshold: 0.5 }
		);
		io.observe(kindAnchorEl);

		const syncFocus = () => {
			windowFocused =
				document.visibilityState === 'visible' &&
				(typeof document.hasFocus !== 'function' || document.hasFocus());
		};
		window.addEventListener('focus', syncFocus);
		window.addEventListener('blur', syncFocus);
		document.addEventListener('visibilitychange', syncFocus);

		const timer = setInterval(() => {
			if (inViewport && windowFocused) {
				activeViewedMs += 200;
				if (activeViewedMs >= 3000) {
					dismissKindTip();
				}
			}
		}, 200);

		return () => {
			clearInterval(timer);
			io.disconnect();
			window.removeEventListener('focus', syncFocus);
			window.removeEventListener('blur', syncFocus);
			document.removeEventListener('visibilitychange', syncFocus);
		};
	});
	let coverInputEl = $state<HTMLInputElement | undefined>(undefined);
	let uploadingCover = $state(false);
	let coverError = $state('');
	let creating = $state(false);

	let hackatimeOptions = $state<Array<{ name: string; seconds: number }>>([]);
	let hackatimeLoading = $state(true);

	$effect(() => {
		let cancelled = false;
		const promise = data.hackatimeOptions;
		hackatimeLoading = true;
		Promise.resolve(promise)
			.then((opts) => {
				if (!cancelled) {
					hackatimeOptions = opts ?? [];
					hackatimeLoading = false;
				}
			})
			.catch(() => {
				if (!cancelled) {
					hackatimeOptions = [];
					hackatimeLoading = false;
				}
			});
		return () => {
			cancelled = true;
		};
	});

	const selectedHackatimeSet = $derived(
		new Set(
			hackatimeProject
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean)
		)
	);
	const selectedHackatimeList = $derived(Array.from(selectedHackatimeSet));
	const filteredHackatime = $derived.by(() => {
		const q = hackatimeFilter.trim().toLowerCase();
		if (!q) return hackatimeOptions;
		return hackatimeOptions.filter((p) => p.name.toLowerCase().includes(q));
	});

	function startEdit(field: EditableField) {
		editingField = field;
	}

	function commitEdit(field: EditableField, rawValue: string) {
		if (editingField !== field) return;
		const val = rawValue.replace(/\r/g, '').trim();
		if (field === 'name') name = val;
		else if (field === 'description') description = val;
		else if (field === 'replacesWhat') replacesWhat = val;
		else whatGotWorse = val;
		editingField = null;
	}

	function handleHackatimeClick(e: MouseEvent, optName: string) {
		if (e.shiftKey) {
			const next = new Set(selectedHackatimeSet);
			if (next.has(optName)) next.delete(optName);
			else next.add(optName);
			hackatimeProject = Array.from(next).join(', ');
			return;
		}
		hackatimeProject = optName;
		hackatimeOverlayOpen = false;
	}

	async function uploadCoverFile(file: File) {
		coverError = '';
		uploadingCover = true;
		try {
			const fd = new FormData();
			fd.append('cover', file);
			const res = await fetch('?/uploadCover', { method: 'POST', body: fd });
			const parsed = deserialize(await res.text());
			if (parsed.type === 'success' && parsed.data && typeof parsed.data.coverUrl === 'string') {
				coverImageUrl = parsed.data.coverUrl;
			} else if (
				parsed.type === 'failure' &&
				parsed.data &&
				typeof parsed.data.coverError === 'string'
			) {
				coverError = parsed.data.coverError;
			} else {
				coverError = 'couldnt upload cover image.';
			}
		} catch {
			coverError = 'couldnt upload cover image.';
		} finally {
			uploadingCover = false;
		}
	}

	const menuItems = $derived<DropdownMenuItem[]>([
		{
			id: 'toggle-kind',
			label: kind === 'software' ? 'switch to hardware' : 'switch to software',
			icon: 'repeat'
		},
		{
			id: 'back',
			label: 'all projects',
			icon: 'arrow-left',
			href: '/projects'
		}
	]);

	const formErrors = $derived<Partial<Record<string, string>>>(form?.errors ?? {});
	const firstError = $derived(Object.values(formErrors).find(Boolean));
</script>

<svelte:head>
	<title>new project · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<input
		bind:this={coverInputEl}
		class="sr-only-input"
		type="file"
		accept="image/png,image/jpeg,image/webp"
		onchange={(e) => {
			const file = e.currentTarget.files?.[0];
			if (file) void uploadCoverFile(file);
			e.currentTarget.value = '';
		}}
	/>

	<div class="top-cover-wrap">
		<a href="/projects" class="cover-back-btn">
			<Icon name="arrow-left" size={14} />
			<span>back to projects</span>
		</a>
		<button
			type="button"
			class="top-cover"
			class:is-uploading={uploadingCover}
			onclick={() => coverInputEl?.click()}
			aria-label="upload cover image"
		>
		<div class="cover-visual">
			{#if coverImageUrl}
				<img src={coverImageUrl} alt="cover preview" />
			{:else}
				<div class="skeleton-cover" aria-hidden="true">
					<div class="skeleton-cover-badge">
						<Icon name="image" size={20} />
						<span>{uploadingCover ? 'uploading...' : 'click to add cover image'}</span>
					</div>
				</div>
			{/if}
		</div>

		<div class="cover-upload-overlay" aria-hidden="true">
			<span class="cover-upload-pill">
				<Icon name="image" size={18} />
				<span>{uploadingCover ? 'uploading...' : coverImageUrl ? 'change cover image' : 'upload cover image'}</span>
			</span>
		</div>

		<div class="cover-seam">
			<DitherEdge
				side="bottom"
				bgColor="transparent"
				color="var(--ui-bg, #fff5ed)"
				cellSize={6}
				rows={18}
				layers={5}
				seed={77}
			/>
		</div>
		</button>
	</div>

	<div class="part header-part">
		{#if coverError}
			<Alert variant="danger">{coverError}</Alert>
		{/if}
		{#if firstError}
			<Alert variant="danger">{firstError}</Alert>
		{/if}

		<div class="title-row">
			<div class="title-editable-wrap">
				{#if editingField === 'name'}
					<EmojiInlineInput
						tag="h1"
						class="inline-editing"
						value={name}
						oncommit={(val) => commitEdit('name', val)}
						oncancel={() => (editingField = null)}
					/>
				{:else}
					<h1 class="editable-target">
						<button
							type="button"
							class="inline-edit-trigger"
							class:is-empty={!name}
							onclick={() => startEdit('name')}
						>
							{#if name}
								<span><EmojiText text={name} /></span>
							{:else}
								<span class="skel-inline skel-title">project name...</span>
							{/if}
							<span class="hover-pencil" aria-hidden="true">
								<Icon name="pencil" size={16} />
							</span>
						</button>
					</h1>
				{/if}
			</div>

			<div class="title-actions">
				{#if kind === 'software'}
					<Popover bind:open={demoOverlayOpen} placement="bottom" align="end" torn>
						{#snippet trigger({ open, controls })}
							<button
								type="button"
								class="repo-btn"
								class:is-missing={!demoUrl}
								aria-expanded={open}
								aria-controls={controls}
								onclick={() => {
									demoDraftUrl = demoUrl;
									demoOverlayOpen = !demoOverlayOpen;
								}}
							>
								<Icon name="external-link" size={16} />
								<span>{demoUrl ? 'demo set' : 'add demo'}</span>
							</button>
						{/snippet}
						<form
							onsubmit={(e) => {
								e.preventDefault();
								demoUrl = demoDraftUrl.trim();
								demoOverlayOpen = false;
							}}
							class="flyout-form"
						>
							<span class="flyout-label">demo url</span>
							<Input type="url" size="sm" placeholder="https://..." bind:value={demoDraftUrl} />
							<div class="flyout-actions">
								{#if demoUrl}
									<Button
										variant="outline"
										size="sm"
										onclick={() => {
											demoUrl = '';
											demoOverlayOpen = false;
										}}
									>
										clear
									</Button>
								{/if}
								<Button variant="outline" size="sm" onclick={() => (demoOverlayOpen = false)}>
									cancel
								</Button>
								<Button type="submit" variant="primary" size="sm">done</Button>
							</div>
						</form>
					</Popover>

					<Popover bind:open={hackatimeOverlayOpen} placement="bottom" align="end" torn>
						{#snippet trigger({ open, controls })}
							<button
								type="button"
								class="repo-btn"
								class:is-missing={!hackatimeProject}
								aria-expanded={open}
								aria-controls={controls}
								onclick={() => {
									hackatimeFilter = '';
									hackatimeOverlayOpen = !hackatimeOverlayOpen;
								}}
							>
								<Icon name="clock" size={16} />
								<span>
									{#if selectedHackatimeList.length > 1}
										{selectedHackatimeList.length} hackatime projects
									{:else if selectedHackatimeList.length === 1}
										{selectedHackatimeList[0]}
									{:else}
										add hackatime
									{/if}
								</span>
							</button>
						{/snippet}
						<div class="flyout-form">
							<span class="flyout-label">hackatime project</span>
							<Input size="sm" placeholder="filter projects..." bind:value={hackatimeFilter} />
							<div class="hackatime-list">
								{#if hackatimeLoading}
									<p class="hackatime-empty">loading projects...</p>
								{:else}
									{#each filteredHackatime as opt (opt.name)}
										<button
											type="button"
											class="hackatime-opt"
											class:is-selected={selectedHackatimeSet.has(opt.name)}
											onclick={(e) => handleHackatimeClick(e, opt.name)}
										>
											<span class="hackatime-name">{opt.name}</span>
											<span class="hackatime-time">{formatDuration(opt.seconds)}</span>
										</button>
									{:else}
										<p class="hackatime-empty">no matching projects</p>
									{/each}
								{/if}
							</div>
							<span class="flyout-hint">hold shift + click to select multiple</span>
							{#if hackatimeProject}
								<div class="flyout-actions">
									<Button
										variant="outline"
										size="sm"
										onclick={() => {
											hackatimeProject = '';
											hackatimeOverlayOpen = false;
										}}
									>
										clear
									</Button>
									<Button
										variant="primary"
										size="sm"
										onclick={() => (hackatimeOverlayOpen = false)}
									>
										done
									</Button>
								</div>
							{/if}
						</div>
					</Popover>
				{/if}

				<Popover bind:open={repoOverlayOpen} placement="bottom" align="end" torn>
					{#snippet trigger({ open, controls })}
						<button
							type="button"
							class="repo-btn"
							class:is-missing={!repoUrl}
							aria-expanded={open}
							aria-controls={controls}
							onclick={() => {
								repoDraftUrl = repoUrl;
								repoOverlayOpen = !repoOverlayOpen;
							}}
						>
							<Icon name="code" size={16} />
							<span>{repoUrl ? 'repo set' : 'add repo'}</span>
						</button>
					{/snippet}
					<form
						onsubmit={(e) => {
							e.preventDefault();
							repoUrl = repoDraftUrl.trim();
							repoOverlayOpen = false;
						}}
						class="flyout-form"
					>
						<span class="flyout-label">repository url</span>
						<Input
							type="url"
							size="sm"
							placeholder="https://github.com/..."
							bind:value={repoDraftUrl}
						/>
						<div class="flyout-actions">
							{#if repoUrl}
								<Button
									variant="outline"
									size="sm"
									onclick={() => {
										repoUrl = '';
										repoOverlayOpen = false;
									}}
								>
									clear
								</Button>
							{/if}
							<Button variant="outline" size="sm" onclick={() => (repoOverlayOpen = false)}>
								cancel
							</Button>
							<Button type="submit" variant="primary" size="sm">done</Button>
						</div>
					</form>
				</Popover>

				<DropdownMenu
					items={menuItems}
					placement="bottom-end"
					size="sm"
					label="project options"
					onSelect={(item) => {
						if (item.id === 'toggle-kind') {
							kind = kind === 'software' ? 'hardware' : 'software';
						} else if (item.href) {
							void goto(item.href);
						}
					}}
				>
					{#snippet trigger()}
						<span class="more-btn" aria-hidden="true">
							<Icon name="more-horizontal" size={16} />
						</span>
					{/snippet}
				</DropdownMenu>
			</div>
		</div>

		<div class="badge-row">
			<div class="kind-tip-wrap" bind:this={kindAnchorEl}>
				<button
					type="button"
					class="kind-toggle-pill"
					onclick={() => {
						kind = kind === 'software' ? 'hardware' : 'software';
						dismissKindTip();
					}}
					title="Click to switch between software and hardware"
				>
					<Badge variant="outline" size="sm">{kind}</Badge>
				</button>

				{#if showKindTip}
					<div class="kind-tip-flyout" role="status">
						<span>tip: click here to switch to {kind === 'software' ? 'hardware' : 'software'}</span>
						<button
							type="button"
							class="kind-tip-close"
							aria-label="dismiss tip"
							onclick={dismissKindTip}
						>
							×
						</button>
					</div>
				{/if}
			</div>

			<Popover bind:open={tierOverlayOpen} placement="bottom" align="start" torn>
				{#snippet trigger({ open, controls })}
					<button
						type="button"
						class="kind-toggle-pill"
						aria-expanded={open}
						aria-controls={controls}
						onclick={() => (tierOverlayOpen = !tierOverlayOpen)}
					>
						{#if selectedTierNumber}
							<Badge variant="outline" size="sm">tier {selectedTierNumber}</Badge>
						{:else}
							<span class="skel-pill tier-empty-pill">
								<Icon name="label" size={12} />
								<span>pick tier</span>
							</span>
						{/if}
					</button>
				{/snippet}
				<div class="flyout-form tier-flyout">
					<span class="flyout-label">target tier</span>
					<div class="tier-list">
						{#each TIER_NUMBERS as n (n)}
							{#if n === 4}
								<a
									href="/projects/pitch/new"
									class="tier-opt"
									onclick={() => {
										tierOverlayOpen = false;
										savePitchDraft({
											name,
											kind,
											description,
											replacesWhat,
											whatGotWorse,
											links: [gotWorseLink, repoUrl, demoUrl]
										});
									}}
								>
									<span class="tier-opt-top">
										<span class="tier-opt-name">tier 4</span>
										<span class="tier-opt-rate">{TIERS[n].rate} rolls/hr →</span>
									</span>
									<span class="tier-opt-hint">
										{TIERS[n].hint} · opens the pitch page with what you typed
									</span>
								</a>
							{:else}
								{@const value = `tier${n}` as 'tier1' | 'tier2' | 'tier3'}
								<button
									type="button"
									class="tier-opt"
									class:is-selected={tier === value}
									onclick={() => {
										tier = value;
										tierOverlayOpen = false;
									}}
								>
									<span class="tier-opt-top">
										<span class="tier-opt-name">tier {n}</span>
										<span class="tier-opt-rate">{TIERS[n].rate} rolls/hr</span>
									</span>
									<span class="tier-opt-hint">{TIERS[n].hint}</span>
								</button>
							{/if}
						{/each}
					</div>
					<span class="flyout-hint">reviewers confirm the tier when you ship</span>
					{#if tier}
						<div class="flyout-actions">
							<Button
								variant="outline"
								size="sm"
								onclick={() => {
									tier = '';
									tierOverlayOpen = false;
								}}
							>
								clear
							</Button>
						</div>
					{/if}
				</div>
			</Popover>

			<span class="skel-pill">not shipped yet</span>
		</div>

		{#if editingField === 'description'}
			<EmojiInlineInput
				class="project-desc inline-editing"
				value={description}
				multiline
				oncommit={(val) => commitEdit('description', val)}
				oncancel={() => (editingField = null)}
			/>
		{:else}
			<p class="project-desc editable-target">
				<button
					type="button"
					class="inline-edit-trigger"
					class:is-empty={!description}
					onclick={() => startEdit('description')}
				>
					{#if description}
						<span><EmojiText text={description} /></span>
					{:else}
						<span class="skel-line-group">
							<span class="skel-bar" style:width="260px"></span>
							<span class="skel-hint-text">add a description...</span>
						</span>
					{/if}
					<span class="hover-pencil" aria-hidden="true">
						<Icon name="pencil" size={14} />
					</span>
				</button>
			</p>
		{/if}

		<div class="main-cards-grid">
			<div class="replaces-card is-split">
				<div class="replaces-section">
					<span class="replaces-head">
						<Icon name="repeat" size={16} />
						<span>replaces</span>
					</span>
					{#if editingField === 'replacesWhat'}
						<EmojiInlineInput
							class="replaces-v inline-editing"
							value={replacesWhat}
							oncommit={(val) => commitEdit('replacesWhat', val)}
							oncancel={() => (editingField = null)}
						/>
					{:else}
						<p class="replaces-v editable-target">
							<button
								type="button"
								class="inline-edit-trigger"
								class:is-empty={!replacesWhat}
								onclick={() => startEdit('replacesWhat')}
							>
								{#if replacesWhat}
									<span><EmojiText text={replacesWhat} /></span>
								{:else}
									<span class="skel-bar" style:width="170px"></span>
								{/if}
								<span class="hover-pencil" aria-hidden="true">
									<Icon name="pencil" size={14} />
								</span>
							</button>
						</p>
					{/if}
				</div>

				<svg
					class="replaces-divider-svg"
					viewBox="0 0 200 8"
					preserveAspectRatio="none"
					aria-hidden="true"
				>
					<path d="M0 4 C45 2.4 115 5.6 200 4" />
				</svg>

				<div class="replaces-section">
					<div class="section-head-row">
						<span class="replaces-head">
							<Icon name="warning-diamond" size={16} />
							<span>what got worse</span>
						</span>
						<Popover bind:open={sourceOverlayOpen} placement="bottom" align="end" torn>
							{#snippet trigger({ open, controls })}
								<button
									type="button"
									class="source-btn"
									class:is-empty={!gotWorseLink}
									aria-expanded={open}
									aria-controls={controls}
									onclick={() => {
										sourceDraftUrl = gotWorseLink;
										sourceOverlayOpen = !sourceOverlayOpen;
									}}
								>
									<Icon name="link" size={14} />
									<span>{gotWorseLink ? 'source set' : 'add source'}</span>
								</button>
							{/snippet}
							<form
								onsubmit={(e) => {
									e.preventDefault();
									gotWorseLink = sourceDraftUrl.trim();
									sourceOverlayOpen = false;
								}}
								class="flyout-form"
							>
								<span class="flyout-label">source url</span>
								<Input type="url" size="sm" placeholder="https://..." bind:value={sourceDraftUrl} />
								<div class="flyout-actions">
									{#if gotWorseLink}
										<Button
											variant="outline"
											size="sm"
											onclick={() => {
												gotWorseLink = '';
												sourceOverlayOpen = false;
											}}
										>
											clear
										</Button>
									{/if}
									<Button variant="outline" size="sm" onclick={() => (sourceOverlayOpen = false)}>
										cancel
									</Button>
									<Button type="submit" variant="primary" size="sm">done</Button>
								</div>
							</form>
						</Popover>
					</div>

					{#if editingField === 'whatGotWorse'}
						<EmojiInlineInput
							class="replaces-v is-body inline-editing"
							value={whatGotWorse}
							multiline
							oncommit={(val) => commitEdit('whatGotWorse', val)}
							oncancel={() => (editingField = null)}
						/>
					{:else}
						<p class="replaces-v is-body editable-target">
							<button
								type="button"
								class="inline-edit-trigger"
								class:is-empty={!whatGotWorse}
								onclick={() => startEdit('whatGotWorse')}
							>
								{#if whatGotWorse}
									<span><EmojiText text={whatGotWorse} /></span>
								{:else}
									<span class="skel-bar" style:width="210px"></span>
								{/if}
								<span class="hover-pencil" aria-hidden="true">
									<Icon name="pencil" size={14} />
								</span>
							</button>
						</p>
					{/if}
				</div>
			</div>

			<div class="ship-panel">
				<Card paper seed={12} padding="md" wobble="always">
					<form
						method="POST"
						action="?/create"
						class="create-card"
						use:enhance={() => {
							creating = true;
							return async ({ update }) => {
								creating = false;
								await update();
							};
						}}
					>
						<input type="hidden" name="name" value={name} />
						<input type="hidden" name="kind" value={kind} />
						<input type="hidden" name="tier" value={tier} />
						<input type="hidden" name="description" value={description} />
						<input type="hidden" name="replacesWhat" value={replacesWhat} />
						<input type="hidden" name="whatGotWorse" value={whatGotWorse} />
						<input type="hidden" name="gotWorseLink" value={gotWorseLink} />
						<input type="hidden" name="demoUrl" value={demoUrl} />
						<input type="hidden" name="repoUrl" value={repoUrl} />
						<input type="hidden" name="hackatimeProject" value={hackatimeProject} />
						<input type="hidden" name="coverImageUrl" value={coverImageUrl} />

						<p class="note">click any field on the page to fill it in:</p>
						<ul class="create-status-list">
							<li class:is-done={Boolean(name.trim())}>
								<Icon name={name.trim() ? 'check' : 'pencil'} size={14} />
								<span>project title</span>
							</li>
							<li class:is-done={Boolean(description.trim())}>
								<Icon name={description.trim() ? 'check' : 'pencil'} size={14} />
								<span>description</span>
							</li>
							<li class:is-done={Boolean(replacesWhat.trim())}>
								<Icon name={replacesWhat.trim() ? 'check' : 'pencil'} size={14} />
								<span>what it replaces</span>
							</li>
							<li class:is-done={Boolean(whatGotWorse.trim())}>
								<Icon name={whatGotWorse.trim() ? 'check' : 'pencil'} size={14} />
								<span>what got worse</span>
							</li>
							<li class:is-done={Boolean(repoUrl.trim())}>
								<Icon name={repoUrl.trim() ? 'check' : 'link'} size={14} />
								<span>repository link</span>
							</li>
							<li class:is-done={Boolean(tier)}>
								<Icon name={tier ? 'check' : 'label'} size={14} />
								<span>
									{selectedTierNumber ? `target tier (tier ${selectedTierNumber})` : 'target tier'}
								</span>
							</li>
						</ul>

						<Button
							type="submit"
							variant="primary"
							wobble="interact"
							loading={creating}
							disabled={!name.trim()}
						>
							create project
						</Button>
					</form>
				</Card>
			</div>
		</div>
	</div>

	<hr class="perf" />

	<section class="part skel-activity" aria-hidden="true">
		<h2>activity</h2>
		<ol class="skel-timeline">
			<li class="jt-item">
				<div class="jt-rail">
					<span class="jt-icon"><Icon name="git-commit" size={18} /></span>
					<div class="jt-line-wrap">
						<svg class="jt-line-svg" viewBox="0 0 12 100" preserveAspectRatio="none">
							<path d="M6 0 C7.1 30 4.9 70 6 100" />
						</svg>
					</div>
				</div>
				<div class="jt-body">
					<div class="skel-bar" style:width="180px" style:height="16px"></div>
					<div class="skel-bar" style:width="120px" style:height="11px" style:margin-top="6px"></div>
					<div class="skel-torn-card">
						<Card torn tornEdges={['top', 'right', 'bottom', 'left']} paper padding="md" seed={99}>
							<div class="skel-stack">
								<div class="skel-bar" style:width="82%"></div>
								<div class="skel-bar" style:width="56%"></div>
							</div>
						</Card>
					</div>
				</div>
			</li>
			<li class="jt-item">
				<div class="jt-rail">
					<span class="jt-icon"><Icon name="folder-plus" size={18} /></span>
				</div>
				<div class="jt-body">
					<div class="skel-bar" style:width="140px; height: 14px;"></div>
				</div>
			</li>
		</ol>
	</section>
</div>

<style>
	.sr-only-input {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		border: 0;
	}

	.top-cover-wrap {
		position: relative;
		width: 100%;
	}

	.cover-back-btn {
		position: absolute;
		top: 24px;
		left: 20px;
		z-index: 6;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 11px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: color-mix(in srgb, var(--ui-bg, #fff5ed) 92%, transparent);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.85rem;
		line-height: 1.2;
		text-decoration: none;
		box-shadow: 0 2px 8px rgba(35, 11, 71, 0.14);
		transition:
			background-color 0.14s ease,
			transform 0.14s ease;
	}

	.cover-back-btn:hover {
		background: var(--ui-surface, #ffffff);
		transform: translateY(-1px);
	}

	.top-cover {
		position: relative;
		display: block;
		width: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		aspect-ratio: 21 / 9;
		min-height: 200px;
		max-height: 310px;
		overflow: hidden;
		background: var(--ui-surface-muted, #f1e6dc);
		cursor: pointer;
	}

	.cover-visual {
		width: 100%;
		height: 100%;
		transition:
			filter 0.2s ease,
			transform 0.2s ease;
	}

	.top-cover:hover .cover-visual,
	.top-cover:focus-visible .cover-visual,
	.top-cover.is-uploading .cover-visual {
		filter: blur(6px) brightness(0.85);
		transform: scale(1.03);
	}

	.cover-visual img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.skeleton-cover {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		padding-bottom: 44px;
		background: var(--ui-surface-muted, #f1e6dc);
		color: var(--ui-muted);
	}

	.skeleton-cover-badge {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 14px;
		border: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		border-radius: 8px;
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
	}

	.cover-upload-overlay {
		position: absolute;
		inset: 0 0 42px 0;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: center;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.18s ease;
	}

	.top-cover:hover .cover-upload-overlay,
	.top-cover:focus-visible .cover-upload-overlay,
	.top-cover.is-uploading .cover-upload-overlay {
		opacity: 1;
	}

	.cover-upload-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 14px;
		border-radius: 8px;
		border: 2px solid var(--ui-border, #230b47);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
	}

	.cover-seam {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -2px;
		pointer-events: none;
		z-index: 2;
	}

	.cover-seam :global(.ui-dither-edge) {
		margin: 0;
	}

	.header-part {
		position: relative;
		z-index: 3;
		margin-top: -2px;
		padding-top: 12px;
		padding-bottom: 24px;
		background: var(--ui-bg, #fff5ed);
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.title-editable-wrap {
		min-width: 0;
		flex: 1 1 auto;
	}

	h1 {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.editable-target {
		display: block;
	}

	.inline-edit-trigger {
		display: inline-flex;
		align-items: baseline;
		gap: 8px;
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		user-select: none;
		-webkit-user-select: none;
		max-width: 100%;
	}

	.inline-edit-trigger.is-empty {
		color: var(--ui-muted);
		font-weight: normal;
	}

	.hover-pencil {
		display: inline-flex;
		align-items: center;
		color: var(--ui-muted);
		opacity: 0;
		flex: none;
		transition: opacity 0.14s ease;
	}

	.inline-edit-trigger:hover .hover-pencil,
	.inline-edit-trigger:focus-visible .hover-pencil {
		opacity: 0.78;
	}

	.title-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		flex: none;
	}

	.repo-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 12px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.88rem;
		line-height: 1.2;
		cursor: pointer;
	}

	.repo-btn.is-missing {
		border-style: dashed;
		color: var(--ui-muted);
	}

	.more-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		line-height: 1;
	}

	.badge-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.kind-tip-wrap {
		position: relative;
		display: inline-flex;
		align-items: center;
	}

	.kind-toggle-pill {
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
	}

	.kind-tip-flyout {
		position: absolute;
		left: 0;
		top: calc(100% + 8px);
		z-index: 30;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 6px 10px;
		border: 2px solid var(--ui-border, #230b47);
		border-radius: 7px;
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-size: 0.8rem;
		white-space: nowrap;
		box-shadow: 0 6px 14px rgba(35, 11, 71, 0.16);
	}

	.kind-tip-flyout::before {
		content: '';
		position: absolute;
		left: 14px;
		top: -6px;
		width: 8px;
		height: 8px;
		background: var(--ui-accent, #ffbfea);
		border-left: 2px solid var(--ui-border, #230b47);
		border-top: 2px solid var(--ui-border, #230b47);
		transform: rotate(45deg);
	}

	.kind-tip-close {
		border: 0;
		background: transparent;
		color: inherit;
		font-size: 1rem;
		line-height: 1;
		padding: 0 2px;
		cursor: pointer;
	}

	/* Static, non-animating skeleton primitives */
	.skel-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 9px;
		border-radius: var(--ui-radius-pill, 9999px);
		border: 1.5px dashed var(--ui-border-soft, #d5c6bd);
		background: var(--ui-surface-muted, #f1e6dc);
		color: var(--ui-muted);
		font-size: 0.78rem;
		opacity: 0.7;
	}

	.tier-empty-pill {
		opacity: 0.9;
		transition:
			border-color 0.14s ease,
			color 0.14s ease;
	}

	.kind-toggle-pill:hover .tier-empty-pill,
	.kind-toggle-pill:focus-visible .tier-empty-pill {
		border-color: var(--ui-border, #230b47);
		color: var(--ui-ink, #2b0f54);
	}

	.tier-flyout {
		min-width: 280px;
		max-width: 320px;
	}

	.tier-list {
		display: grid;
		gap: 4px;
	}

	.tier-opt {
		display: grid;
		gap: 2px;
		width: 100%;
		padding: 7px 9px;
		border: 1.5px solid transparent;
		border-radius: 6px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}

	.tier-opt:hover,
	.tier-opt.is-selected {
		background: var(--ui-selected-bg, color-mix(in srgb, var(--ui-accent) 25%, #ffffff));
		border-color: var(--ui-border-soft, #d5c6bd);
	}

	.tier-opt-top {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.tier-opt-name {
		font-family: var(--ui-font-heading);
		font-size: 0.88rem;
		color: var(--ui-ink, #2b0f54);
	}

	.tier-opt-rate {
		flex: none;
		font-size: 0.76rem;
		color: var(--ui-muted);
	}

	.tier-opt-hint {
		font-size: 0.75rem;
		line-height: 1.35;
		color: var(--ui-muted);
	}

	.skel-bar {
		display: block;
		height: 13px;
		max-width: 100%;
		border-radius: 5px;
		background: var(--ui-surface-muted, #f1e6dc);
		border: 1px dashed var(--ui-border-soft, #d5c6bd);
	}

	.skel-line-group {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.skel-hint-text {
		font-size: 0.88rem;
		color: var(--ui-muted);
		font-style: italic;
	}

	.skel-title {
		color: var(--ui-muted);
		opacity: 0.7;
	}

	.project-desc {
		margin: 0;
		font-size: 1rem;
		line-height: 1.55;
		overflow-wrap: anywhere;
	}

	.main-cards-grid {
		margin-top: 6px;
		display: grid;
		grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		gap: 20px;
		align-items: stretch;
	}

	.replaces-card {
		width: 100%;
		height: 100%;
		border-radius: 8px;
		background: var(--ui-surface-muted, #f1e6dc);
		border: 1.5px solid var(--ui-border-soft, #d5c6bd);
	}

	.replaces-card.is-split {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: 1fr auto 1fr;
		gap: 0;
		padding: 0;
	}

	.replaces-section {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 6px;
		padding: 14px 18px;
	}

	.replaces-divider-svg {
		display: block;
		width: 100%;
		height: 8px;
		overflow: visible;
	}

	.replaces-divider-svg path {
		fill: none;
		stroke: var(--ui-border-soft, #d5c6bd);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.section-head-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.replaces-head {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-family: var(--ui-font-heading);
		font-size: 0.96rem;
		color: var(--ui-muted);
	}

	.replaces-v {
		margin: 0;
		color: var(--ui-ink);
		font-size: 1.05rem;
		font-weight: 600;
		line-height: 1.45;
		overflow-wrap: anywhere;
	}

	.replaces-v.is-body {
		font-size: 0.95rem;
		font-weight: normal;
	}

	.source-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 9px;
		border: 1.5px solid var(--ui-border, #230b47);
		border-radius: var(--ui-radius-sm, 7px);
		background: var(--ui-surface, #ffffff);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font-heading);
		font-size: 0.78rem;
		line-height: 1.2;
		cursor: pointer;
	}

	.source-btn.is-empty {
		border-style: dashed;
		color: var(--ui-muted);
	}

	.ship-panel {
		display: flex;
		flex-direction: column;
	}

	.ship-panel :global(.ui-card-wrap),
	.ship-panel :global(.ui-card) {
		height: 100%;
	}

	.create-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.note {
		margin: 0;
		color: var(--ui-muted);
		font-size: 0.92rem;
	}

	.create-status-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 6px;
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	.create-status-list li {
		display: flex;
		align-items: center;
		gap: 7px;
	}

	.create-status-list li.is-done {
		color: var(--ui-ink);
	}

	.flyout-form {
		display: grid;
		gap: 8px;
		min-width: 240px;
	}

	.flyout-label {
		font-family: var(--ui-font-heading);
		font-size: 0.8rem;
		color: var(--ui-muted);
	}

	.flyout-hint {
		font-size: 0.74rem;
		color: var(--ui-muted);
	}

	.flyout-actions {
		display: flex;
		justify-content: flex-end;
		gap: 6px;
	}

	.hackatime-list {
		display: grid;
		gap: 3px;
		max-height: 170px;
		overflow-y: auto;
	}

	.hackatime-opt {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		width: 100%;
		padding: 6px 8px;
		border: 1.5px solid transparent;
		border-radius: 6px;
		background: transparent;
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font);
		font-size: 0.85rem;
		text-align: left;
		cursor: pointer;
	}

	.hackatime-opt:hover,
	.hackatime-opt.is-selected {
		background: var(--ui-selected-bg, color-mix(in srgb, var(--ui-accent) 25%, #ffffff));
		border-color: var(--ui-border-soft, #d5c6bd);
	}

	.hackatime-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hackatime-time {
		flex: none;
		font-size: 0.78rem;
		color: var(--ui-muted);
	}

	.hackatime-empty {
		margin: 6px 2px;
		font-size: 0.82rem;
		color: var(--ui-muted);
	}

	.skel-activity {
		padding-top: 24px;
		padding-bottom: 28px;
		opacity: 0.65;
	}

	.skel-activity h2 {
		font-size: 2rem;
		margin-bottom: 20px;
	}

	.skel-timeline {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}

	.jt-item {
		display: grid;
		grid-template-columns: 20px minmax(0, 1fr);
		gap: 10px;
	}

	.jt-rail {
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.jt-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: var(--ui-muted);
		margin-top: 2px;
		flex: none;
	}

	.jt-line-wrap {
		position: relative;
		width: 12px;
		flex: 1;
		min-height: 12px;
		margin-top: 4px;
	}

	.jt-line-svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		overflow: visible;
	}

	.jt-line-svg path {
		fill: none;
		stroke: var(--ui-border-soft, #d5c6bd);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.jt-body {
		min-width: 0;
		padding-bottom: 14px;
	}

	.skel-torn-card {
		margin-top: 10px;
	}

	.skel-stack {
		display: grid;
		gap: 8px;
	}

	@media (max-width: 720px) {
		.main-cards-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
