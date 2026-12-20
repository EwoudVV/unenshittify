<script lang="ts">
	import type { ShopRegion } from '@prisma/client';
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import { enhance } from '$app/forms';
	import { invalidateAll, pushState } from '$app/navigation';
	import { animateElementHeight, motionMs } from '#ui/motion.svelte.ts';
	import {
		DEFAULT_A11Y_PREFS,
		loadA11yPrefs,
		saveA11yPrefs,
		type A11yPrefs,
		type BgPreset,
		type SiteTheme
	} from '#lib/accessibility.ts';
	import { formatDate } from '#lib/ships.ts';
	import { formatRolls, REGION_LABELS, SHOP_REGIONS } from '#lib/shop.ts';
	import { authenticateAdminPasskey, registerAdminPasskey } from '#lib/webauthn.ts';
	import Alert from '#ui/Alert.svelte';
	import Avatar from '#ui/Avatar.svelte';
	import Badge from '#ui/Badge.svelte';
	import Button from '#ui/Button.svelte';
	import Card from '#ui/Card.svelte';
	import DitherEdge from '#ui/DitherEdge.svelte';
	import Icon from '#ui/Icon.svelte';
	import Input from '#ui/Input.svelte';
	import Select from '#ui/Select.svelte';
	import Switch from '#ui/Switch.svelte';
	import Tabs, { type TabItem } from '#ui/Tabs.svelte';
	import '#ui/tokens.css';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const p = $derived(data.profile);
	const fullName = $derived([p.firstName, p.lastName].filter(Boolean).join(' ') || 'Maker');

	let activeSection = $state<
		| 'account'
		| 'shipping'
		| 'accessibility'
		| 'appearance'
		| 'services'
		| 'developers'
		| 'security'
	>('account');
	let prevDataSection: string | null = null;
	let isDesktop = $state(true);
	let panelWrapEl = $state<HTMLDivElement | undefined>(undefined);
	let isPanelRolling = $state(false);
	let pendingPanelFromH: number | null = null;
	let cancelPanelRoll: (() => void) | undefined;

	$effect(() => {
		if (data.section !== prevDataSection) {
			prevDataSection = data.section;
			activeSection = data.section;
		}
	});

	function trackPanelRoll(el: HTMLElement) {
		const fromH = pendingPanelFromH;
		pendingPanelFromH = null;
		const dur = motionMs(360);
		if (fromH === null || dur <= 0 || !panelWrapEl) {
			isPanelRolling = false;
			return;
		}
		// Keep a local reference so the outgoing panel's cleanup never cancels the incoming panel's roll
		let settled = false;
		let myCancel: (() => void) | undefined;
		myCancel = animateElementHeight(
			panelWrapEl,
			el,
			fromH,
			() => {
				settled = true;
				isPanelRolling = false;
				if (myCancel && cancelPanelRoll === myCancel) cancelPanelRoll = undefined;
			},
			dur
		);
		if (!settled) {
			cancelPanelRoll = myCancel;
		}
		return () => {
			if (myCancel && cancelPanelRoll === myCancel) {
				myCancel();
				cancelPanelRoll = undefined;
			}
		};
	}

	function setSectionWithRoll(next: typeof activeSection, updateHistory: boolean) {
		if (next === activeSection) return;
		if (panelWrapEl && motionMs(360) > 0) {
			cancelPanelRoll?.();
			cancelPanelRoll = undefined;
			const startH = Math.round(panelWrapEl.offsetHeight);
			pendingPanelFromH = startH;
			panelWrapEl.style.transition = 'none';
			panelWrapEl.style.height = `${startH}px`;
			isPanelRolling = true;
		}
		activeSection = next;
		if (updateHistory) {
			pushState(next === 'account' ? '/settings' : `/settings/${next}`, {});
		}
	}

	function navigateSection(next: string) {
		setSectionWithRoll(next as typeof activeSection, true);
	}

	let passkeyName = $state('');
	let passkeyBusy = $state(false);
	let passkeyMsg = $state<{ ok: boolean; text: string } | null>(null);

	const reauthBanner = $derived.by(() => {
		if (data.passkeyReauthStatus === 'ok') {
			return { ok: true, text: 'hack club auth verified — you can register a new passkey now.' };
		}
		if (data.passkeyReauthStatus === 'mismatch') {
			return { ok: false, text: 'that hack club auth login belonged to a different account.' };
		}
		if (data.passkeyReauthStatus === 'cancelled') {
			return { ok: false, text: 'hack club auth verification was cancelled.' };
		}
		if (data.passkeyReauthStatus === 'expired' || data.passkeyReauthStatus === 'failed') {
			return { ok: false, text: 'hack club auth verification failed. please try again.' };
		}
		return null;
	});

	async function handleAddPasskey(e: SubmitEvent) {
		e.preventDefault();
		passkeyBusy = true;
		passkeyMsg = null;
		const res = await registerAdminPasskey(passkeyName.trim() || 'admin passkey');
		passkeyBusy = false;
		if (res.requiresHcaReauth) {
			window.location.href = '/auth/passkey-reauth';
			return;
		}
		if (!res.ok) {
			passkeyMsg = { ok: false, text: res.error ?? 'failed to register passkey.' };
			return;
		}
		passkeyName = '';
		passkeyMsg = { ok: true, text: 'passkey registered.' };
		await invalidateAll();
	}

	async function handleDeletePasskey(id: string) {
		if (data.passkeys.length <= 1) {
			passkeyMsg = { ok: false, text: 'cannot delete your last passkey.' };
			return;
		}
		passkeyBusy = true;
		passkeyMsg = null;
		try {
			const auth = await authenticateAdminPasskey();
			if (!auth.ok) {
				passkeyMsg = { ok: false, text: auth.error ?? 'passkey confirmation cancelled.' };
				return;
			}
			const res = await fetch(`/api/admin/passkeys/${encodeURIComponent(id)}`, {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ assertion: auth.assertion })
			});
			const body = (await res.json().catch(() => null)) as { error?: string } | null;
			if (!res.ok) {
				passkeyMsg = { ok: false, text: body?.error ?? 'could not remove that passkey.' };
			} else {
				passkeyMsg = { ok: true, text: 'passkey removed.' };
				await invalidateAll();
			}
		} catch {
			passkeyMsg = { ok: false, text: 'could not remove that passkey.' };
		} finally {
			passkeyBusy = false;
		}
	}

	const sectionTabs = $derived<TabItem[]>([
		{ value: 'account', label: '1. account', icon: 'user' },
		{ value: 'shipping', label: '2. shop & shipping', icon: 'truck' },
		{ value: 'accessibility', label: '3. accessibility', icon: 'sliders-horizontal' },
		{ value: 'appearance', label: '4. appearance', icon: 'sun' },
		{ value: 'services', label: '5. 3rd party services', icon: 'link' },
		{ value: 'developers', label: '6. developers', icon: 'code' },
		...(data.isAdmin
			? [{ value: 'security', label: '7. admin passkeys', icon: 'shield-sharp' as const }]
			: [])
	]);

	let apiKeyName = $state('');
	let apiKeyCopied = $state(false);
	let apiKeyBusy = $state(false);
	let apiKeyMsg = $state<{ ok: boolean; text: string } | null>(null);
	let newlyCreatedKey = $state<{ name: string; rawKey: string } | null>(null);

	const activeApiKeyCount = $derived(data.apiKeys.filter((k) => !k.revokedAt).length);

	async function handleCreateApiKey(e: SubmitEvent) {
		e.preventDefault();
		if (apiKeyBusy) return;
		const trimmed = apiKeyName.trim();
		if (!trimmed) {
			apiKeyMsg = { ok: false, text: 'give your api key a short name first.' };
			return;
		}
		apiKeyBusy = true;
		apiKeyMsg = null;
		try {
			const fd = new FormData();
			fd.set('name', trimmed);
			const res = await fetch('?/createApiKey', { method: 'POST', body: fd });
			const json = (await res.json()) as {
				type?: string;
				data?: { apiKeyError?: string; createdApiKey?: { name: string; rawKey: string } } | string;
			};
			// SvelteKit action JSON uses deserialize from $app/forms
			const { deserialize } = await import('$app/forms');
			const parsed = deserialize(JSON.stringify(json));
			if (parsed.type === 'success' && parsed.data?.createdApiKey) {
				const created = parsed.data.createdApiKey as { name: string; rawKey: string };
				newlyCreatedKey = { name: created.name, rawKey: created.rawKey };
				apiKeyName = '';
				apiKeyCopied = false;
				apiKeyMsg = { ok: true, text: 'api key created — copy it now, it will not be shown again.' };
				await invalidateAll();
			} else if (parsed.type === 'failure' && parsed.data?.apiKeyError) {
				apiKeyMsg = { ok: false, text: String(parsed.data.apiKeyError) };
			} else {
				apiKeyMsg = { ok: false, text: 'could not create api key.' };
			}
		} catch {
			apiKeyMsg = { ok: false, text: 'could not create api key.' };
		} finally {
			apiKeyBusy = false;
		}
	}

	async function handleRevokeApiKey(keyId: number) {
		if (apiKeyBusy) return;
		apiKeyBusy = true;
		apiKeyMsg = null;
		try {
			const fd = new FormData();
			fd.set('keyId', String(keyId));
			const res = await fetch('?/revokeApiKey', { method: 'POST', body: fd });
			if (res.ok) {
				apiKeyMsg = { ok: true, text: 'api key revoked.' };
				await invalidateAll();
			} else {
				apiKeyMsg = { ok: false, text: 'could not revoke api key.' };
			}
		} catch {
			apiKeyMsg = { ok: false, text: 'could not revoke api key.' };
		} finally {
			apiKeyBusy = false;
		}
	}

	async function copyNewApiKey() {
		if (!newlyCreatedKey) return;
		try {
			await navigator.clipboard.writeText(newlyCreatedKey.rawKey);
			apiKeyCopied = true;
		} catch {
			apiKeyCopied = false;
		}
	}

	let shopRegionOverride = $state<ShopRegion | null>(null);
	const shopRegion = $derived(shopRegionOverride ?? p.shopRegion);
	let saving = $state(false);
	let trackerOverride = $state<'kairos' | 'hackatime' | null>(null);
	const activeTracker = $derived(trackerOverride ?? data.preferredHoursSource);
	let trackerBusy = $state(false);

	async function switchTracker(next: 'kairos' | 'hackatime') {
		if (trackerBusy || next === activeTracker) return;
		const prev = trackerOverride;
		trackerOverride = next;
		trackerBusy = true;
		try {
			const fd = new FormData();
			fd.set('source', next);
			const res = await fetch('?/setTracker', { method: 'POST', body: fd });
			if (res.ok) {
				await invalidateAll();
				trackerOverride = null;
			} else {
				trackerOverride = prev;
			}
		} catch {
			trackerOverride = prev;
		} finally {
			trackerBusy = false;
		}
	}

	let a11y = $state<A11yPrefs>({ ...DEFAULT_A11Y_PREFS });
	let a11yLoaded = false;

	onMount(() => {
		a11y = loadA11yPrefs();
		a11yLoaded = true;

		const mq = window.matchMedia('(min-width: 780px)');
		isDesktop = mq.matches;
		const onChange = (e: MediaQueryListEvent) => {
			isDesktop = e.matches;
		};
		mq.addEventListener('change', onChange);
		const onPopState = () => {
			const seg = window.location.pathname.replace(/^\/settings\/?/, '').split('/')[0] || 'account';
			if (
				seg === 'account' ||
				seg === 'shipping' ||
				seg === 'accessibility' ||
				seg === 'appearance' ||
				seg === 'services' ||
				seg === 'security'
			) {
				setSectionWithRoll(seg, false);
			}
		};
		window.addEventListener('popstate', onPopState);
		// the corner light/dark button changed the theme, so the picker follows it
		const onThemeToggle = () => {
			a11y.theme = loadA11yPrefs().theme;
		};
		window.addEventListener('ue-theme-change', onThemeToggle);
		return () => {
			mq.removeEventListener('change', onChange);
			window.removeEventListener('popstate', onPopState);
			window.removeEventListener('ue-theme-change', onThemeToggle);
		};
	});

	$effect(() => {
		if (!a11yLoaded) return;
		saveA11yPrefs({ ...a11y });
	});

	const regionOptions = SHOP_REGIONS.map((region) => ({
		value: region,
		label: REGION_LABELS[region]
	}));

	const canShip = $derived.by(() => {
		if (p.yswsEligible) return { yes: true, text: 'yes, hack club verified your id.', verify: false };
		switch (p.verificationStatus) {
			case 'pending':
				return { yes: false, text: 'not yet, hack club is still checking your id.', verify: false };
			case 'needs_submission':
				return { yes: false, text: 'not yet, verify your id with hack club first.', verify: true };
			case 'verified':
				return {
					yes: false,
					text: 'no. hack club verified you, but ysws is for 13 to 18 year olds.',
					verify: false
				};
			case 'ineligible':
				return { yes: false, text: 'no, hack club says youre not eligible for ysws.', verify: false };
			default:
				return { yes: false, text: 'not sure. log out and back in to check again.', verify: false };
		}
	});
</script>

<svelte:head>
	<title>settings · unenshittify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="ui-theme">
	<!-- Full-Bleed Maker Pass -->
	<div class="mp-banner">
		<div class="part mp-banner-inner">
			<div class="mp-id">
				<div class="mp-avatar-wrap">
					<Avatar src={p.slackAvatarUrl ?? ''} name={fullName} size="xl" shape="rounded" />
				</div>
				<div class="mp-id-copy">
					<span class="kicker">unenshittify · maker pass</span>
					<h1>{fullName}</h1>
					<p class="handle">
						{#if p.slackUsername}@{p.slackUsername} · {/if}{p.email}
					</p>
				</div>
			</div>

			<div class="mp-right-col">
				<div class="mp-stats">
					<div><span>projects</span><strong>{p.projectCount}</strong></div>
					<div><span>orders</span><strong>{p.orderCount}</strong></div>
					<div><span>rolls</span><strong>{p.rolls}</strong></div>
				</div>
				<form method="POST" action="/auth/logout">
					<Button type="submit" variant="danger" size="sm" wobble="interact">
						<span class="btn-with-icon">
							<Icon name="logout" size={14} />
							<span>log out</span>
						</span>
					</Button>
				</form>
			</div>
		</div>

		<div class="mp-dither" aria-hidden="true">
			<DitherEdge
				side="bottom"
				bgColor="transparent"
				color="var(--ui-bg, #fff5ed)"
				midColor="#59296b"
				cellSize={6}
				rows={16}
				layers={5}
				seed={202}
			/>
		</div>
	</div>

	<div class="part settings-shell">
		{#if form && 'saved' in form && form.saved}
			<div class="notice">
				<Alert variant="success">settings saved.</Alert>
			</div>
		{:else if form && 'error' in form && form.error}
			<div class="notice">
				<Alert variant="danger">{form.error}</Alert>
			</div>
		{/if}

		<div class="settings-layout">
			<aside class="settings-sidebar" aria-label="settings sections">
				<p class="sidebar-label">settings</p>
				<Tabs
					orientation={isDesktop ? 'vertical' : 'horizontal'}
					size="md"
					fullWidth={isDesktop}
					wobble="interact"
					bind:value={() => activeSection, (next) => navigateSection(next)}
					items={sectionTabs}
					label="settings sections"
				/>
			</aside>

			<div bind:this={panelWrapEl} class="settings-panel-wrap" class:is-rolling={isPanelRolling}>
				{#key activeSection}
					<div
						class="settings-panel"
						{@attach (el) => trackPanelRoll(el)}
						in:fade={{ duration: motionMs(160), easing: cubicOut }}
						out:fade={{ duration: motionMs(90), easing: cubicOut }}
					>
						{#if activeSection === 'account'}
					<section class="section-block">
						<h2>account &amp; verification</h2>
						<Card paper seed={222} padding="lg" wobble="interact">
							<dl class="kv-grid">
								<dt>slack</dt>
								<dd>
									{#if p.slackLinked}
										<Badge size="sm" variant="accent">
											{p.slackUsername ? `@${p.slackUsername}` : 'linked'}
										</Badge>
									{:else}
										not linked yet.
										<a href="https://auth.hackclub.com" rel="noopener">link slack on hack club auth</a>,
										then log in here again.
									{/if}
								</dd>

								<dt>hackatime</dt>
								<dd>
									{#if p.hackatimeLinked}
										<Badge size="sm" variant="accent">linked</Badge>
									{:else if data.hackatimeLinkOpen}
										not linked.
										<a href="/auth/hackatime?next=/settings">link hackatime</a>
									{:else if p.slackLinked}
										found through your slack
									{:else}
										found through slack, once you link it
									{/if}
								</dd>

								<dt>github</dt>
								<dd>{p.githubUsername ? `@${p.githubUsername}` : 'not linked'}</dd>

								<dt>can you ship?</dt>
								<dd class:is-yes={canShip.yes}>
									{canShip.text}
									{#if canShip.verify}
										<a href="https://auth.hackclub.com" rel="noopener">verify on hack club auth</a>
									{/if}
								</dd>

								<dt>rolls balance</dt>
								<dd><span class="rolls-chip">{formatRolls(p.rolls)}</span></dd>
							</dl>
							<div class="account-foot">
								<p class="foot-note">synced from hack club auth every time you log in.</p>
								<Button
									type="button"
									variant="outline"
									size="sm"
									wobble="interact"
									onclick={() => (window.location.href = '/auth/login?next=/settings&resync=1')}
								>
									<Icon name="repeat" size={14} />
									<span>resync from HCA</span>
								</Button>
							</div>
						</Card>
					</section>
				{:else if activeSection === 'shipping'}
					<section class="section-block">
						<h2>shop &amp; shipping</h2>
						<Card paper seed={311} padding="lg" wobble="interact">
							<form
								method="POST"
								action="?/save"
								class="settings-form"
								use:enhance={() => {
									saving = true;
									return async ({ update }) => {
										saving = false;
										await update({ reset: false });
									};
								}}
							>
								<input type="hidden" name="shopRegion" value={shopRegion} />

								<div class="region-row">
									<Select
										label="default shop region"
										hint="used to display regional prices on the shop page."
										options={regionOptions}
										bind:value={() => shopRegion, (v) => (shopRegionOverride = v as ShopRegion)}
									/>
								</div>

								<fieldset class="address-grid">
									<legend>default shipping address</legend>
									{#if p.shippingManagedByHca}
										<Alert variant="neutral">
											your shipping details are synced from Hack Club Auth. to change them, update your address on{' '}
											<a href="https://auth.hackclub.com" target="_blank" rel="noreferrer">auth.hackclub.com</a> and click sync below.
										</Alert>
									{:else}
										<p class="hint">
											prefilled when you order physical items in the shop, and required before shipping a project.
										</p>
									{/if}
									<Input
										class="wide"
										name="addressLine1"
										label="street address"
										autocomplete="address-line1"
										value={p.address.line1}
										maxlength={200}
										disabled={p.shippingManagedByHca}
									/>
									<Input
										class="wide"
										name="addressLine2"
										label="apartment, unit or floor"
										autocomplete="address-line2"
										value={p.address.line2}
										maxlength={200}
										disabled={p.shippingManagedByHca}
									/>
									<Input
										name="city"
										label="city"
										autocomplete="address-level2"
										value={p.address.city}
										maxlength={100}
										disabled={p.shippingManagedByHca}
									/>
									<Input
										name="stateProvince"
										label="state or province"
										autocomplete="address-level1"
										value={p.address.stateProvince}
										maxlength={100}
										disabled={p.shippingManagedByHca}
									/>
									<Input
										name="zipCode"
										label="zip or postal code"
										autocomplete="postal-code"
										value={p.address.zipCode}
										maxlength={20}
										disabled={p.shippingManagedByHca}
									/>
									<Input
										name="country"
										label="country"
										autocomplete="country-name"
										value={p.address.country}
										maxlength={100}
										disabled={p.shippingManagedByHca}
									/>
								</fieldset>

								<div class="save-row">
									<Button type="submit" variant="primary" wobble="interact" loading={saving}>
										save settings
									</Button>
								</div>
							</form>
						</Card>
					</section>
				{:else if activeSection === 'accessibility'}
					<section class="section-block">
						<h2>accessibility</h2>
						<Card paper seed={411} padding="lg" wobble="interact">
							<div class="a11y-stack">
								<Switch
									bind:checked={a11y.reduceAnimations}
									label="reduce animations"
									description="turns off roll height transitions, skeletons, and motion effects across the site."
								/>
								<Switch
									bind:checked={a11y.disableWiggle}
									label="remove wiggle animations"
									description="keeps hand-drawn borders static instead of boiling."
								/>
								<Switch
									bind:checked={a11y.dyslexicFont}
									label="dyslexic-friendly font"
									description="switches headings and body copy to OpenDyslexic."
								/>
								<p class="foot-note">saved automatically in your browser.</p>
							</div>
						</Card>
					</section>
				{:else if activeSection === 'appearance'}
					<section class="section-block">
						<h2>appearance</h2>
						<Card paper seed={511} padding="lg" wobble="interact">
							<div class="a11y-stack">
								<div class="appear-group">
									<span class="appear-label">
										<Icon name="moon" size={14} />
										<span>site theme</span>
									</span>
									<Tabs
										orientation="horizontal"
										size="sm"
										wobble="interact"
										bind:value={() => a11y.theme, (v) => (a11y.theme = v as SiteTheme)}
										items={[
											{ value: 'light', label: 'light', icon: 'sun' },
											{ value: 'auto', label: 'auto', icon: 'laptop' },
											{ value: 'dark', label: 'dark', icon: 'moon' }
										]}
										label="site theme"
									/>
									<p class="hint">
										{#if a11y.theme === 'auto'}
											follows your device: dark when it's dark, light when it's light.
										{:else if a11y.theme === 'dark'}
											deep charcoal paper with violet accents.
										{:else}
											warm cream toilet paper sheet.
										{/if}
									</p>
								</div>

								<div class="appear-group">
									<span class="appear-label">
										<Icon name="grid-2x2-2" size={14} />
										<span>site background</span>
									</span>
									<Tabs
										orientation="horizontal"
										size="sm"
										wobble="interact"
										bind:value={() => a11y.bgPreset, (v) => (a11y.bgPreset = v as BgPreset)}
										items={[
											{ value: 'pink-tile', label: 'default tile', icon: 'grid-2x2-2' },
											{ value: 'mint-tile', label: 'mint tile', icon: 'grid-3x3' },
											{ value: 'plum-grid', label: 'plum grid', icon: 'grid-2x3' },
											{ value: 'custom', label: 'custom image', icon: 'image' }
										]}
										label="site background"
									/>
									<p class="hint">pick the tile pattern or custom image behind the paper roll.</p>
								</div>

								{#if a11y.bgPreset === 'custom'}
									<Input
										type="url"
										label="background image url"
										placeholder="https://..."
										bind:value={a11y.customBgUrl}
									/>
								{/if}

								<Switch
									bind:checked={a11y.compactSidebar}
									label="compact sidebar"
									description="shrinks the left navigation sheets so more sections fit comfortably on screen."
								/>

								<p class="foot-note">saved automatically in your browser.</p>
							</div>
						</Card>
					</section>
				{:else if activeSection === 'services'}
					<section class="section-block">
						<h2>3rd party services</h2>
						<Card paper seed={444} padding="lg" wobble="interact">
							<div class="service-list">
								<div class="service-row">
									<div class="service-info">
										<div class="service-head">
											<span class="service-name">
												<span class="service-logo-wrap">
													<img src="/icons/hackatime.png" alt="" class="service-logo" />
												</span>
												<strong>hackatime</strong>
											</span>
											{#if p.hackatimeLinked}
												<Badge size="sm" variant="success">linked</Badge>
											{:else if p.slackLinked}
												<Badge size="sm" variant="neutral">via slack</Badge>
											{:else}
												<Badge size="sm" variant="neutral">not linked</Badge>
											{/if}
										</div>
										<p class="service-desc">
											tracks coding hours from your editor.
											{#if p.hackatimeLinked}
												{#if p.hackatimeUsername}
													connected as <strong>@{p.hackatimeUsername}</strong>.
												{:else}
													connected to your hackatime account.
												{/if}
											{:else if p.slackLinked}
												link your hackatime account via oauth to switch directly to hackatime.
											{/if}
										</p>
									</div>
									<div class="service-action">
										{#if p.hackatimeLinked}
											<Switch
												bind:checked={
													() => activeTracker === 'hackatime',
													(v) => void switchTracker(v ? 'hackatime' : 'kairos')
												}
												disabled={trackerBusy}
											/>
										{:else if data.hackatimeLinkOpen}
											<Button
												type="button"
												variant="primary"
												size="sm"
												wobble="interact"
												onclick={() =>
													(window.location.href = '/auth/hackatime?next=/settings/services')}
											>
												<Icon name="link" size={14} />
												<span>link hackatime</span>
											</Button>
										{:else}
											<Badge size="sm" variant="neutral">oauth disabled</Badge>
										{/if}
									</div>
								</div>

								<div class="service-row">
									<div class="service-info">
										<div class="service-head">
											<span class="service-name">
												<span class="service-logo-wrap">
													<img src="/icons/kairos.svg" alt="" class="service-logo" />
												</span>
												<strong>kairos</strong>
											</span>
											{#if p.slackLinked}
												<Badge size="sm" variant="success">
													{data.kairosEnabled ? 'ready via slack' : 'slack linked'}
												</Badge>
											{:else}
												<Badge size="sm" variant="neutral">slack required</Badge>
											{/if}
										</div>
										<p class="service-desc">
											reads coding &amp; hardware session hours using your hack club slack id
											{#if p.slackUsername}
												(<strong>@{p.slackUsername}</strong>)
											{/if}.
										</p>
									</div>
									<div class="service-action">
										<Switch
											bind:checked={
												() => p.slackLinked && activeTracker === 'kairos',
												(v) => {
													if (v && p.slackLinked) {
														void switchTracker('kairos');
													} else if (!v && p.hackatimeLinked) {
														void switchTracker('hackatime');
													}
												}
											}
											disabled={
												trackerBusy ||
												!p.slackLinked ||
												(!p.hackatimeLinked && activeTracker === 'kairos')
											}
										/>
									</div>
								</div>
							</div>

							<div class="service-note">
								<Icon name="bell-ring" size={14} />
								<p>
									kairos is a continuation of hackatime, and it fetches your coding time from
									hackatime too (without double-counting overlapping time). AI coding time counts at
									<strong>1/3</strong>.
								</p>
							</div>
						</Card>
					</section>
				{:else if activeSection === 'developers'}
					<section class="section-block">
						<h2>developers & api keys</h2>
						<p class="hint">
							create personal api keys to call the read-only <code>/api/v1</code> endpoints. access
							always matches your current account roles in the database.
						</p>

						{#if apiKeyMsg}
							<Alert variant={apiKeyMsg.ok ? 'success' : 'danger'}>{apiKeyMsg.text}</Alert>
						{/if}

						{#if newlyCreatedKey}
							<Card paper padding="md" seed={81}>
								<div class="service-box">
									<div class="service-copy">
										<strong>new key: {newlyCreatedKey.name}</strong>
										<code style="display:block; margin-top:6px; word-break:break-all;">
											{newlyCreatedKey.rawKey}
										</code>
										<p class="foot-note">save this key now — it is hashed and never shown again.</p>
									</div>
									<div style="display:flex; gap:8px; flex-wrap:wrap;">
										<Button type="button" variant="primary" size="sm" onclick={copyNewApiKey}>
											{apiKeyCopied ? 'copied' : 'copy key'}
										</Button>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onclick={() => (newlyCreatedKey = null)}
										>
											dismiss
										</Button>
									</div>
								</div>
							</Card>
						{/if}

						<Card paper padding="md" seed={82}>
							<form onsubmit={handleCreateApiKey} class="service-box" style="align-items:flex-end;">
								<div class="service-copy" style="flex:1; min-width:200px;">
									<label for="api-key-name"><strong>create api key</strong></label>
									<p class="foot-note" style="margin-bottom:8px;">
										{activeApiKeyCount} / {data.maxActiveApiKeys} active keys used.
									</p>
									<Input
										id="api-key-name"
										placeholder="e.g. my dashboard script"
										bind:value={apiKeyName}
										disabled={apiKeyBusy || activeApiKeyCount >= data.maxActiveApiKeys}
									/>
								</div>
								<div style="margin-top:10px;">
									<Button
										type="submit"
										variant="primary"
										size="sm"
										disabled={apiKeyBusy || activeApiKeyCount >= data.maxActiveApiKeys}
									>
										create key
									</Button>
								</div>
							</form>
						</Card>

						<Card paper padding="md" seed={83}>
							<div class="passkey-panel">
								<h3>your keys</h3>
								{#if data.apiKeys.length === 0}
									<p class="hint">no api keys yet.</p>
								{:else}
									<ul class="passkey-list">
										{#each data.apiKeys as k (k.id)}
											<li class="passkey-row">
												<div class="passkey-meta">
													<strong>
														{k.name}
														{#if k.revokedAt}
															<Badge variant="outline" size="sm">revoked</Badge>
														{/if}
													</strong>
													<span class="foot-note">
														<code>{k.keyPrefix}…</code> · created
														{new Date(k.createdAt).toLocaleDateString()}
														{#if k.lastUsedAt}
															· last used {new Date(k.lastUsedAt).toLocaleDateString()}
														{/if}
													</span>
												</div>
												{#if !k.revokedAt}
													<Button
														type="button"
														variant="danger"
														size="sm"
														disabled={apiKeyBusy}
														onclick={() => handleRevokeApiKey(k.id)}
													>
														revoke
													</Button>
												{/if}
											</li>
										{/each}
									</ul>
								{/if}
							</div>
						</Card>

						<Card paper padding="md" seed={84}>
							<div class="passkey-panel">
								<h3>available endpoints</h3>
								<p class="foot-note">
									send <code>Authorization: Bearer ue_live_…</code> or <code>x-api-key</code> on
									authenticated routes.
								</p>
								<ul class="passkey-list">
									<li class="passkey-row">
										<div class="passkey-meta">
											<strong><code>GET /api/v1/stats</code> <Badge size="sm">public</Badge></strong>
											<span class="foot-note">median & average review turnaround time (30d)</span>
										</div>
									</li>
									<li class="passkey-row">
										<div class="passkey-meta">
											<strong><code>GET /api/v1/shop</code> <Badge size="sm">public</Badge></strong>
											<span class="foot-note">active shop items and regional prices</span>
										</div>
									</li>
									<li class="passkey-row">
										<div class="passkey-meta">
											<strong><code>GET /api/v1/me</code>, <code>/me/projects</code>, <code>/me/orders</code></strong>
											<span class="foot-note">your balance, projects, ships, and orders</span>
										</div>
									</li>
									{#if data.apiRoles.support}
										<li class="passkey-row">
											<div class="passkey-meta">
												<strong><code>GET /api/v1/review/queue</code> <Badge variant="outline" size="sm">staff</Badge></strong>
												<span class="foot-note">pending review queue summary & stats</span>
											</div>
										</li>
									{/if}
									{#if data.apiRoles.fulfillment}
										<li class="passkey-row">
											<div class="passkey-meta">
												<strong><code>GET /api/v1/fulfillment/queue</code> <Badge variant="outline" size="sm">fulfillment</Badge></strong>
												<span class="foot-note">pending fulfillment order summary</span>
											</div>
										</li>
									{/if}
									{#if data.apiRoles.admin}
										<li class="passkey-row">
											<div class="passkey-meta">
												<strong><code>GET /api/v1/admin/stats</code> <Badge variant="outline" size="sm">admin</Badge></strong>
												<span class="foot-note">high-level program totals and review times</span>
											</div>
										</li>
									{/if}
								</ul>
							</div>
						</Card>
					</section>
				{:else if activeSection === 'security' && data.isAdmin}
					<section class="section-block">
						<h2>admin passkeys (2fa)</h2>
						<Card paper seed={611} padding="lg" wobble="interact">
							<div class="a11y-stack">
								<p class="hint">
									required to confirm big admin commands like <span class="cmd-chip">/maintenance</span>,{' '}
									<span class="cmd-chip">/lockdown</span>, <span class="cmd-chip">/freeze-shop</span>,{' '}
									<span class="cmd-chip">/freeze-ships</span>, <span class="cmd-chip">/revoke-sessions</span>,
									and <span class="cmd-chip">/banner</span>.
								</p>

								{#if passkeyMsg}
									<Alert variant={passkeyMsg.ok ? 'success' : 'danger'}>{passkeyMsg.text}</Alert>
								{:else if reauthBanner}
									<Alert variant={reauthBanner.ok ? 'success' : 'danger'}>{reauthBanner.text}</Alert>
								{/if}

								{#if !data.hasPasskeyReauthProof}
									<div class="passkey-form">
										<p class="hint">
											to add a new passkey, re-verify your identity with Hack Club Auth (your current login session will stay intact).
										</p>
										<Button
											type="button"
											variant="primary"
											size="sm"
											wobble="interact"
											onclick={() => {
												window.location.href = '/auth/passkey-reauth';
											}}
										>
											verify with hack club auth
										</Button>
									</div>
								{:else}
									<form class="passkey-form" onsubmit={handleAddPasskey}>
										<div class="passkey-input-wrap">
											<Input
												label="passkey label"
												placeholder="macbook touch id, yubikey..."
												bind:value={passkeyName}
											/>
										</div>
										<Button type="submit" variant="primary" size="sm" disabled={passkeyBusy} wobble="interact">
											{passkeyBusy ? 'waiting...' : 'register passkey'}
										</Button>
									</form>
								{/if}

								{#if data.passkeys.length === 0}
									<p class="foot-note">no passkeys registered yet.</p>
								{:else}
									<ul class="passkey-list">
										{#each data.passkeys as pk (pk.id)}
											<li>
												<div class="pk-meta">
													<strong>{pk.name}</strong>
													<span class="hint">
														added {formatDate(pk.createdAt)}
														{#if pk.lastUsedAt}
															· last used {formatDate(pk.lastUsedAt)}
														{/if}
													</span>
												</div>
												<Button
													type="button"
													variant="danger"
													size="sm"
													disabled={passkeyBusy || data.passkeys.length <= 1}
													onclick={() => handleDeletePasskey(pk.id)}
												>
													remove
												</Button>
											</li>
										{/each}
									</ul>
									{#if data.passkeys.length <= 1}
										<p class="foot-note">your last passkey cannot be removed.</p>
									{/if}
								{/if}
							</div>
						</Card>
					</section>
				{/if}
					</div>
				{/key}
			</div>
		</div>
	</div>
</div>

<style>
	.mp-banner {
		position: relative;
		background:
			radial-gradient(circle at 22% 20%, rgba(255, 191, 234, 0.18), transparent 60%),
			#1e0a3c;
		color: #fff5ed;
		padding-top: 30px;
		padding-bottom: 66px;
	}

	.mp-banner-inner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 18px;
	}

	.mp-id {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px;
	}

	.mp-avatar-wrap {
		--ui-accent: #1e0a3c;
		--ui-border: #ffbfea;
		flex: none;
	}

	.mp-id-copy {
		display: grid;
		gap: 2px;
	}

	.kicker {
		font-family: var(--ui-font-heading);
		font-size: 0.78rem;
		color: #ffbfea;
	}

	.mp-id h1 {
		font-size: 1.75rem;
		line-height: 1.12;
		color: #fff5ed;
	}

	.handle {
		color: rgba(255, 245, 237, 0.78);
		font-size: 0.94rem;
	}

	.mp-right-col {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px 24px;
	}

	.mp-stats {
		display: flex;
		gap: 20px;
	}

	.mp-stats div {
		display: grid;
	}

	.mp-stats span {
		font-size: 0.72rem;
		text-transform: uppercase;
		color: rgba(255, 245, 237, 0.65);
	}

	.mp-stats strong {
		font-family: var(--ui-font-heading);
		font-size: 1.2rem;
		color: #ffbfea;
	}

	.btn-with-icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.mp-dither {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -2px;
		line-height: 0;
		pointer-events: none;
	}

	.settings-shell {
		padding-top: 18px;
		padding-bottom: 40px;
	}

	.notice {
		margin-bottom: 18px;
	}

	.settings-layout {
		display: grid;
		gap: 22px;
		align-items: start;
	}

	@media (min-width: 780px) {
		.settings-layout {
			grid-template-columns: 220px minmax(0, 1fr);
			gap: 28px;
		}

		.settings-sidebar {
			position: sticky;
			top: 24px;
		}
	}

	.settings-sidebar {
		display: grid;
		gap: 10px;
	}

	.sidebar-label {
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
		color: var(--ui-muted);
		padding-left: 2px;
	}

	.settings-panel-wrap {
		min-width: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	.settings-panel-wrap.is-rolling {
		overflow: hidden;
	}

	.settings-panel {
		grid-area: 1 / 1;
		align-self: start;
		min-width: 0;
	}

	.section-block {
		display: grid;
		gap: 12px;
	}

	.section-block h2 {
		font-size: 1.25rem;
	}

	.kv-grid {
		display: grid;
		gap: 8px 18px;
		margin: 0;
	}

	@media (min-width: 560px) {
		.kv-grid {
			grid-template-columns: max-content 1fr;
		}
	}

	.kv-grid dt {
		font-family: var(--ui-font-heading);
		color: var(--ui-muted);
		font-size: 0.9rem;
	}

	.kv-grid dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.kv-grid dd.is-yes {
		justify-self: start;
		background: var(--ui-accent);
		padding: 0 6px;
		border-radius: 4px;
	}

	.rolls-chip {
		display: inline-block;
		font-family: var(--ui-font-heading);
		background: var(--ui-accent);
		padding: 1px 7px;
		border-radius: 4px;
		color: var(--ui-ink);
	}

	.foot-note {
		margin-top: 14px;
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.settings-form {
		display: grid;
		gap: 22px;
	}

	.region-row {
		max-width: 320px;
	}

	.address-grid {
		display: grid;
		gap: 14px;
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}

	.address-grid legend {
		font-family: var(--ui-font-heading);
		margin-bottom: 4px;
	}

	.hint {
		color: var(--ui-muted);
		font-size: 0.88rem;
	}

	@media (min-width: 640px) {
		.address-grid {
			grid-template-columns: 1fr 1fr;
		}

		.address-grid .hint,
		.address-grid :global(.wide) {
			grid-column: 1 / -1;
		}
	}

	.save-row {
		display: flex;
		justify-content: flex-start;
	}

	.passkey-form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 10px;
	}

	.passkey-input-wrap {
		flex: 1;
		min-width: 200px;
	}

	.passkey-list {
		list-style: none;
		padding: 0;
		margin: 4px 0 0;
		display: grid;
		gap: 8px;
	}

	.passkey-list li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 8px;
		border: 1.5px solid var(--ui-border-soft);
		background: var(--ui-surface);
	}

	.pk-meta {
		display: grid;
		gap: 2px;
	}

	.a11y-stack {
		display: grid;
		gap: 18px;
	}

	.appear-group {
		display: grid;
		gap: 8px;
		justify-items: start;
	}

	.appear-label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-family: var(--ui-font-heading);
		font-size: 0.92rem;
		color: var(--ui-ink);
	}
	.account-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 14px;
		margin-top: 14px;
	}

	.account-foot .foot-note {
		margin: 0;
	}

	.cmd-chip {
		font-family: var(--ui-font-heading);
		color: var(--ui-ink);
	}

	.service-list {
		display: grid;
		gap: 16px;
	}

	.service-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
		padding: 14px 16px;
		border: 1px solid color-mix(in srgb, var(--ui-border) 50%, transparent);
		border-radius: var(--ui-radius-sm, 8px);
		background: color-mix(in srgb, var(--ui-surface, #ffffff) 65%, transparent);
	}

	.service-info {
		flex: 1 1 260px;
		min-width: 0;
		display: grid;
		gap: 5px;
	}

	.service-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.service-name {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-family: var(--ui-font-heading);
		font-size: 1.04rem;
		color: var(--ui-ink);
	}

	.service-logo-wrap {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		padding: 3px;
		border-radius: 6px;
		background: #ffffff;
		border: 1px solid color-mix(in srgb, var(--ui-border) 35%, transparent);
		box-sizing: border-box;
	}

	.service-desc {
		margin: 0;
		font-size: 0.88rem;
		color: color-mix(in srgb, var(--ui-ink) 80%, transparent);
	}

	.service-action {
		flex: 0 0 auto;
	}

	.service-logo {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.service-note {
		display: flex;
		align-items: flex-start;
		gap: 9px;
		margin-top: 16px;
		padding: 12px 14px;
		border: 1px dashed color-mix(in srgb, var(--ui-accent, #7c5cff) 55%, transparent);
		border-radius: var(--ui-radius-sm, 8px);
		background: color-mix(in srgb, var(--ui-accent, #7c5cff) 10%, var(--ui-surface, #ffffff));
		color: color-mix(in srgb, var(--ui-ink) 88%, transparent);
		font-size: 0.86rem;
		line-height: 1.45;
	}

	.service-note p {
		margin: 0;
	}
</style>
