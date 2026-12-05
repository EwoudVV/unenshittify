<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Accordion,
		Alert,
		Badge,
		Button,
		Card,
		Checkbox,
		ColorInput,
		Combobox,
		DateInput,
		DecisionBox,
		Dialog,
		DitherEdge,
		Drawer,
		FileInput,
		Icon,
		Input,
		OtpInput,
		PIXELART_ICON_NAMES,
		type PixelIconName,
		type PixelIconPack,
		Popover,
		getIconPack,
		Progress,
		ProgressRing,
		RadioGroup,
		Select,
		Separator,
		Slider,
		Switch,
		Tabs,
		TagInput,
		Textarea,
		Toast,
		ToggleGroup,
		Tooltip
	} from '#lib/components/ui/index.ts';
	import '#lib/components/ui/tokens.css';
	import { getResponsiveCrumpledPaperUrl } from '#lib/paper.ts';
	import type { TornEdge } from '#lib/wobble.ts';
	import {
		ACCORDION_ITEMS,
		CATEGORIES,
		COMBOBOX_OPTIONS,
		COMPONENTS,
		RADIO_OPTIONS,
		SELECT_OPTIONS,
		TAB_ITEMS,
		TOGGLE_OPTIONS,
		type ComponentId
	} from '../catalog.ts';

	const COMPONENT_ID_SET = new Set<string>(COMPONENTS.map((c) => c.id));

	// Showcase shell state (neutral shadcn-style frame)
	let shellDark = $state(false);
	let lastComponentId = $state<ComponentId>('button');
	let activeTab = $state<'preview' | 'code'>('preview');
	let search = $state('');
	let copied = $state(false);

	const routeSlug = $derived((page.params as { slug?: string }).slug ?? '');
	const viewMode = $derived<'single' | 'all' | 'palette' | 'icons'>(
		routeSlug === 'all'
			? 'all'
			: routeSlug === 'palette'
				? 'palette'
				: routeSlug === 'icons'
					? 'icons'
					: 'single'
	);
	const activeId = $derived<ComponentId>(
		routeSlug && COMPONENT_ID_SET.has(routeSlug) ? (routeSlug as ComponentId) : lastComponentId
	);

	$effect(() => {
		if (routeSlug && COMPONENT_ID_SET.has(routeSlug)) {
			lastComponentId = routeSlug as ComponentId;
		}
	});

	// Preview stage controls (lets user evaluate light/dark mascot theme, font, & crumpled paper texture)
	let previewMode = $state<'light' | 'dark'>('light');
	let previewFont = $state<'site' | 'sans'>('site');
	let usePaperTexture = $state(false);
	const paperUrl = $derived(usePaperTexture ? getResponsiveCrumpledPaperUrl(707) : '');

	const activeMeta = $derived(COMPONENTS.find((c) => c.id === activeId) ?? COMPONENTS[0]);
	const filteredComponents = $derived(
		COMPONENTS.filter((c) => {
			const q = search.trim().toLowerCase();
			if (!q) return true;
			return (
				c.name.toLowerCase().includes(q) ||
				c.category.toLowerCase().includes(q) ||
				c.description.toLowerCase().includes(q)
			);
		})
	);

	// Interactive component values
	let btnClicks = $state(0);
	let inputVal = $state('');
	let textareaVal = $state('');
	let selectVal = $state('');
	let checkVal = $state(true);
	let radioVal = $state('solo');
	let switchVal = $state(true);
	let sliderVal = $state(42);
	let otpVal = $state('12');
	let fileVal = $state<File[]>([]);
	let dateVal = $state('2026-12-04');
	let colorVal = $state('#ffbfea');
	let toggleSingleVal = $state('web');
	let toggleMultiVal = $state<string[]>(['web', 'cli']);
	let tagsVal = $state<string[]>(['open-source', 'local-first']);
	let comboSingleVal = $state('svelte');
	let comboMultiVal = $state<string[]>(['svelte', 'vite']);
	let tabsVal = $state('overview');
	let accVal = $state<string | string[]>('palette');
	let dialogOpen = $state(false);
	let drawerOpen = $state(false);
	let popOpen = $state(false);
	let toastOpen = $state(false);
	let alertKey = $state(0);
	let progVal = $state(56);
	let ringVal = $state(64);

	type WobbleSetting = 'off' | 'interact' | 'always';
	const NO_WOBBLE_IDS = new Set<ComponentId>([
		'switch',
		'separator',
		'dither-edge',
		'drawer',
		'tooltip',
		'progress',
		'progress-ring'
	]);
	let iconCfg = $state({
		name: 'sparkles' as PixelIconName,
		size: 32,
		crisp: true
	});
	let iconSearch = $state('');
	let iconPack = $state<'all' | PixelIconPack>('all');
	let iconVariant = $state<'all' | 'classic' | 'sharp'>('all');
	const filteredIcons = $derived.by(() => {
		const q = iconSearch.trim().toLowerCase();
		return PIXELART_ICON_NAMES.filter((name) => {
			if (iconPack !== 'all' && getIconPack(name) !== iconPack) return false;
			if (
				(iconPack === 'all' || iconPack === 'pixelarticons') &&
				iconVariant === 'sharp' &&
				!name.endsWith('-sharp')
			)
				return false;
			if (
				(iconPack === 'all' || iconPack === 'pixelarticons') &&
				iconVariant === 'classic' &&
				name.endsWith('-sharp')
			)
				return false;
			return !q || name.toLowerCase().includes(q);
		});
	});
	let copiedIcon = $state('');
	let iconCopyTimer: ReturnType<typeof setTimeout> | undefined;
	async function copyIconUsage(name: PixelIconName) {
		iconCfg.name = name;
		const snippet = `<Icon name="${name}" size={${iconCfg.size}}${iconCfg.crisp ? '' : ' crisp={false}'} />`;
		try {
			await navigator.clipboard?.writeText(snippet);
		} catch {
			// clipboard unavailable
		}
		copiedIcon = name;
		clearTimeout(iconCopyTimer);
		iconCopyTimer = setTimeout(() => (copiedIcon = ''), 1400);
	}
	function supportsWobble(id: ComponentId): boolean {
		return !NO_WOBBLE_IDS.has(id);
	}
	// Restrictive wobble cap: click/key wobble can be used cleanly, while forced continuous wobble stays limited
	const MAX_ALWAYS_WOBBLE = 2;
	let wobbleModes = $state<Partial<Record<ComponentId, WobbleSetting>>>({});
	const alwaysCount = $derived(
		Object.values(wobbleModes).filter((mode) => mode === 'always').length
	);
	const anyWobbleCount = $derived(
		Object.values(wobbleModes).filter((mode) => mode && mode !== 'off').length
	);
	function getWobble(id: ComponentId): WobbleSetting {
		if (!supportsWobble(id)) return 'off';
		return wobbleModes[id] ?? 'off';
	}
	function setWobble(id: ComponentId, mode: WobbleSetting) {
		if (!supportsWobble(id)) return;
		if (mode === 'always' && wobbleModes[id] !== 'always' && alwaysCount >= MAX_ALWAYS_WOBBLE) {
			return;
		}
		if (mode === 'off') {
			const next = { ...wobbleModes };
			delete next[id];
			wobbleModes = next;
		} else {
			wobbleModes = { ...wobbleModes, [id]: mode };
		}
	}
	function cycleWobble(id: ComponentId) {
		const cur = getWobble(id);
		if (cur === 'off') setWobble(id, 'interact');
		else if (cur === 'interact') {
			setWobble(id, alwaysCount < MAX_ALWAYS_WOBBLE ? 'always' : 'off');
		} else {
			setWobble(id, 'off');
		}
	}
	function wobbleLabel(id: ComponentId): string {
		const m = getWobble(id);
		if (m === 'interact') return 'Wobble: Click/Key';
		if (m === 'always') return 'Wobble: Always';
		return 'Wobble';
	}

	// Per-component tweakable settings
	let btnCfg = $state({
		text: 'Ship project',
		variant: 'primary' as 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger',
		size: 'md' as 'sm' | 'md' | 'lg',
		loading: false,
		disabled: false,
		fullWidth: false
	});

	let inputCfg = $state({
		type: 'text' as 'text' | 'email' | 'password' | 'search' | 'url' | 'tel' | 'number',
		label: 'Project handle',
		placeholder: 'open-tube',
		hint: 'Letters, numbers, and hyphens only.',
		error: '',
		prefix: '@',
		suffix: '',
		size: 'md' as 'sm' | 'md' | 'lg',
		clearable: true,
		required: false,
		disabled: false,
		readonly: false
	});

	let textareaCfg = $state({
		label: 'What got worse?',
		placeholder: 'Describe the enshittified feature you are replacing...',
		hint: 'Markdown supported.',
		error: '',
		rows: 3,
		maxlength: 200,
		showCount: true,
		autoResize: false,
		disabled: false,
		readonly: false
	});

	let selectCfg = $state({
		label: 'Target category',
		placeholder: 'Pick an example...',
		hint: 'Choose what your project replaces.',
		error: '',
		size: 'md' as 'sm' | 'md' | 'lg',
		disabled: false
	});

	let checkCfg = $state({
		label: 'Open source license',
		description: 'Release source code under an OSI-approved license.',
		indeterminate: false,
		error: '',
		disabled: false
	});

	let radioCfg = $state({
		label: 'Submission track',
		orientation: 'vertical' as 'vertical' | 'horizontal',
		variant: 'card' as 'default' | 'card',
		error: '',
		disabled: false
	});

	let switchCfg = $state({
		label: 'Enable offline mode',
		description: 'Store drafts locally with zero network requests.',
		size: 'md' as 'sm' | 'md' | 'lg',
		disabled: false
	});

	let sliderCfg = $state({
		label: 'Hours logged',
		hint: 'Adjust expected build time.',
		unit: 'h',
		min: 0,
		max: 100,
		step: 1,
		showValue: true,
		showTicks: true,
		disabled: false
	});

	let otpCfg = $state({
		label: 'Verification code',
		hint: 'Paste or type a 6-character code.',
		error: '',
		length: 6,
		mask: false,
		disabled: false
	});

	let fileCfg = $state({
		label: 'Demo screenshot or binary',
		hint: 'PNG, SVG, or ZIP up to 10MB',
		accept: '.png,.svg,.zip',
		error: '',
		multiple: true,
		disabled: false
	});

	let dateCfg = $state({
		label: 'Ship deadline',
		mode: 'date' as 'date' | 'time' | 'datetime-local',
		hint: 'Local timezone.',
		error: '',
		clearable: true,
		disabled: false
	});

	let colorCfg = $state({
		label: 'Accent swatch',
		hint: 'Click the box or pick a mascot color below.',
		showPresets: true,
		disabled: false
	});

	let toggleCfg = $state({
		label: 'Target platform',
		type: 'single' as 'single' | 'multiple',
		size: 'md' as 'sm' | 'md' | 'lg',
		disabled: false
	});

	let tagCfg = $state({
		label: 'Project tags',
		placeholder: 'Add tag and press Enter...',
		hint: 'Press Enter or comma to add, Backspace to remove.',
		error: '',
		maxTags: 8,
		disabled: false
	});

	let comboCfg = $state({
		label: 'Primary stack',
		placeholder: 'Search frameworks...',
		hint: 'Type to filter or use arrow keys.',
		error: '',
		multiple: true,
		clearable: true,
		disabled: false
	});

	let tabsCfg = $state({
		size: 'md' as 'sm' | 'md' | 'lg',
		fullWidth: false
	});

	const EDGE_SIDES: TornEdge[] = ['top', 'right', 'bottom', 'left'];
	function toggleEdge(list: TornEdge[], side: TornEdge): TornEdge[] {
		if (list.includes(side)) {
			const next = list.filter((s) => s !== side);
			return next.length > 0 ? next : [side];
		}
		return [...list, side];
	}

	function contrastInk(hex: string): string | undefined {
		const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
		if (!m) return undefined;
		const n = parseInt(m[1], 16);
		const luma = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
		return luma > 152 ? '#141414' : '#fff5ed';
	}

	let cardCfg = $state({
		title: 'Editable paper card',
		subtitle: 'Variant, torn sides, colors & grain',
		body: 'Customize card variant, torn edge sides, custom colors, stacked layers, wobble, and crumpled paper texture.',
		variant: 'default' as 'default' | 'muted' | 'outline' | 'accent',
		padding: 'md' as 'sm' | 'md' | 'lg',
		bg: '',
		backdrop: '',
		borderColor: '',
		textColor: '',
		torn: false,
		tornEdges: ['bottom'] as TornEdge[],
		tornIntensity: 12,
		seed: 77,
		paper: false,
		layered: false
	});

	let decisionAction = $state('none');
	let decisionCfg = $state({
		title: 'Project receipt',
		subtitle: 'Zero telemetry, offline-ready.',
		body: 'Confirm saving this sheet to your offline workspace.',
		confirmLabel: 'Save sheet',
		cancelLabel: 'Cancel',
		confirmVariant: 'primary' as 'primary' | 'danger',
		variant: 'default' as 'default' | 'muted' | 'outline' | 'accent',
		torn: false,
		tornIntensity: 12,
		seed: 77,
		paper: false
	});

	let accCfg = $state({
		multiple: false
	});

	let sepCfg = $state({
		orientation: 'horizontal' as 'horizontal' | 'vertical',
		variant: 'perforated' as 'solid' | 'perforated',
		label: 'tear here'
	});

	let ditherCfg = $state({
		side: 'bottom' as 'bottom' | 'top' | 'left' | 'right',
		tone: 'auto' as 'auto' | 'accent' | 'ink' | 'muted',
		bgColor: '',
		color: '',
		midColor: '',
		cellSize: 5,
		rows: 22,
		seed: 77,
		paper: false
	});
	const ditherPaperUrl = $derived(ditherCfg.paper ? getResponsiveCrumpledPaperUrl(707) : '');

	let dialogCfg = $state({
		title: 'Publish open alternative',
		description: 'Confirm shipping this release to the directory.',
		size: 'md' as 'sm' | 'md' | 'lg',
		torn: true,
		closeOnBackdrop: true
	});

	let drawerCfg = $state({
		side: 'bottom' as 'bottom' | 'right' | 'left',
		title: 'Quick settings',
		description: 'Local preferences saved on your device.',
		closeOnBackdrop: true
	});

	let popCfg = $state({
		placement: 'bottom' as 'bottom' | 'top',
		align: 'center' as 'start' | 'center' | 'end',
		effect: 'genie' as 'genie' | 'fade',
		torn: true
	});

	let tipCfg = $state({
		text: 'Built with zero dark patterns',
		placement: 'top' as 'top' | 'bottom' | 'left' | 'right',
		delay: 140
	});

	let badgeCfg = $state({
		text: 'Open source',
		variant: 'accent' as 'neutral' | 'accent' | 'outline' | 'danger' | 'success',
		size: 'md' as 'sm' | 'md',
		dot: true
	});

	let alertCfg = $state({
		variant: 'accent' as 'neutral' | 'accent' | 'success' | 'danger',
		title: 'Changes saved locally',
		description: 'No external account or cloud sync required.',
		dismissible: true
	});

	let toastCfg = $state({
		title: 'Export ready',
		description: 'Saved local bundle without tracking.',
		variant: 'accent' as 'neutral' | 'accent' | 'success' | 'danger',
		position: 'bottom-right' as 'bottom-right' | 'bottom-center' | 'top-right',
		duration: 3200
	});

	let progCfg = $state({
		label: 'Bundle progress',
		variant: 'segmented' as 'solid' | 'segmented' | 'striped' | 'indeterminate',
		segments: 8,
		thickness: 'md' as 'xs' | 'sm' | 'md' | 'lg' | 'xl',
		tone: 'accent' as 'accent' | 'ink' | 'success' | 'danger',
		rounded: true,
		showValue: true,
		autoIncrement: false
	});

	let ringCfg = $state({
		label: 'Completion',
		size: 92,
		thickness: 10,
		variant: 'solid' as 'solid' | 'segmented' | 'indeterminate',
		segments: 8,
		tone: 'accent' as 'accent' | 'ink' | 'success' | 'danger',
		rounded: true,
		centerMode: 'value' as 'value' | 'empty' | 'text',
		centerText: 'OK',
		autoIncrement: false
	});

	const PALETTE_LIGHT_MAIN = [
		{ name: 'purple', hex: '#2b0f54' },
		{ name: 'pink', hex: '#ffbfea' },
		{ name: 'paper', hex: '#fff5ed' },
		{ name: 'beige', hex: '#f1e6dc' },
		{ name: 'brown', hex: '#6b4718' }
	];

	const PALETTE_DARK_MAIN = [
		{ name: 'ground', hex: '#141414' },
		{ name: 'surface', hex: '#1c1c1c' },
		{ name: 'muted', hex: '#262523' },
		{ name: 'violet', hex: '#7655f2' },
		{ name: 'lavender', hex: '#c2b2ff' },
		{ name: 'ink', hex: '#fff5ed' }
	];

	const SITE_FONTS = [
		{
			id: 'pirkkala',
			name: 'Pirkkala',
			role: 'Headings & Display',
			token: '--ui-font-heading',
			file: '/fonts/pirkkala.ttf',
			grid: '16px pixel grid (sharpest at 16, 32, 48, 64px)',
			specimen: 'Unenshittify',
			alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789'
		},
		{
			id: 'pixellari',
			name: 'Pixellari',
			role: 'Body Copy & UI Controls',
			token: '--ui-font-body',
			file: '/fonts/pixellari.ttf',
			grid: '16px pixel grid (sharpest at 16, 32, 48, 64px)',
			specimen: 'hand-crafted paper widgets without dark patterns.',
			alphabet: 'abcdefghijklmnopqrstuvwxyz 0123456789 !?&'
		}
	];

	let copiedHex = $state('');
	let hexTimer: ReturnType<typeof setTimeout> | undefined;
	async function copyPaletteHex(modeId: string, hex: string) {
		try {
			await navigator.clipboard?.writeText(hex);
		} catch {
			// clipboard unavailable
		}
		copiedHex = `${modeId}:${hex}`;
		if (hexTimer) clearTimeout(hexTimer);
		hexTimer = setTimeout(() => (copiedHex = ''), 1200);
	}

	function resetCurrent() {
		if (activeId === 'button') {
			btnCfg = {
				text: 'Ship project',
				variant: 'primary',
				size: 'md',
				loading: false,
				disabled: false,
				fullWidth: false
			};
		} else if (activeId === 'input') {
			inputCfg = {
				type: 'text',
				label: 'Project handle',
				placeholder: 'open-tube',
				hint: 'Letters, numbers, and hyphens only.',
				error: '',
				prefix: '@',
				suffix: '',
				size: 'md',
				clearable: true,
				required: false,
				disabled: false,
				readonly: false
			};
		} else if (activeId === 'textarea') {
			textareaCfg = {
				label: 'What got worse?',
				placeholder: 'Describe the enshittified feature you are replacing...',
				hint: 'Markdown supported.',
				error: '',
				rows: 3,
				maxlength: 200,
				showCount: true,
				autoResize: false,
				disabled: false,
				readonly: false
			};
		} else if (activeId === 'select') {
			selectCfg = {
				label: 'Target category',
				placeholder: 'Pick an example...',
				hint: 'Choose what your project replaces.',
				error: '',
				size: 'md',
				disabled: false
			};
		} else if (activeId === 'checkbox') {
			checkCfg = {
				label: 'Open source license',
				description: 'Release source code under an OSI-approved license.',
				indeterminate: false,
				error: '',
				disabled: false
			};
		} else if (activeId === 'radio-group') {
			radioCfg = {
				label: 'Submission track',
				orientation: 'vertical',
				variant: 'card',
				error: '',
				disabled: false
			};
		} else if (activeId === 'switch') {
			switchCfg = {
				label: 'Enable offline mode',
				description: 'Store drafts locally with zero network requests.',
				size: 'md',
				disabled: false
			};
		} else if (activeId === 'slider') {
			sliderCfg = {
				label: 'Hours logged',
				hint: 'Adjust expected build time.',
				unit: 'h',
				min: 0,
				max: 100,
				step: 1,
				showValue: true,
				showTicks: true,
				disabled: false
			};
		} else if (activeId === 'otp-input') {
			otpCfg = {
				label: 'Verification code',
				hint: 'Paste or type a 6-character code.',
				error: '',
				length: 6,
				mask: false,
				disabled: false
			};
		} else if (activeId === 'file-input') {
			fileCfg = {
				label: 'Demo screenshot or binary',
				hint: 'PNG, SVG, or ZIP up to 10MB',
				accept: '.png,.svg,.zip',
				error: '',
				multiple: true,
				disabled: false
			};
		} else if (activeId === 'date-input') {
			dateCfg = {
				label: 'Ship deadline',
				mode: 'date',
				hint: 'Local timezone.',
				error: '',
				clearable: true,
				disabled: false
			};
		} else if (activeId === 'color-input') {
			colorCfg = {
				label: 'Accent swatch',
				hint: 'Click the box or pick a mascot color below.',
				showPresets: true,
				disabled: false
			};
		} else if (activeId === 'toggle-group') {
			toggleCfg = {
				label: 'Target platform',
				type: 'single',
				size: 'md',
				disabled: false
			};
		} else if (activeId === 'tag-input') {
			tagCfg = {
				label: 'Project tags',
				placeholder: 'Add tag and press Enter...',
				hint: 'Press Enter or comma to add, Backspace to remove.',
				error: '',
				maxTags: 8,
				disabled: false
			};
		} else if (activeId === 'combobox') {
			comboCfg = {
				label: 'Primary stack',
				placeholder: 'Search frameworks...',
				hint: 'Type to filter or use arrow keys.',
				error: '',
				multiple: true,
				clearable: true,
				disabled: false
			};
		} else if (activeId === 'tabs') {
			tabsCfg = { size: 'md', fullWidth: false };
		} else if (activeId === 'card') {
			cardCfg = {
				title: 'Editable paper card',
				subtitle: 'Variant, torn sides, colors & grain',
				body: 'Customize card variant, torn edge sides, custom colors, stacked layers, wobble, and crumpled paper texture.',
				variant: 'default',
				padding: 'md',
				bg: '',
				backdrop: '',
				borderColor: '',
				textColor: '',
				torn: false,
				tornEdges: ['bottom'],
				tornIntensity: 12,
				seed: 77,
				paper: false,
				layered: false
			};
		} else if (activeId === 'decision-box') {
			decisionAction = 'none';
			decisionCfg = {
				title: 'Project receipt',
				subtitle: 'Zero telemetry, offline-ready.',
				body: 'Confirm saving this sheet to your offline workspace.',
				confirmLabel: 'Save sheet',
				cancelLabel: 'Cancel',
				confirmVariant: 'primary',
				variant: 'default',
				torn: false,
				tornIntensity: 12,
				seed: 77,
				paper: false
			};
		} else if (activeId === 'accordion') {
			accCfg = { multiple: false };
		} else if (activeId === 'separator') {
			sepCfg = { orientation: 'horizontal', variant: 'perforated', label: 'tear here' };
		} else if (activeId === 'dither-edge') {
			ditherCfg = {
				side: 'bottom',
				tone: 'auto',
				bgColor: '',
				color: '',
				midColor: '',
				cellSize: 5,
				rows: 22,
				seed: 77,
				paper: false
			};
		} else if (activeId === 'dialog') {
			dialogCfg = {
				title: 'Publish open alternative',
				description: 'Confirm shipping this release to the directory.',
				size: 'md',
				torn: true,
				closeOnBackdrop: true
			};
		} else if (activeId === 'drawer') {
			drawerCfg = {
				side: 'bottom',
				title: 'Quick settings',
				description: 'Local preferences saved on your device.',
				closeOnBackdrop: true
			};
		} else if (activeId === 'popover') {
			popCfg = { placement: 'bottom', align: 'center', effect: 'genie', torn: true };
		} else if (activeId === 'tooltip') {
			tipCfg = { text: 'Built with zero dark patterns', placement: 'top', delay: 140 };
		} else if (activeId === 'badge') {
			badgeCfg = { text: 'Open source', variant: 'accent', size: 'md', dot: true };
		} else if (activeId === 'alert') {
			alertCfg = {
				variant: 'accent',
				title: 'Changes saved locally',
				description: 'No external account or cloud sync required.',
				dismissible: true
			};
			alertKey++;
		} else if (activeId === 'toast') {
			toastCfg = {
				title: 'Export ready',
				description: 'Saved local bundle without tracking.',
				variant: 'accent',
				position: 'bottom-right',
				duration: 3200
			};
		} else if (activeId === 'progress') {
			progVal = 56;
			progCfg = {
				label: 'Bundle progress',
				variant: 'segmented',
				segments: 8,
				thickness: 'md',
				tone: 'accent',
				rounded: true,
				showValue: true,
				autoIncrement: false
			};
		} else if (activeId === 'progress-ring') {
			ringVal = 64;
			ringCfg = {
				label: 'Completion',
				size: 92,
				thickness: 10,
				variant: 'solid',
				segments: 8,
				tone: 'accent',
				rounded: true,
				centerMode: 'value',
				centerText: 'OK',
				autoIncrement: false
			};
		}
		setWobble(activeId, 'off');
	}

	function wobbleAttr(id: ComponentId): string | false {
		const mode = getWobble(id);
		return mode === 'off' ? false : mode;
	}

	const codeSnippet = $derived.by(() => {
		const attrs = (pairs: [string, unknown][]) =>
			pairs
				.filter(([, v]) => v !== false && v !== '' && v !== undefined)
				.map(([k, v]) => (v === true ? k : typeof v === 'number' ? `${k}={${v}}` : `${k}="${v}"`))
				.join(' ');

		switch (activeId) {
			case 'button':
				return `<script lang="ts">\n\timport { Button } from '#lib/components/ui/index.ts';\n<\/script>\n\n<Button ${attrs([
					['variant', btnCfg.variant],
					['size', btnCfg.size],
					['loading', btnCfg.loading],
					['disabled', btnCfg.disabled],
					['fullWidth', btnCfg.fullWidth],
					['wobble', wobbleAttr('button')]
				])}>\n\t${btnCfg.text}\n</Button>`;
			case 'input':
				return `<script lang="ts">\n\timport { Input } from '#lib/components/ui/index.ts';\n\tlet value = $state('');\n<\/script>\n\n<Input bind:value ${attrs([
					['type', inputCfg.type],
					['label', inputCfg.label],
					['placeholder', inputCfg.placeholder],
					['hint', inputCfg.hint],
					['error', inputCfg.error],
					['prefix', inputCfg.prefix],
					['suffix', inputCfg.suffix],
					['size', inputCfg.size],
					['clearable', inputCfg.clearable],
					['required', inputCfg.required],
					['disabled', inputCfg.disabled],
					['readonly', inputCfg.readonly],
					['wobble', wobbleAttr('input')]
				])} />`;
			case 'textarea':
				return `<script lang="ts">\n\timport { Textarea } from '#lib/components/ui/index.ts';\n\tlet value = $state('');\n<\/script>\n\n<Textarea bind:value ${attrs([
					['label', textareaCfg.label],
					['placeholder', textareaCfg.placeholder],
					['hint', textareaCfg.hint],
					['error', textareaCfg.error],
					['rows', textareaCfg.rows],
					['maxlength', textareaCfg.maxlength],
					['showCount', textareaCfg.showCount],
					['autoResize', textareaCfg.autoResize],
					['disabled', textareaCfg.disabled],
					['readonly', textareaCfg.readonly],
					['wobble', wobbleAttr('textarea')]
				])} />`;
			case 'select':
				return `<script lang="ts">\n\timport { Select } from '#lib/components/ui/index.ts';\n\tlet value = $state('');\n\tconst options = [...];\n<\/script>\n\n<Select bind:value {options} ${attrs([
					['label', selectCfg.label],
					['placeholder', selectCfg.placeholder],
					['hint', selectCfg.hint],
					['error', selectCfg.error],
					['size', selectCfg.size],
					['disabled', selectCfg.disabled],
					['wobble', wobbleAttr('select')]
				])} />`;
			case 'checkbox':
				return `<script lang="ts">\n\timport { Checkbox } from '#lib/components/ui/index.ts';\n\tlet checked = $state(true);\n<\/script>\n\n<Checkbox bind:checked ${attrs([
					['label', checkCfg.label],
					['description', checkCfg.description],
					['indeterminate', checkCfg.indeterminate],
					['error', checkCfg.error],
					['disabled', checkCfg.disabled],
					['wobble', wobbleAttr('checkbox')]
				])} />`;
			case 'radio-group':
				return `<script lang="ts">\n\timport { RadioGroup } from '#lib/components/ui/index.ts';\n\tlet value = $state('solo');\n\tconst options = [...];\n<\/script>\n\n<RadioGroup bind:value {options} ${attrs([
					['label', radioCfg.label],
					['orientation', radioCfg.orientation],
					['variant', radioCfg.variant],
					['error', radioCfg.error],
					['disabled', radioCfg.disabled],
					['wobble', wobbleAttr('radio-group')]
				])} />`;
			case 'switch':
				return `<script lang="ts">\n\timport { Switch } from '#lib/components/ui/index.ts';\n\tlet checked = $state(true);\n<\/script>\n\n<Switch bind:checked ${attrs([
					['label', switchCfg.label],
					['description', switchCfg.description],
					['size', switchCfg.size],
					['disabled', switchCfg.disabled]
				])} />`;
			case 'slider':
				return `<script lang="ts">\n\timport { Slider } from '#lib/components/ui/index.ts';\n\tlet value = $state(42);\n<\/script>\n\n<Slider bind:value ${attrs([
					['label', sliderCfg.label],
					['hint', sliderCfg.hint],
					['unit', sliderCfg.unit],
					['min', sliderCfg.min],
					['max', sliderCfg.max],
					['step', sliderCfg.step],
					['showValue', sliderCfg.showValue],
					['showTicks', sliderCfg.showTicks],
					['disabled', sliderCfg.disabled],
					['wobble', wobbleAttr('slider')]
				])} />`;
			case 'otp-input':
				return `<script lang="ts">\n\timport { OtpInput } from '#lib/components/ui/index.ts';\n\tlet value = $state('');\n<\/script>\n\n<OtpInput bind:value ${attrs([
					['label', otpCfg.label],
					['hint', otpCfg.hint],
					['error', otpCfg.error],
					['length', otpCfg.length],
					['mask', otpCfg.mask],
					['disabled', otpCfg.disabled],
					['wobble', wobbleAttr('otp-input')]
				])} />`;
			case 'file-input':
				return `<script lang="ts">\n\timport { FileInput } from '#lib/components/ui/index.ts';\n\tlet files = $state<File[]>([]);\n<\/script>\n\n<FileInput bind:files ${attrs([
					['label', fileCfg.label],
					['hint', fileCfg.hint],
					['accept', fileCfg.accept],
					['error', fileCfg.error],
					['multiple', fileCfg.multiple],
					['disabled', fileCfg.disabled],
					['wobble', wobbleAttr('file-input')]
				])} />`;
			case 'date-input':
				return `<script lang="ts">\n\timport { DateInput } from '#lib/components/ui/index.ts';\n\tlet value = $state('2026-12-04');\n<\/script>\n\n<DateInput bind:value ${attrs([
					['label', dateCfg.label],
					['mode', dateCfg.mode],
					['hint', dateCfg.hint],
					['error', dateCfg.error],
					['clearable', dateCfg.clearable],
					['disabled', dateCfg.disabled],
					['wobble', wobbleAttr('date-input')]
				])} />`;
			case 'color-input':
				return `<script lang="ts">\n\timport { ColorInput } from '#lib/components/ui/index.ts';\n\tlet value = $state('#ffbfea');\n<\/script>\n\n<ColorInput bind:value ${attrs([
					['label', colorCfg.label],
					['hint', colorCfg.hint],
					['showPresets', colorCfg.showPresets],
					['disabled', colorCfg.disabled],
					['wobble', wobbleAttr('color-input')]
				])} />`;
			case 'toggle-group':
				return `<script lang="ts">\n\timport { ToggleGroup } from '#lib/components/ui/index.ts';\n\tlet value = $state(${toggleCfg.type === 'multiple' ? "['web', 'cli']" : "'web'"});\n\tconst options = [...];\n<\/script>\n\n<ToggleGroup bind:value {options} ${attrs([
					['label', toggleCfg.label],
					['type', toggleCfg.type],
					['size', toggleCfg.size],
					['disabled', toggleCfg.disabled],
					['wobble', wobbleAttr('toggle-group')]
				])} />`;
			case 'tag-input':
				return `<script lang="ts">\n\timport { TagInput } from '#lib/components/ui/index.ts';\n\tlet tags = $state(['open-source', 'local-first']);\n<\/script>\n\n<TagInput bind:tags ${attrs([
					['label', tagCfg.label],
					['placeholder', tagCfg.placeholder],
					['hint', tagCfg.hint],
					['error', tagCfg.error],
					['maxTags', tagCfg.maxTags],
					['disabled', tagCfg.disabled],
					['wobble', wobbleAttr('tag-input')]
				])} />`;
			case 'combobox':
				return `<script lang="ts">\n\timport { Combobox } from '#lib/components/ui/index.ts';\n\tlet value = $state(${comboCfg.multiple ? "['svelte', 'vite']" : "'svelte'"});\n\tconst options = [...];\n<\/script>\n\n<Combobox bind:value {options} ${attrs([
					['multiple', comboCfg.multiple],
					['label', comboCfg.label],
					['placeholder', comboCfg.placeholder],
					['hint', comboCfg.hint],
					['error', comboCfg.error],
					['clearable', comboCfg.clearable],
					['disabled', comboCfg.disabled],
					['wobble', wobbleAttr('combobox')]
				])} />`;
			case 'tabs':
				return `<script lang="ts">\n\timport { Tabs } from '#lib/components/ui/index.ts';\n\tlet value = $state('overview');\n\tconst items = [...];\n<\/script>\n\n<Tabs bind:value {items} ${attrs([
					['size', tabsCfg.size],
					['fullWidth', tabsCfg.fullWidth],
					['wobble', wobbleAttr('tabs')]
				])} />`;
			case 'card': {
				const extra =
					cardCfg.torn && !(cardCfg.tornEdges.length === 1 && cardCfg.tornEdges[0] === 'bottom')
						? ` tornEdges={${JSON.stringify(cardCfg.tornEdges)}}`
						: '';
				return `<script lang="ts">\n\timport { Card } from '#lib/components/ui/index.ts';\n<\/script>\n\n<Card ${attrs([
					['title', cardCfg.title],
					['subtitle', cardCfg.subtitle],
					['variant', cardCfg.variant],
					['padding', cardCfg.padding],
					['bg', cardCfg.bg],
					['backdrop', cardCfg.torn ? cardCfg.backdrop : undefined],
					['borderColor', cardCfg.borderColor],
					['textColor', cardCfg.textColor],
					['torn', cardCfg.torn],
					['tornIntensity', cardCfg.torn && cardCfg.tornIntensity !== 12 ? cardCfg.tornIntensity : undefined],
					['seed', cardCfg.torn && cardCfg.seed !== 77 ? cardCfg.seed : undefined],
					['paper', cardCfg.paper],
					['layered', cardCfg.layered],
					['wobble', wobbleAttr('card')]
				])}${extra}>\n\t<p>${cardCfg.body}</p>\n</Card>`;
			}
			case 'decision-box':
				return `<script lang="ts">\n\timport { DecisionBox } from '#lib/components/ui/index.ts';\n<\/script>\n\n<DecisionBox ${attrs([
					['title', decisionCfg.title],
					['subtitle', decisionCfg.subtitle],
					['variant', decisionCfg.variant],
					['confirmLabel', decisionCfg.confirmLabel],
					['cancelLabel', decisionCfg.cancelLabel],
					['confirmVariant', decisionCfg.confirmVariant],
					['torn', decisionCfg.torn],
					[
						'tornIntensity',
						decisionCfg.torn && decisionCfg.tornIntensity !== 12 ? decisionCfg.tornIntensity : undefined
					],
					['seed', decisionCfg.torn && decisionCfg.seed !== 77 ? decisionCfg.seed : undefined],
					['paper', decisionCfg.paper],
					['wobble', wobbleAttr('decision-box')]
				])}>\n\t<p>${decisionCfg.body}</p>\n</DecisionBox>`;
			case 'accordion':
				return `<script lang="ts">\n\timport { Accordion } from '#lib/components/ui/index.ts';\n\tlet value = $state('palette');\n\tconst items = [...];\n<\/script>\n\n<Accordion bind:value {items} ${attrs([
					['multiple', accCfg.multiple],
					['wobble', wobbleAttr('accordion')]
				])} />`;
			case 'separator':
				return `<script lang="ts">\n\timport { Separator } from '#lib/components/ui/index.ts';\n<\/script>\n\n<Separator ${attrs([
					['orientation', sepCfg.orientation],
					['variant', sepCfg.variant],
					['label', sepCfg.orientation === 'horizontal' ? sepCfg.label : '']
				])} />`;
			case 'dither-edge':
				return `<script lang="ts">\n\timport { DitherEdge } from '#lib/components/ui/index.ts';\n<\/script>\n\n<DitherEdge ${attrs([
					['side', ditherCfg.side],
					['tone', ditherCfg.tone !== 'auto' ? ditherCfg.tone : undefined],
					['bgColor', ditherCfg.bgColor],
					['color', ditherCfg.color],
					['midColor', ditherCfg.midColor],
					['cellSize', ditherCfg.cellSize !== 5 ? ditherCfg.cellSize : undefined],
					['rows', ditherCfg.rows !== 22 ? ditherCfg.rows : undefined],
					['seed', ditherCfg.seed !== 77 ? ditherCfg.seed : undefined],
					['paper', ditherCfg.paper]
				])} />`;
			case 'dialog':
				return `<script lang="ts">\n\timport { Dialog, Button } from '#lib/components/ui/index.ts';\n\tlet open = $state(false);\n<\/script>\n\n<Button onclick={() => (open = true)}>Open Dialog</Button>\n<Dialog bind:open ${attrs([
					['title', dialogCfg.title],
					['description', dialogCfg.description],
					['size', dialogCfg.size],
					['torn', dialogCfg.torn],
					['closeOnBackdrop', dialogCfg.closeOnBackdrop],
					['wobble', wobbleAttr('dialog')]
				])}>\n\t<p>Modal content</p>\n</Dialog>`;
			case 'drawer':
				return `<script lang="ts">\n\timport { Drawer, Button } from '#lib/components/ui/index.ts';\n\tlet open = $state(false);\n<\/script>\n\n<Button onclick={() => (open = true)}>Open Drawer</Button>\n<Drawer bind:open ${attrs([
					['side', drawerCfg.side],
					['title', drawerCfg.title],
					['description', drawerCfg.description],
					['closeOnBackdrop', drawerCfg.closeOnBackdrop]
				])}>\n\t<p>Drawer sheet content</p>\n</Drawer>`;
			case 'popover':
				return `<script lang="ts">\n\timport { Popover, Button } from '#lib/components/ui/index.ts';\n<\/script>\n\n<Popover ${attrs([
					['placement', popCfg.placement],
					['align', popCfg.align],
					['effect', popCfg.effect],
					['torn', popCfg.torn],
					['wobble', wobbleAttr('popover')]
				])}>\n\t{#snippet trigger({ toggle })}\n\t\t<Button onclick={toggle}>Toggle</Button>\n\t{/snippet}\n\t<p>Anchored popover content</p>\n</Popover>`;
			case 'tooltip':
				return `<script lang="ts">\n\timport { Tooltip, Button } from '#lib/components/ui/index.ts';\n<\/script>\n\n<Tooltip ${attrs([
					['text', tipCfg.text],
					['placement', tipCfg.placement],
					['delay', tipCfg.delay]
				])}>\n\t<Button>Hover me</Button>\n</Tooltip>`;
			case 'badge':
				return `<script lang="ts">\n\timport { Badge } from '#lib/components/ui/index.ts';\n<\/script>\n\n<Badge ${attrs([
					['variant', badgeCfg.variant],
					['size', badgeCfg.size],
					['dot', badgeCfg.dot],
					['wobble', wobbleAttr('badge')]
				])}>${badgeCfg.text}</Badge>`;
			case 'alert':
				return `<script lang="ts">\n\timport { Alert } from '#lib/components/ui/index.ts';\n<\/script>\n\n<Alert ${attrs([
					['variant', alertCfg.variant],
					['title', alertCfg.title],
					['description', alertCfg.description],
					['dismissible', alertCfg.dismissible],
					['wobble', wobbleAttr('alert')]
				])} />`;
			case 'toast':
				return `<script lang="ts">\n\timport { Toast, Button } from '#lib/components/ui/index.ts';\n\tlet open = $state(false);\n<\/script>\n\n<Button onclick={() => (open = true)}>Show Toast</Button>\n<Toast bind:open ${attrs([
					['title', toastCfg.title],
					['description', toastCfg.description],
					['variant', toastCfg.variant],
					['position', toastCfg.position],
					['duration', toastCfg.duration],
					['wobble', wobbleAttr('toast')]
				])} />`;
			case 'progress':
				return `<script lang="ts">\n\timport { Progress } from '#lib/components/ui/index.ts';\n\tlet value = $state(${Math.round(progVal)});\n<\/script>\n\n<Progress bind:value ${attrs([
					['label', progCfg.label],
					['variant', progCfg.variant],
					['segments', progCfg.variant === 'segmented' ? progCfg.segments : undefined],
					['thickness', progCfg.thickness],
					['tone', progCfg.tone],
					['rounded', progCfg.rounded],
					['showValue', progCfg.showValue],
					['autoIncrement', progCfg.autoIncrement]
				])} />`;
			case 'progress-ring':
				return `<script lang="ts">\n\timport { ProgressRing } from '#lib/components/ui/index.ts';\n\tlet value = $state(${Math.round(ringVal)});\n<\/script>\n\n<ProgressRing bind:value ${attrs([
					['label', ringCfg.label],
					['size', ringCfg.size],
					['thickness', ringCfg.thickness],
					['variant', ringCfg.variant],
					['segments', ringCfg.variant === 'segmented' ? ringCfg.segments : undefined],
					['tone', ringCfg.tone],
					['rounded', ringCfg.rounded],
					['centerMode', ringCfg.centerMode !== 'value' ? ringCfg.centerMode : undefined],
					['centerText', ringCfg.centerMode === 'text' ? ringCfg.centerText : undefined],
					['autoIncrement', ringCfg.autoIncrement]
				])} />`;
		}
	});

	async function copyCode() {
		try {
			await navigator.clipboard.writeText(codeSnippet);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			// clipboard unavailable
		}
	}

	function inspectComponent(id: ComponentId) {
		activeTab = 'preview';
		void goto(`/ui/${id}`);
	}
</script>

<svelte:head>
	<title
		>{viewMode === 'palette'
			? 'palette · ui'
			: viewMode === 'icons'
				? 'icons · ui'
				: viewMode === 'all'
					? 'all elements · ui'
					: `${activeMeta.name.toLowerCase()} · ui`} · unenshittify</title
	>
	<meta name="theme-color" content={shellDark ? '#09090b' : '#ffffff'} />
	<meta
		name="description"
		content="Interactive UI component playground and template showcase for unenshittify."
	/>
</svelte:head>

<div class="showcase" class:is-dark={shellDark}>
	<header class="topbar">
		<div class="topbar-left">
			<a class="brand" href="/ui/{activeId}">
				<span class="brand-dot" aria-hidden="true"></span>
				<span>unenshittify</span>
				<span class="brand-slash">/</span>
				<span class="brand-sub">ui</span>
			</a>
			<div class="topbar-navs">
				<nav class="top-nav" aria-label="Components">
					<a
						href="/ui/{activeId}"
						class="nav-pill"
						class:is-active={viewMode === 'single'}
					>
						Component
					</a>
					<a
						href="/ui/all"
						class="nav-pill"
						class:is-active={viewMode === 'all'}
					>
						All Elements ({COMPONENTS.length})
					</a>
				</nav>

				<nav class="top-nav" aria-label="Foundations">
					<a
						href="/ui/palette"
						class="nav-pill"
						class:is-active={viewMode === 'palette'}
					>
						Palette &amp; Fonts
					</a>
					<a
						href="/ui/icons"
						class="nav-pill"
						class:is-active={viewMode === 'icons'}
					>
						Icons
					</a>
				</nav>
			</div>
		</div>

		<div class="topbar-right">
			<a class="ghost-link" href="/">← Back to site</a>
			<button
				type="button"
				class="shell-btn"
				onclick={() => (shellDark = !shellDark)}
				aria-label="Toggle docs shell theme"
			>
				{shellDark ? 'Docs: Dark' : 'Docs: Light'}
			</button>
		</div>
	</header>

	<div class="workspace">
		<aside class="sidebar">
			<div class="sidebar-search">
				<input
					type="search"
					placeholder="Filter components..."
					bind:value={search}
					aria-label="Filter components"
				/>
			</div>

			<div class="sidebar-scroll">
				{#each CATEGORIES as cat (cat)}
					{@const items = filteredComponents.filter((c) => c.category === cat)}
					{#if items.length > 0}
						<div class="cat-group">
							<p class="cat-title">{cat}</p>
							<ul>
								{#each items as item (item.id)}
									<li>
										<a
											href="/ui/{item.id}"
											class="side-item"
											class:is-active={viewMode === 'single' && activeId === item.id}
											onclick={() => (activeTab = 'preview')}
										>
											{item.name}
										</a>
									</li>
								{/each}
							</ul>
						</div>
					{/if}
				{/each}
			</div>
		</aside>

		<main class="content">
			<!-- Shared stage controls bar -->
			<div class="stage-controls">
				<div class="palette-legend" title={previewMode === 'dark' ? 'Dark palette' : 'Light mascot palette'}>
					{#if previewMode === 'dark'}
						<span class="swatch" style:background="#141414" title="Ground #141414"></span>
						<span class="swatch" style:background="#1c1c1c" title="Surface #1c1c1c"></span>
						<span class="swatch" style:background="#59544e" title="Neutral rim #59544e"></span>
						<span class="swatch" style:background="#7655f2" title="Violet fill #7655f2"></span>
						<span class="swatch" style:background="#c2b2ff" title="Lavender rim #c2b2ff"></span>
						<span class="swatch" style:background="#fff5ed" title="Paper ink #fff5ed"></span>
						<span class="legend-text">Dark palette</span>
					{:else}
						<span class="swatch" style:background="#1a0738" title="Dark purple rim"></span>
						<span class="swatch" style:background="#ffbfea" title="Pink #ffbfea"></span>
						<span class="swatch" style:background="#fff5ed" title="Paper #fff5ed"></span>
						<span class="swatch" style:background="#f1e6dc" title="Beige #f1e6dc"></span>
						<span class="swatch" style:background="#6b4718" title="Brown #6b4718"></span>
						<span class="legend-text">Mascot palette</span>
					{/if}
				</div>

				<div class="stage-toggles">
					<div class="seg" role="group" aria-label="Template theme mode">
						<button
							type="button"
							class:is-on={previewMode === 'light'}
							onclick={() => (previewMode = 'light')}
						>
							Light
						</button>
						<button
							type="button"
							class:is-on={previewMode === 'dark'}
							onclick={() => (previewMode = 'dark')}
						>
							Dark
						</button>
					</div>

					<div class="seg" role="group" aria-label="Template font">
						<button
							type="button"
							class:is-on={previewFont === 'site'}
							onclick={() => (previewFont = 'site')}
						>
							Site Fonts
						</button>
						<button
							type="button"
							class:is-on={previewFont === 'sans'}
							onclick={() => (previewFont = 'sans')}
						>
							Sans
						</button>
					</div>

					<button
						type="button"
						class="grain-btn"
						class:is-on={usePaperTexture}
						onclick={() => (usePaperTexture = !usePaperTexture)}
					>
						Paper texture: {usePaperTexture ? 'On' : 'Off'}
					</button>

					<span
						class="wobble-quota"
						title="Click/key wobble can be used freely; forced always-on wobble is capped at {MAX_ALWAYS_WOBBLE}"
					>
						Always wobble: {alwaysCount}/{MAX_ALWAYS_WOBBLE}
						{#if anyWobbleCount > 0}
							<button type="button" class="quota-clear" onclick={() => (wobbleModes = {})}>
								clear
							</button>
						{/if}
					</span>
				</div>
			</div>

			{#if viewMode === 'palette'}
				<div class="doc-head">
					<div class="crumb">Foundations · Colours &amp; Typography</div>
					<h1>Palette &amp; Fonts</h1>
					<p class="doc-desc">
						Light mascot colours, dark charcoal &amp; violet substitutes, and the 16px pixel typefaces. Click any colour card to copy its hex value.
					</p>
				</div>

				<div class="palette-page">
					<section
						class="pal-sheet ui-theme"
						data-ui-mode="light"
						data-ui-font={previewFont}
						style:background-image={paperUrl ? `url("${paperUrl}")` : undefined}
					>
						<header class="pal-sheet-head">
							<h2 class="pal-sheet-title">unenshittify colours</h2>
							<p class="pal-sheet-sub">all picked from httperry's mascot</p>
						</header>

						<div class="pal-swatches">
							{#each PALETTE_LIGHT_MAIN as sw (sw.name)}
								{@const isCopied = copiedHex === `light:${sw.hex}`}
								<button
									type="button"
									class="pal-card"
									onclick={() => copyPaletteHex('light', sw.hex)}
									title="Copy {sw.hex}"
								>
									<span class="pal-box" style:background={sw.hex}></span>
									<span class="pal-labels">
										<span class="pal-name">{isCopied ? 'copied!' : sw.name}</span>
										<span class="pal-hex">{sw.hex}</span>
									</span>
								</button>
							{/each}
						</div>
					</section>

					<section
						class="pal-sheet ui-theme"
						data-ui-mode="dark"
						data-ui-font={previewFont}
						style:background-image={paperUrl ? `url("${paperUrl}")` : undefined}
					>
						<header class="pal-sheet-head">
							<h2 class="pal-sheet-title">dark mode colours</h2>
							<p class="pal-sheet-sub">charcoal surfaces, luminous rim &amp; violet substituting pink</p>
						</header>

						<div class="pal-swatches">
							{#each PALETTE_DARK_MAIN as sw (sw.name)}
								{@const isCopied = copiedHex === `dark:${sw.hex}`}
								<button
									type="button"
									class="pal-card"
									onclick={() => copyPaletteHex('dark', sw.hex)}
									title="Copy {sw.hex}"
								>
									<span class="pal-box" style:background={sw.hex}></span>
									<span class="pal-labels">
										<span class="pal-name">{isCopied ? 'copied!' : sw.name}</span>
										<span class="pal-hex">{sw.hex}</span>
									</span>
								</button>
							{/each}
						</div>
					</section>

					<section
						class="pal-sheet ui-theme"
						data-ui-mode={previewMode}
						data-ui-font="site"
						style:background-image={paperUrl ? `url("${paperUrl}")` : undefined}
					>
						<header class="pal-sheet-head">
							<h2 class="pal-sheet-title">site fonts</h2>
							<p class="pal-sheet-sub">
								drawn on a 16px pixel grid — sharpest at 16, 32, 48, and 64px
							</p>
						</header>

						<div class="font-grid">
							{#each SITE_FONTS as f (f.id)}
								<article class="font-card">
									<div class="font-card-head">
										<div>
											<h3 class="font-card-title font-is-{f.id}">{f.name}</h3>
											<p class="font-card-role">{f.role}</p>
										</div>
										<code class="font-token">{f.token}</code>
									</div>

									<div class="font-specimen font-is-{f.id}">
										{f.specimen}
									</div>

									<div class="font-scale">
										<div class="font-scale-row">
											<span class="font-px">48px</span>
											<span class="font-scale-text font-is-{f.id}" style:font-size="48px"
												>Aa Bb</span
											>
										</div>
										<div class="font-scale-row">
											<span class="font-px">32px</span>
											<span class="font-scale-text font-is-{f.id}" style:font-size="32px"
												>Aa Bb Cc 123</span
											>
										</div>
										<div class="font-scale-row">
											<span class="font-px">16px</span>
											<span class="font-scale-text font-is-{f.id}" style:font-size="16px"
												>{f.alphabet}</span
											>
										</div>
									</div>

									<div class="font-card-foot">
										<span>{f.grid}</span>
										<code>{f.file}</code>
									</div>
								</article>
							{/each}
						</div>
					</section>
				</div>
			{:else if viewMode === 'icons'}
				<div class="doc-head">
					<div class="crumb">Foundations · Iconography</div>
					<h1>Pixel Icons</h1>
					<p class="doc-desc">
						{PIXELART_ICON_NAMES.length} crisp pixel-grid SVGs combining
						<code>pixelarticons</code> (MIT, 24×24), <code>Memory Icons</code> (Apache 2.0, 22×22),
						and <code>HackerNoon Pixel</code> (CC BY 4.0, 24×24). Click any tile to copy its
						<code>&lt;Icon /&gt;</code> tag.
					</p>
				</div>

				<div class="palette-page">
					<section
						class="pal-sheet ui-theme"
						data-ui-mode={previewMode}
						data-ui-font={previewFont}
						style:background-image={paperUrl ? `url("${paperUrl}")` : undefined}
					>
						<div class="icons-toolbar">
							<input
								class="icons-search"
								type="search"
								placeholder="Filter {PIXELART_ICON_NAMES.length} icons..."
								bind:value={iconSearch}
								aria-label="Filter icons"
							/>
							<div class="icons-ctrls">
								<div class="icons-sizes" role="group" aria-label="Icon pack filter">
									{#each [['all', 'all'], ['pixelarticons', 'pixelarticons'], ['memory', 'memory'], ['pixel', 'hn pixel']] as [packVal, packLabel] (packVal)}
										<button
											type="button"
											class="icons-size-btn"
											class:is-active={iconPack === packVal}
											onclick={() => (iconPack = packVal as 'all' | PixelIconPack)}
										>
											{packLabel}
										</button>
									{/each}
								</div>
								{#if iconPack === 'all' || iconPack === 'pixelarticons'}
									<div class="icons-sizes" role="group" aria-label="Icon style filter">
										{#each ['all', 'classic', 'sharp'] as v (v)}
											<button
												type="button"
												class="icons-size-btn"
												class:is-active={iconVariant === v}
												onclick={() => (iconVariant = v as 'all' | 'classic' | 'sharp')}
											>
												{v}
											</button>
										{/each}
									</div>
								{/if}
								<div class="icons-sizes" role="group" aria-label="Icon preview size">
									{#each [16, 24, 32, 48] as sz (sz)}
										<button
											type="button"
											class="icons-size-btn"
											class:is-active={iconCfg.size === sz}
											onclick={() => (iconCfg.size = sz)}
										>
											{sz}px
										</button>
									{/each}
								</div>
								<label class="icons-crisp">
									<input type="checkbox" bind:checked={iconCfg.crisp} />
									<span>crispEdges</span>
								</label>
								<span class="pal-sheet-sub">{filteredIcons.length} icons</span>
							</div>
						</div>

						<div class="icon-hero">
							<Icon name={iconCfg.name} size={iconCfg.size} crisp={iconCfg.crisp} />
							<div class="icon-hero-meta">
								<strong>
									{copiedIcon === iconCfg.name ? 'Copied snippet!' : iconCfg.name}
								</strong>
								<code>
									&lt;Icon name="{iconCfg.name}" size=&#123;{iconCfg.size}&#125;{iconCfg.crisp
										? ''
										: ' crisp={false}'} /&gt;
								</code>
							</div>
							<button
								type="button"
								class="icons-copy-btn"
								onclick={() => copyIconUsage(iconCfg.name)}
							>
								{copiedIcon === iconCfg.name ? 'Copied!' : 'Copy tag'}
							</button>
						</div>

						{#if filteredIcons.length === 0}
							<p class="pal-sheet-sub">No icons match "{iconSearch}".</p>
						{:else}
							<div class="icon-grid">
								{#each filteredIcons as iconName (iconName)}
									{@const colonIdx = iconName.indexOf(':')}
									{@const shortLabel = colonIdx === -1 ? iconName : iconName.slice(colonIdx + 1)}
									<button
										type="button"
										class="icon-tile"
										class:is-selected={iconCfg.name === iconName}
										onclick={() => copyIconUsage(iconName)}
										title='Click to copy <Icon name="{iconName}" />'
									>
										<Icon name={iconName} size={iconCfg.size} crisp={iconCfg.crisp} />
										<span class="icon-tile-name">
											{copiedIcon === iconName ? 'copied!' : shortLabel}
										</span>
									</button>
								{/each}
							</div>
						{/if}
					</section>
				</div>
			{:else if viewMode === 'all'}
				<div class="doc-head">
					<div class="crumb">Overview · UI Library</div>
					<h1>All UI Elements</h1>
					<p class="doc-desc">
						Every input, container, overlay, feedback, and progress component rendered together inside
						the <strong>{previewMode}</strong> template theme. Interactive elements support
						<code>wobble</code> on pointer press / key events (<code>interact</code>) or
						forced <code>always</code> (capped at {MAX_ALWAYS_WOBBLE} elements).
					</p>
				</div>

				<div
					class="all-grid ui-theme"
					data-ui-mode={previewMode}
					data-ui-font={previewFont}
					style:background-image={paperUrl ? `url("${paperUrl}")` : undefined}
				>
					<article class="all-card">
						<header>
							<h3>Button</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('button') === 'interact'}
									class:is-on={getWobble('button') === 'always'}
									onclick={() => cycleWobble('button')}
								>
									{wobbleLabel('button')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('button')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo row-wrap">
							<Button variant="primary" wobble={getWobble('button')} onclick={() => btnClicks++}
								>Primary ({btnClicks})</Button
							>
							<Button variant="secondary" wobble={getWobble('button')}>Secondary</Button>
							<Button variant="outline" wobble={getWobble('button')}>Outline</Button>
							<Button variant="ghost">Ghost</Button>
							<Button variant="danger" wobble={getWobble('button')}>Danger</Button>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Input</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('input') === 'interact'}
									class:is-on={getWobble('input') === 'always'}
									onclick={() => cycleWobble('input')}
								>
									{wobbleLabel('input')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('input')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Input
								bind:value={inputVal}
								label="Project handle"
								placeholder="open-tube"
								prefix="@"
								clearable
								wobble={getWobble('input')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Textarea</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('textarea') === 'interact'}
									class:is-on={getWobble('textarea') === 'always'}
									onclick={() => cycleWobble('textarea')}
								>
									{wobbleLabel('textarea')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('textarea')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Textarea
								bind:value={textareaVal}
								label="Notes"
								placeholder="Write something..."
								rows={3}
								maxlength={160}
								showCount
								wobble={getWobble('textarea')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Select</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('select') === 'interact'}
									class:is-on={getWobble('select') === 'always'}
									onclick={() => cycleWobble('select')}
								>
									{wobbleLabel('select')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('select')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Select
								bind:value={selectVal}
								options={SELECT_OPTIONS}
								label="Target category"
								placeholder="Choose one..."
								wobble={getWobble('select')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Checkbox</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('checkbox') === 'interact'}
									class:is-on={getWobble('checkbox') === 'always'}
									onclick={() => cycleWobble('checkbox')}
								>
									{wobbleLabel('checkbox')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('checkbox')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Checkbox
								bind:checked={checkVal}
								label="Open source license"
								description="Release under MIT, GPL, or Apache-2.0."
								wobble={getWobble('checkbox')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Radio Group</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('radio-group') === 'interact'}
									class:is-on={getWobble('radio-group') === 'always'}
									onclick={() => cycleWobble('radio-group')}
								>
									{wobbleLabel('radio-group')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('radio-group')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<RadioGroup
								bind:value={radioVal}
								options={RADIO_OPTIONS}
								label="Track"
								variant="card"
								wobble={getWobble('radio-group')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Switch</h3>
							<div class="card-actions">
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('switch')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Switch
								bind:checked={switchVal}
								label="Offline-first storage"
								description="Keep all user data local."
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Toggle Group</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('toggle-group') === 'interact'}
									class:is-on={getWobble('toggle-group') === 'always'}
									onclick={() => cycleWobble('toggle-group')}
								>
									{wobbleLabel('toggle-group')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('toggle-group')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<ToggleGroup
								bind:value={toggleSingleVal}
								options={TOGGLE_OPTIONS}
								label="Target platform"
								wobble={getWobble('toggle-group')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Slider</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('slider') === 'interact'}
									class:is-on={getWobble('slider') === 'always'}
									onclick={() => cycleWobble('slider')}
								>
									{wobbleLabel('slider')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('slider')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Slider
								bind:value={sliderVal}
								label="Hours"
								unit="h"
								showTicks
								wobble={getWobble('slider')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>OTP Input</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('otp-input') === 'interact'}
									class:is-on={getWobble('otp-input') === 'always'}
									onclick={() => cycleWobble('otp-input')}
								>
									{wobbleLabel('otp-input')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('otp-input')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<OtpInput
								bind:value={otpVal}
								label="Passcode"
								length={6}
								wobble={getWobble('otp-input')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Date & Time</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('date-input') === 'interact'}
									class:is-on={getWobble('date-input') === 'always'}
									onclick={() => cycleWobble('date-input')}
								>
									{wobbleLabel('date-input')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('date-input')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<DateInput bind:value={dateVal} label="Launch date" wobble={getWobble('date-input')} />
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Color Input</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('color-input') === 'interact'}
									class:is-on={getWobble('color-input') === 'always'}
									onclick={() => cycleWobble('color-input')}
								>
									{wobbleLabel('color-input')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('color-input')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<ColorInput
								bind:value={colorVal}
								label="Accent swatch"
								wobble={getWobble('color-input')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Tag Input</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('tag-input') === 'interact'}
									class:is-on={getWobble('tag-input') === 'always'}
									onclick={() => cycleWobble('tag-input')}
								>
									{wobbleLabel('tag-input')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('tag-input')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<TagInput bind:tags={tagsVal} label="Tags" wobble={getWobble('tag-input')} />
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>File Input</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('file-input') === 'interact'}
									class:is-on={getWobble('file-input') === 'always'}
									onclick={() => cycleWobble('file-input')}
								>
									{wobbleLabel('file-input')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('file-input')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<FileInput
								bind:files={fileVal}
								label="Attachments"
								multiple
								wobble={getWobble('file-input')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Combobox</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('combobox') === 'interact'}
									class:is-on={getWobble('combobox') === 'always'}
									onclick={() => cycleWobble('combobox')}
								>
									{wobbleLabel('combobox')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('combobox')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Combobox
								bind:value={comboMultiVal}
								options={COMBOBOX_OPTIONS}
								multiple
								label="Stack"
								wobble={getWobble('combobox')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Tabs</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('tabs') === 'interact'}
									class:is-on={getWobble('tabs') === 'always'}
									onclick={() => cycleWobble('tabs')}
								>
									{wobbleLabel('tabs')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('tabs')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Tabs bind:value={tabsVal} items={TAB_ITEMS} wobble={getWobble('tabs')} />
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Card</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('card') === 'interact'}
									class:is-on={getWobble('card') === 'always'}
									onclick={() => cycleWobble('card')}
								>
									{wobbleLabel('card')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('card')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Card
								title="Layered craft card"
								subtitle="Paper grain + torn bottom"
								variant="accent"
								torn
								paper
								layered
								wobble={getWobble('card')}
							>
								<p style="margin:0">Customize variant, torn sides, colors & grain.</p>
							</Card>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Decision Box</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('decision-box') === 'interact'}
									class:is-on={getWobble('decision-box') === 'always'}
									onclick={() => cycleWobble('decision-box')}
								>
									{wobbleLabel('decision-box')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('decision-box')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<DecisionBox
								title="Project receipt"
								subtitle="Zero telemetry, offline-ready."
								confirmLabel="Save sheet"
								cancelLabel="Cancel"
								torn
								wobble={getWobble('decision-box')}
							>
								<p style="margin:0">Prompt card with confirm & cancel actions.</p>
							</DecisionBox>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Accordion</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('accordion') === 'interact'}
									class:is-on={getWobble('accordion') === 'always'}
									onclick={() => cycleWobble('accordion')}
								>
									{wobbleLabel('accordion')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('accordion')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Accordion
								bind:value={accVal}
								items={ACCORDION_ITEMS.slice(0, 2)}
								wobble={getWobble('accordion')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Separator</h3>
							<div class="card-actions">
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('separator')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Separator variant="solid" />
							<Separator variant="perforated" label="tear here" />
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Dither Edge</h3>
							<div class="card-actions">
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('dither-edge')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<div style="width:100%; border-radius:8px; overflow:hidden;">
								<div style="padding:10px 14px; font-size:0.84rem; background:var(--ui-bg); color:var(--ui-ink);">Top page section</div>
								<DitherEdge tone="auto" rows={12} cellSize={4} />
								<div style="padding:10px 14px; font-size:0.84rem; background:var(--ui-border); color:var(--ui-ink-inverse);">
									Next landing band
								</div>
							</div>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Dialog</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('dialog') === 'interact'}
									class:is-on={getWobble('dialog') === 'always'}
									onclick={() => cycleWobble('dialog')}
								>
									{wobbleLabel('dialog')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('dialog')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo row-wrap">
							<Button size="sm" onclick={() => (dialogOpen = true)}>Open Dialog</Button>
							<Dialog
								bind:open={dialogOpen}
								title={dialogCfg.title}
								description={dialogCfg.description}
								torn={dialogCfg.torn}
								wobble={getWobble('dialog')}
							>
								<p style="margin:0">Modal overlay inheriting active preview theme.</p>
								{#snippet footer()}
									<Button size="sm" variant="outline" onclick={() => (dialogOpen = false)}>Close</Button>
								{/snippet}
							</Dialog>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Drawer</h3>
							<div class="card-actions">
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('drawer')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo row-wrap">
							<Button size="sm" variant="secondary" onclick={() => (drawerOpen = true)}
								>Open Drawer</Button
							>
							<Drawer
								bind:open={drawerOpen}
								side={drawerCfg.side}
								title={drawerCfg.title}
								description={drawerCfg.description}
							>
								<p style="margin:0">Responsive bottom/side sheet drawer.</p>
							</Drawer>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Popover</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('popover') === 'interact'}
									class:is-on={getWobble('popover') === 'always'}
									onclick={() => cycleWobble('popover')}
								>
									{wobbleLabel('popover')}
								</button>
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('popover')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo row-wrap">
							<Popover torn wobble={getWobble('popover')}>
								{#snippet trigger({ toggle })}
									<Button size="sm" variant="outline" onclick={toggle}>Open Popover</Button>
								{/snippet}
								<p style="margin:0">Anchored paper note with torn edge.</p>
							</Popover>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Tooltip</h3>
							<div class="card-actions">
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('tooltip')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo row-wrap">
							<Tooltip text="Zero cloud telemetry">
								<Button size="sm" variant="secondary">Hover me</Button>
							</Tooltip>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Badge</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('badge') === 'interact'}
									class:is-on={getWobble('badge') === 'always'}
									onclick={() => cycleWobble('badge')}
								>
									{wobbleLabel('badge')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('badge')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo row-wrap">
							<Badge variant="accent" dot wobble={getWobble('badge')}>Active</Badge>
							<Badge variant="neutral">Neutral</Badge>
							<Badge variant="success" dot>Verified</Badge>
							<Badge variant="danger">Error</Badge>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Alert</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('alert') === 'interact'}
									class:is-on={getWobble('alert') === 'always'}
									onclick={() => cycleWobble('alert')}
								>
									{wobbleLabel('alert')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('alert')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Alert
								variant="accent"
								title="Saved locally"
								description="Zero third-party scripts."
								wobble={getWobble('alert')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Toast</h3>
							<div class="card-actions">
								<button
									type="button"
									class="wobble-btn"
									class:is-interact={getWobble('toast') === 'interact'}
									class:is-on={getWobble('toast') === 'always'}
									onclick={() => cycleWobble('toast')}
								>
									{wobbleLabel('toast')}
								</button>
								<button type="button" class="inspect-btn" onclick={() => inspectComponent('toast')}
									>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo row-wrap">
							<Button size="sm" onclick={() => (toastOpen = true)}>Show Toast</Button>
							<Toast
								bind:open={toastOpen}
								title={toastCfg.title}
								description={toastCfg.description}
								variant={toastCfg.variant}
								position={toastCfg.position}
								duration={toastCfg.duration}
								wobble={getWobble('toast')}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Progress Bar</h3>
							<div class="card-actions">
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('progress')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo">
							<Progress
								bind:value={progVal}
								label="Auto build"
								thickness="sm"
								autoIncrement
							/>
							<Progress
								value={68}
								label="Splitted (8)"
								variant="segmented"
								segments={8}
								thickness="md"
							/>
							<Progress
								value={55}
								label="Striped xl"
								variant="striped"
								thickness="lg"
								tone="success"
								showValue={false}
							/>
						</div>
					</article>

					<article class="all-card">
						<header>
							<h3>Progress Ring</h3>
							<div class="card-actions">
								<button
									type="button"
									class="inspect-btn"
									onclick={() => inspectComponent('progress-ring')}>Inspect →</button
								>
							</div>
						</header>
						<div class="all-demo row-wrap">
							<ProgressRing
								bind:value={ringVal}
								size={78}
								thickness={9}
								autoIncrement
								label="Auto"
							/>
							<ProgressRing
								value={75}
								size={78}
								thickness={9}
								variant="segmented"
								segments={8}
								tone="success"
								label="Splitted"
							/>
							<ProgressRing
								value={80}
								size={78}
								thickness={9}
								tone="ink"
								centerMode="empty"
								label="Empty"
							/>
						</div>
					</article>
				</div>
			{:else}
				<!-- Single Component View -->
				<div class="doc-head">
					<div class="crumb">Components · {activeMeta.category} · {activeMeta.name}</div>
					<h1>{activeMeta.name}</h1>
					<p class="doc-desc">{activeMeta.description}</p>
					<p class="doc-notes">{activeMeta.notes}</p>
				</div>

				<div class="preview-card">
					<div class="preview-tabs">
						<div class="tab-list" role="tablist">
							<button
								type="button"
								role="tab"
								aria-selected={activeTab === 'preview'}
								class:is-active={activeTab === 'preview'}
								onclick={() => (activeTab = 'preview')}
							>
								Preview
							</button>
							<button
								type="button"
								role="tab"
								aria-selected={activeTab === 'code'}
								class:is-active={activeTab === 'code'}
								onclick={() => (activeTab = 'code')}
							>
								Code
							</button>
						</div>

						{#if activeTab === 'code'}
							<button type="button" class="copy-btn" onclick={copyCode}>
								{copied ? 'Copied!' : 'Copy snippet'}
							</button>
						{:else}
							<span class="theme-chip">
								theme: {previewMode} · {previewFont === 'site' ? 'site fonts' : 'sans'}
							</span>
						{/if}
					</div>

					{#if activeTab === 'preview'}
						<div
							class="preview-stage ui-theme"
							data-ui-mode={previewMode}
							data-ui-font={previewFont}
							style:background-image={paperUrl ? `url("${paperUrl}")` : undefined}
						>
							<div class="stage-inner">
								{#if activeId === 'button'}
									<Button
										variant={btnCfg.variant}
										size={btnCfg.size}
										loading={btnCfg.loading}
										disabled={btnCfg.disabled}
										fullWidth={btnCfg.fullWidth}
										wobble={getWobble('button')}
										onclick={() => btnClicks++}
									>
										{btnCfg.text || 'Button'}
									</Button>
								{:else if activeId === 'input'}
									<Input
										bind:value={inputVal}
										type={inputCfg.type}
										label={inputCfg.label}
										placeholder={inputCfg.placeholder}
										hint={inputCfg.hint}
										error={inputCfg.error}
										prefix={inputCfg.prefix}
										suffix={inputCfg.suffix}
										size={inputCfg.size}
										clearable={inputCfg.clearable}
										required={inputCfg.required}
										disabled={inputCfg.disabled}
										readonly={inputCfg.readonly}
										wobble={getWobble('input')}
									/>
								{:else if activeId === 'textarea'}
									<Textarea
										bind:value={textareaVal}
										label={textareaCfg.label}
										placeholder={textareaCfg.placeholder}
										hint={textareaCfg.hint}
										error={textareaCfg.error}
										rows={textareaCfg.rows}
										maxlength={textareaCfg.maxlength || undefined}
										showCount={textareaCfg.showCount}
										autoResize={textareaCfg.autoResize}
										disabled={textareaCfg.disabled}
										readonly={textareaCfg.readonly}
										wobble={getWobble('textarea')}
									/>
								{:else if activeId === 'select'}
									<Select
										bind:value={selectVal}
										options={SELECT_OPTIONS}
										label={selectCfg.label}
										placeholder={selectCfg.placeholder}
										hint={selectCfg.hint}
										error={selectCfg.error}
										size={selectCfg.size}
										disabled={selectCfg.disabled}
										wobble={getWobble('select')}
									/>
								{:else if activeId === 'checkbox'}
									<Checkbox
										bind:checked={checkVal}
										bind:indeterminate={checkCfg.indeterminate}
										label={checkCfg.label}
										description={checkCfg.description}
										error={checkCfg.error}
										disabled={checkCfg.disabled}
										wobble={getWobble('checkbox')}
									/>
								{:else if activeId === 'radio-group'}
									<RadioGroup
										bind:value={radioVal}
										options={RADIO_OPTIONS}
										label={radioCfg.label}
										orientation={radioCfg.orientation}
										variant={radioCfg.variant}
										error={radioCfg.error}
										disabled={radioCfg.disabled}
										wobble={getWobble('radio-group')}
									/>
								{:else if activeId === 'switch'}
									<Switch
										bind:checked={switchVal}
										label={switchCfg.label}
										description={switchCfg.description}
										size={switchCfg.size}
										disabled={switchCfg.disabled}
									/>
								{:else if activeId === 'slider'}
									<Slider
										bind:value={sliderVal}
										label={sliderCfg.label}
										hint={sliderCfg.hint}
										unit={sliderCfg.unit}
										min={sliderCfg.min}
										max={sliderCfg.max}
										step={sliderCfg.step}
										showValue={sliderCfg.showValue}
										showTicks={sliderCfg.showTicks}
										disabled={sliderCfg.disabled}
										wobble={getWobble('slider')}
									/>
								{:else if activeId === 'otp-input'}
									<OtpInput
										bind:value={otpVal}
										label={otpCfg.label}
										hint={otpCfg.hint}
										error={otpCfg.error}
										length={otpCfg.length}
										mask={otpCfg.mask}
										disabled={otpCfg.disabled}
										wobble={getWobble('otp-input')}
									/>
								{:else if activeId === 'file-input'}
									<FileInput
										bind:files={fileVal}
										label={fileCfg.label}
										hint={fileCfg.hint}
										accept={fileCfg.accept}
										error={fileCfg.error}
										multiple={fileCfg.multiple}
										disabled={fileCfg.disabled}
										wobble={getWobble('file-input')}
									/>
								{:else if activeId === 'date-input'}
									<DateInput
										bind:value={dateVal}
										mode={dateCfg.mode}
										label={dateCfg.label}
										hint={dateCfg.hint}
										error={dateCfg.error}
										clearable={dateCfg.clearable}
										disabled={dateCfg.disabled}
										wobble={getWobble('date-input')}
									/>
								{:else if activeId === 'color-input'}
									<ColorInput
										bind:value={colorVal}
										label={colorCfg.label}
										hint={colorCfg.hint}
										showPresets={colorCfg.showPresets}
										disabled={colorCfg.disabled}
										wobble={getWobble('color-input')}
									/>
								{:else if activeId === 'toggle-group'}
									{#if toggleCfg.type === 'multiple'}
										<ToggleGroup
											bind:value={toggleMultiVal}
											options={TOGGLE_OPTIONS}
											type="multiple"
											label={toggleCfg.label}
											size={toggleCfg.size}
											disabled={toggleCfg.disabled}
											wobble={getWobble('toggle-group')}
										/>
									{:else}
										<ToggleGroup
											bind:value={toggleSingleVal}
											options={TOGGLE_OPTIONS}
											type="single"
											label={toggleCfg.label}
											size={toggleCfg.size}
											disabled={toggleCfg.disabled}
											wobble={getWobble('toggle-group')}
										/>
									{/if}
								{:else if activeId === 'tag-input'}
									<TagInput
										bind:tags={tagsVal}
										label={tagCfg.label}
										placeholder={tagCfg.placeholder}
										hint={tagCfg.hint}
										error={tagCfg.error}
										maxTags={tagCfg.maxTags}
										disabled={tagCfg.disabled}
										wobble={getWobble('tag-input')}
									/>
								{:else if activeId === 'combobox'}
									{#if comboCfg.multiple}
										<Combobox
											bind:value={comboMultiVal}
											options={COMBOBOX_OPTIONS}
											multiple
											label={comboCfg.label}
											placeholder={comboCfg.placeholder}
											hint={comboCfg.hint}
											error={comboCfg.error}
											clearable={comboCfg.clearable}
											disabled={comboCfg.disabled}
											wobble={getWobble('combobox')}
										/>
									{:else}
										<Combobox
											bind:value={comboSingleVal}
											options={COMBOBOX_OPTIONS}
											label={comboCfg.label}
											placeholder={comboCfg.placeholder}
											hint={comboCfg.hint}
											error={comboCfg.error}
											clearable={comboCfg.clearable}
											disabled={comboCfg.disabled}
											wobble={getWobble('combobox')}
										/>
									{/if}
								{:else if activeId === 'tabs'}
									<Tabs
										bind:value={tabsVal}
										items={TAB_ITEMS}
										size={tabsCfg.size}
										fullWidth={tabsCfg.fullWidth}
										wobble={getWobble('tabs')}
									/>
								{:else if activeId === 'card'}
									<Card
										title={cardCfg.title}
										subtitle={cardCfg.subtitle}
										variant={cardCfg.variant}
										padding={cardCfg.padding}
										bg={cardCfg.bg}
										backdrop={cardCfg.backdrop}
										borderColor={cardCfg.borderColor}
										textColor={cardCfg.textColor}
										torn={cardCfg.torn}
										tornEdges={cardCfg.tornEdges}
										tornIntensity={cardCfg.tornIntensity}
										seed={cardCfg.seed}
										paper={cardCfg.paper}
										layered={cardCfg.layered}
										wobble={getWobble('card')}
									>
										<p style="margin:0">{cardCfg.body}</p>
									</Card>
								{:else if activeId === 'decision-box'}
									<DecisionBox
										title={decisionCfg.title}
										subtitle={decisionCfg.subtitle}
										variant={decisionCfg.variant}
										torn={decisionCfg.torn}
										tornIntensity={decisionCfg.tornIntensity}
										seed={decisionCfg.seed}
										paper={decisionCfg.paper}
										confirmLabel={decisionCfg.confirmLabel}
										cancelLabel={decisionCfg.cancelLabel}
										confirmVariant={decisionCfg.confirmVariant}
										wobble={getWobble('decision-box')}
										onConfirm={() => (decisionAction = 'confirmed')}
										onCancel={() => (decisionAction = 'cancelled')}
									>
										<p style="margin:0">{decisionCfg.body}</p>
									</DecisionBox>
								{:else if activeId === 'accordion'}
									<Accordion
										bind:value={accVal}
										items={ACCORDION_ITEMS}
										multiple={accCfg.multiple}
										wobble={getWobble('accordion')}
									/>
								{:else if activeId === 'separator'}
									{#if sepCfg.orientation === 'vertical'}
										<div class="sep-vert-row">
											<span>Drafts</span>
											<Separator orientation="vertical" variant={sepCfg.variant} />
											<span>Published</span>
											<Separator orientation="vertical" variant={sepCfg.variant} />
											<span>Archive</span>
										</div>
									{:else}
										<div class="demo-stack">
											<span>Paper sheet top section</span>
											<Separator variant={sepCfg.variant} label={sepCfg.label} />
											<span>Bottom section</span>
										</div>
									{/if}
								{:else if activeId === 'dither-edge'}
									{@const endFill =
										ditherCfg.color ||
										(ditherCfg.tone === 'ink'
											? 'var(--ui-ink)'
											: ditherCfg.tone === 'muted'
												? 'var(--ui-muted)'
												: 'var(--ui-border)')}
									<div
										style="position:relative; width:100%; border-radius:10px; overflow:hidden; display:flex; flex-direction:{ditherCfg.side === 'left' || ditherCfg.side === 'right' ? 'row' : 'column'}; box-shadow: 0 2px 12px rgba(0,0,0,0.08);"
									>
										{#if ditherCfg.side === 'bottom' || ditherCfg.side === 'right'}
											<div
												style="padding:26px 24px; flex:1; background:{ditherCfg.bgColor || 'var(--ui-bg)'}; color:{contrastInk(ditherCfg.bgColor) || 'var(--ui-ink)'};"
											>
												<div style="font-family:var(--ui-font-heading); font-size:1.25rem;">Hero landing section</div>
												<p style="margin:6px 0 0; font-size:0.86rem; opacity:0.82;">
													Dissolves seamlessly across the page seam into the next section below.
												</p>
											</div>
											<DitherEdge
												side={ditherCfg.side}
												tone={ditherCfg.tone}
												bgColor={ditherCfg.bgColor}
												color={ditherCfg.color}
												midColor={ditherCfg.midColor}
												cellSize={ditherCfg.cellSize}
												rows={ditherCfg.rows}
												seed={ditherCfg.seed}
											/>
											<div
												style="padding:26px 24px; flex:1; background:{endFill}; color:{contrastInk(ditherCfg.color) || 'var(--ui-ink-inverse)'};"
											>
												<div style="font-family:var(--ui-font-heading); font-size:1.15rem;">Next page band</div>
												<p style="margin:6px 0 0; font-size:0.84rem; opacity:0.86;">
													Continuous solid section matching the dithered foreground edge.
												</p>
											</div>
										{:else}
											<div
												style="padding:26px 24px; flex:1; background:{endFill}; color:{contrastInk(ditherCfg.color) || 'var(--ui-ink-inverse)'};"
											>
												<div style="font-family:var(--ui-font-heading); font-size:1.15rem;">Feature page band</div>
												<p style="margin:6px 0 0; font-size:0.84rem; opacity:0.86;">
													Transitions out cleanly across the {ditherCfg.side} dither seam.
												</p>
											</div>
											<DitherEdge
												side={ditherCfg.side}
												tone={ditherCfg.tone}
												bgColor={ditherCfg.bgColor}
												color={ditherCfg.color}
												midColor={ditherCfg.midColor}
												cellSize={ditherCfg.cellSize}
												rows={ditherCfg.rows}
												seed={ditherCfg.seed}
											/>
											<div
												style="padding:26px 24px; flex:1; background:{ditherCfg.bgColor || 'var(--ui-bg)'}; color:{contrastInk(ditherCfg.bgColor) || 'var(--ui-ink)'};"
											>
												<div style="font-family:var(--ui-font-heading); font-size:1.25rem;">Lower page section</div>
												<p style="margin:6px 0 0; font-size:0.86rem; opacity:0.82;">
													Background color cleanly meets the dithered band edge.
												</p>
											</div>
										{/if}
										{#if ditherPaperUrl}
											<div
												aria-hidden="true"
												style="position:absolute; inset:0; pointer-events:none; background-image:url(&quot;{ditherPaperUrl}&quot;); background-size:480px 600px; background-repeat:repeat; opacity:{previewMode === 'dark' ? 0.55 : 0.92};"
											></div>
										{/if}
									</div>
								{:else if activeId === 'dialog'}
									<Button onclick={() => (dialogOpen = true)}>Open Dialog</Button>
									<Dialog
										bind:open={dialogOpen}
										title={dialogCfg.title}
										description={dialogCfg.description}
										size={dialogCfg.size}
										torn={dialogCfg.torn}
										closeOnBackdrop={dialogCfg.closeOnBackdrop}
										wobble={getWobble('dialog')}
									>
										<p style="margin:0">
											Press Escape or click outside to dismiss. Supports an optional static torn bottom edge.
										</p>
										{#snippet footer()}
											<Button variant="outline" size="sm" onclick={() => (dialogOpen = false)}>Close</Button>
											<Button variant="primary" size="sm" onclick={() => (dialogOpen = false)}>Confirm</Button>
										{/snippet}
									</Dialog>
								{:else if activeId === 'drawer'}
									<Button onclick={() => (drawerOpen = true)}>Open Drawer ({drawerCfg.side})</Button>
									<Drawer
										bind:open={drawerOpen}
										side={drawerCfg.side}
										title={drawerCfg.title}
										description={drawerCfg.description}
										closeOnBackdrop={drawerCfg.closeOnBackdrop}
									>
										<p style="margin:0">
											Slide-out sheet anchored to the {drawerCfg.side} viewport edge.
										</p>
										{#snippet footer()}
											<Button variant="primary" size="sm" onclick={() => (drawerOpen = false)}>Done</Button>
										{/snippet}
									</Drawer>
								{:else if activeId === 'popover'}
									<Popover
										bind:open={popOpen}
										placement={popCfg.placement}
										align={popCfg.align}
										effect={popCfg.effect}
										torn={popCfg.torn}
										wobble={getWobble('popover')}
									>
										{#snippet trigger({ toggle, open })}
											<Button variant="outline" onclick={toggle}>
												{open ? 'Hide Popover' : 'Toggle Popover'}
											</Button>
										{/snippet}
										<p class="pop-copy">Anchored helper sheet. Try toggling Genie vs Fade or torn bottom edge in Settings.</p>
										<Button size="sm" onclick={() => (popOpen = false)}>Got it</Button>
									</Popover>
								{:else if activeId === 'tooltip'}
									<Tooltip text={tipCfg.text} placement={tipCfg.placement} delay={tipCfg.delay}>
										<Button variant="secondary">Hover or focus me</Button>
									</Tooltip>
								{:else if activeId === 'badge'}
									<div class="row-wrap">
										<Badge
											variant={badgeCfg.variant}
											size={badgeCfg.size}
											dot={badgeCfg.dot}
											wobble={getWobble('badge')}
										>
											{badgeCfg.text || 'Badge'}
										</Badge>
										<Badge variant="outline" size={badgeCfg.size}>v2.0</Badge>
										<Badge variant="success" size={badgeCfg.size} dot>Ready</Badge>
									</div>
								{:else if activeId === 'alert'}
									{#key alertKey}
										<Alert
											variant={alertCfg.variant}
											title={alertCfg.title}
											description={alertCfg.description}
											dismissible={alertCfg.dismissible}
											wobble={getWobble('alert')}
											onDismiss={() => setTimeout(() => alertKey++, 900)}
										/>
									{/key}
								{:else if activeId === 'toast'}
									<Button onclick={() => (toastOpen = true)}>Trigger Toast</Button>
									<Toast
										bind:open={toastOpen}
										title={toastCfg.title}
										description={toastCfg.description}
										variant={toastCfg.variant}
										position={toastCfg.position}
										duration={toastCfg.duration}
										wobble={getWobble('toast')}
									/>
								{:else if activeId === 'progress'}
									<div class="demo-stack">
										<Progress
											bind:value={progVal}
											label={progCfg.label}
											variant={progCfg.variant}
											segments={progCfg.segments}
											thickness={progCfg.thickness}
											tone={progCfg.tone}
											rounded={progCfg.rounded}
											showValue={progCfg.showValue}
											autoIncrement={progCfg.autoIncrement}
										/>
									</div>
								{:else if activeId === 'progress-ring'}
									<div class="demo-stack" style="justify-items:center">
										<ProgressRing
											bind:value={ringVal}
											label={ringCfg.label}
											size={ringCfg.size}
											thickness={ringCfg.thickness}
											variant={ringCfg.variant}
											segments={ringCfg.segments}
											tone={ringCfg.tone}
											rounded={ringCfg.rounded}
											centerMode={ringCfg.centerMode}
											centerText={ringCfg.centerText}
											autoIncrement={ringCfg.autoIncrement}
										/>
									</div>
								{/if}
							</div>

							<div class="state-readout">
								{#if activeId === 'button'}
									clicks: <code>{btnClicks}</code>
								{:else if activeId === 'input'}
									value: <code>{JSON.stringify(inputVal)}</code>
								{:else if activeId === 'textarea'}
									length: <code>{textareaVal.length}</code>
								{:else if activeId === 'select'}
									selected: <code>{JSON.stringify(selectVal)}</code>
								{:else if activeId === 'checkbox'}
									checked: <code>{checkVal}</code> · indeterminate: <code>{checkCfg.indeterminate}</code>
								{:else if activeId === 'radio-group'}
									selected: <code>{JSON.stringify(radioVal)}</code>
								{:else if activeId === 'switch'}
									checked: <code>{switchVal}</code>
								{:else if activeId === 'slider'}
									value: <code>{sliderVal}{sliderCfg.unit}</code>
								{:else if activeId === 'otp-input'}
									code: <code>{JSON.stringify(otpVal)}</code>
								{:else if activeId === 'file-input'}
									files: <code>{fileVal.length}</code>
								{:else if activeId === 'date-input'}
									value: <code>{JSON.stringify(dateVal)}</code>
								{:else if activeId === 'color-input'}
									hex: <code>{colorVal}</code>
								{:else if activeId === 'toggle-group'}
									value: <code>{JSON.stringify(toggleCfg.type === 'multiple' ? toggleMultiVal : toggleSingleVal)}</code>
								{:else if activeId === 'tag-input'}
									tags: <code>{JSON.stringify(tagsVal)}</code>
								{:else if activeId === 'combobox'}
									value: <code>{JSON.stringify(comboCfg.multiple ? comboMultiVal : comboSingleVal)}</code>
								{:else if activeId === 'tabs'}
									active tab: <code>{JSON.stringify(tabsVal)}</code>
								{:else if activeId === 'card'}
									variant: <code>{cardCfg.variant}</code> · torn: <code>{cardCfg.torn ? cardCfg.tornEdges.join(',') : 'false'}</code> · paper: <code>{cardCfg.paper}</code> · layered: <code>{cardCfg.layered}</code>
								{:else if activeId === 'decision-box'}
									variant: <code>{decisionCfg.variant}</code> · last action: <code>{decisionAction}</code>
								{:else if activeId === 'accordion'}
									open: <code>{JSON.stringify(accVal)}</code>
								{:else if activeId === 'separator'}
									orientation: <code>{sepCfg.orientation}</code> · variant: <code>{sepCfg.variant}</code>
								{:else if activeId === 'dither-edge'}
									side: <code>{ditherCfg.side}</code> · tone: <code>{ditherCfg.tone}</code> · cell: <code>{ditherCfg.cellSize}px</code> · rows: <code>{ditherCfg.rows}</code>
								{:else if activeId === 'dialog'}
									open: <code>{dialogOpen}</code> · torn: <code>{dialogCfg.torn}</code>
								{:else if activeId === 'drawer'}
									open: <code>{drawerOpen}</code> · side: <code>{drawerCfg.side}</code>
								{:else if activeId === 'popover'}
									open: <code>{popOpen}</code> · placement: <code>{popCfg.placement}</code>
								{:else if activeId === 'tooltip'}
									placement: <code>{tipCfg.placement}</code> · delay: <code>{tipCfg.delay}ms</code>
								{:else if activeId === 'badge'}
									variant: <code>{badgeCfg.variant}</code> · size: <code>{badgeCfg.size}</code>
								{:else if activeId === 'alert'}
									variant: <code>{alertCfg.variant}</code> · dismissible: <code>{alertCfg.dismissible}</code>
								{:else if activeId === 'toast'}
									open: <code>{toastOpen}</code> · variant: <code>{toastCfg.variant}</code>
								{:else if activeId === 'progress'}
									value: <code>{Math.round(progVal)}%</code> · variant: <code>{progCfg.variant}</code> · auto: <code>{progCfg.autoIncrement}</code>
								{:else if activeId === 'progress-ring'}
									value: <code>{Math.round(ringVal)}%</code> · variant: <code>{ringCfg.variant}</code> · size: <code>{ringCfg.size}px</code>
								{/if}
							</div>
						</div>
					{:else}
						<pre class="code-box"><code>{codeSnippet}</code></pre>
					{/if}
				</div>

				<!-- Interactive Settings / Props Tweaker -->
				<section class="props-panel" aria-label="Component settings">
					<div class="props-head">
						<h2>Settings</h2>
						<button type="button" class="reset-btn" onclick={resetCurrent}>Reset defaults</button>
					</div>

					<div class="props-grid">
						{#if activeId === 'button'}
							<label class="ctrl">
								<span>Label</span>
								<input type="text" bind:value={btnCfg.text} />
							</label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={btnCfg.variant}>
									<option value="primary">primary</option>
									<option value="secondary">secondary</option>
									<option value="outline">outline</option>
									<option value="ghost">ghost</option>
									<option value="danger">danger</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Size</span>
								<select bind:value={btnCfg.size}>
									<option value="sm">sm</option>
									<option value="md">md</option>
									<option value="lg">lg</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={btnCfg.loading} /> loading</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={btnCfg.disabled} /> disabled</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={btnCfg.fullWidth} /> fullWidth</label>
						{:else if activeId === 'input'}
							<label class="ctrl">
								<span>Type</span>
								<select bind:value={inputCfg.type}>
									<option value="text">text</option>
									<option value="email">email</option>
									<option value="password">password</option>
									<option value="search">search</option>
									<option value="url">url</option>
									<option value="tel">tel</option>
									<option value="number">number</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Size</span>
								<select bind:value={inputCfg.size}>
									<option value="sm">sm</option>
									<option value="md">md</option>
									<option value="lg">lg</option>
								</select>
							</label>
							<label class="ctrl"><span>Label</span><input type="text" bind:value={inputCfg.label} /></label>
							<label class="ctrl"><span>Placeholder</span><input type="text" bind:value={inputCfg.placeholder} /></label>
							<label class="ctrl"><span>Prefix</span><input type="text" bind:value={inputCfg.prefix} /></label>
							<label class="ctrl"><span>Suffix</span><input type="text" bind:value={inputCfg.suffix} /></label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={inputCfg.hint} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={inputCfg.error} placeholder="Leave empty for valid" /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={inputCfg.clearable} /> clearable</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={inputCfg.required} /> required</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={inputCfg.disabled} /> disabled</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={inputCfg.readonly} /> readonly</label>
						{:else if activeId === 'textarea'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={textareaCfg.label} /></label>
							<label class="ctrl"><span>Placeholder</span><input type="text" bind:value={textareaCfg.placeholder} /></label>
							<label class="ctrl"><span>Rows</span><input type="number" min="2" max="10" bind:value={textareaCfg.rows} /></label>
							<label class="ctrl"><span>Max length</span><input type="number" min="0" max="1000" bind:value={textareaCfg.maxlength} /></label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={textareaCfg.hint} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={textareaCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={textareaCfg.showCount} /> showCount</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={textareaCfg.autoResize} /> autoResize</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={textareaCfg.disabled} /> disabled</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={textareaCfg.readonly} /> readonly</label>
						{:else if activeId === 'select'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={selectCfg.label} /></label>
							<label class="ctrl"><span>Placeholder</span><input type="text" bind:value={selectCfg.placeholder} /></label>
							<label class="ctrl">
								<span>Size</span>
								<select bind:value={selectCfg.size}>
									<option value="sm">sm</option>
									<option value="md">md</option>
									<option value="lg">lg</option>
								</select>
							</label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={selectCfg.hint} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={selectCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={selectCfg.disabled} /> disabled</label>
						{:else if activeId === 'checkbox'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={checkCfg.label} /></label>
							<label class="ctrl"><span>Description</span><input type="text" bind:value={checkCfg.description} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={checkCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={checkCfg.indeterminate} /> indeterminate</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={checkCfg.disabled} /> disabled</label>
						{:else if activeId === 'radio-group'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={radioCfg.label} /></label>
							<label class="ctrl">
								<span>Orientation</span>
								<select bind:value={radioCfg.orientation}>
									<option value="vertical">vertical</option>
									<option value="horizontal">horizontal</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={radioCfg.variant}>
									<option value="default">default</option>
									<option value="card">card</option>
								</select>
							</label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={radioCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={radioCfg.disabled} /> disabled</label>
						{:else if activeId === 'switch'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={switchCfg.label} /></label>
							<label class="ctrl"><span>Description</span><input type="text" bind:value={switchCfg.description} /></label>
							<label class="ctrl">
								<span>Size</span>
								<select bind:value={switchCfg.size}>
									<option value="sm">sm</option>
									<option value="md">md</option>
									<option value="lg">lg</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={switchCfg.disabled} /> disabled</label>
						{:else if activeId === 'slider'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={sliderCfg.label} /></label>
							<label class="ctrl"><span>Unit</span><input type="text" bind:value={sliderCfg.unit} /></label>
							<label class="ctrl"><span>Min</span><input type="number" bind:value={sliderCfg.min} /></label>
							<label class="ctrl"><span>Max</span><input type="number" bind:value={sliderCfg.max} /></label>
							<label class="ctrl"><span>Step</span><input type="number" min="1" bind:value={sliderCfg.step} /></label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={sliderCfg.hint} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={sliderCfg.showValue} /> showValue</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={sliderCfg.showTicks} /> showTicks</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={sliderCfg.disabled} /> disabled</label>
						{:else if activeId === 'otp-input'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={otpCfg.label} /></label>
							<label class="ctrl">
								<span>Length</span>
								<select bind:value={otpCfg.length}>
									<option value={4}>4 digits</option>
									<option value={6}>6 digits</option>
								</select>
							</label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={otpCfg.hint} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={otpCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={otpCfg.mask} /> mask</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={otpCfg.disabled} /> disabled</label>
						{:else if activeId === 'file-input'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={fileCfg.label} /></label>
							<label class="ctrl"><span>Accept</span><input type="text" bind:value={fileCfg.accept} /></label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={fileCfg.hint} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={fileCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={fileCfg.multiple} /> multiple</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={fileCfg.disabled} /> disabled</label>
						{:else if activeId === 'date-input'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={dateCfg.label} /></label>
							<label class="ctrl">
								<span>Mode</span>
								<select bind:value={dateCfg.mode}>
									<option value="date">date</option>
									<option value="time">time</option>
									<option value="datetime-local">datetime-local</option>
								</select>
							</label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={dateCfg.hint} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={dateCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={dateCfg.clearable} /> clearable</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={dateCfg.disabled} /> disabled</label>
						{:else if activeId === 'color-input'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={colorCfg.label} /></label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={colorCfg.hint} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={colorCfg.showPresets} /> showPresets</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={colorCfg.disabled} /> disabled</label>
						{:else if activeId === 'toggle-group'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={toggleCfg.label} /></label>
							<label class="ctrl">
								<span>Selection type</span>
								<select bind:value={toggleCfg.type}>
									<option value="single">single</option>
									<option value="multiple">multiple</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Size</span>
								<select bind:value={toggleCfg.size}>
									<option value="sm">sm</option>
									<option value="md">md</option>
									<option value="lg">lg</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={toggleCfg.disabled} /> disabled</label>
						{:else if activeId === 'tag-input'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={tagCfg.label} /></label>
							<label class="ctrl"><span>Placeholder</span><input type="text" bind:value={tagCfg.placeholder} /></label>
							<label class="ctrl"><span>Max tags</span><input type="number" min="1" max="20" bind:value={tagCfg.maxTags} /></label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={tagCfg.hint} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={tagCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={tagCfg.disabled} /> disabled</label>
						{:else if activeId === 'combobox'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={comboCfg.label} /></label>
							<label class="ctrl"><span>Placeholder</span><input type="text" bind:value={comboCfg.placeholder} /></label>
							<label class="ctrl"><span>Hint</span><input type="text" bind:value={comboCfg.hint} /></label>
							<label class="ctrl"><span>Error</span><input type="text" bind:value={comboCfg.error} /></label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={comboCfg.multiple} /> multiple chips</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={comboCfg.clearable} /> clearable</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={comboCfg.disabled} /> disabled</label>
						{:else if activeId === 'tabs'}
							<label class="ctrl">
								<span>Size</span>
								<select bind:value={tabsCfg.size}>
									<option value="sm">sm</option>
									<option value="md">md</option>
									<option value="lg">lg</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={tabsCfg.fullWidth} /> fullWidth</label>
						{:else if activeId === 'card'}
							<label class="ctrl"><span>Title</span><input type="text" bind:value={cardCfg.title} /></label>
							<label class="ctrl"><span>Subtitle</span><input type="text" bind:value={cardCfg.subtitle} /></label>
							<label class="ctrl"><span>Body</span><input type="text" bind:value={cardCfg.body} /></label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={cardCfg.variant}>
									<option value="default">default</option>
									<option value="muted">muted</option>
									<option value="outline">outline</option>
									<option value="accent">accent</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Padding</span>
								<select bind:value={cardCfg.padding}>
									<option value="sm">sm</option>
									<option value="md">md</option>
									<option value="lg">lg</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={cardCfg.torn} /> torn edge</label>
							{#if cardCfg.torn}
								<div class="ctrl">
									<span>Torn side(s)</span>
									<div class="edge-sides">
										{#each EDGE_SIDES as side (side)}
											<button
												type="button"
												class="edge-side-btn"
												class:is-on={cardCfg.tornEdges.includes(side)}
												onclick={() => (cardCfg.tornEdges = toggleEdge(cardCfg.tornEdges, side))}
											>
												{side}
											</button>
										{/each}
									</div>
								</div>
								<label class="ctrl"><span>Tear intensity ({cardCfg.tornIntensity}px)</span><input type="range" min="4" max="26" bind:value={cardCfg.tornIntensity} /></label>
								<div class="ctrl">
									<span>Seed</span>
									<div class="color-row">
										<input type="number" bind:value={cardCfg.seed} />
										<button
											type="button"
											class="color-clear"
											onclick={() => (cardCfg.seed = Math.floor(Math.random() * 9999) + 1)}
										>
											Randomize
										</button>
									</div>
								</div>
								<div class="ctrl">
									<span>Torn foreground (card)</span>
									<div class="color-row">
										<input type="color" value={cardCfg.bg || '#ffffff'} oninput={(e) => (cardCfg.bg = e.currentTarget.value)} />
										<input type="text" placeholder="card surface" bind:value={cardCfg.bg} />
										{#if cardCfg.bg}<button type="button" class="color-clear" onclick={() => (cardCfg.bg = '')}>Reset</button>{/if}
									</div>
								</div>
								<div class="ctrl">
									<span>Torn background (underneath)</span>
									<div class="color-row">
										<input type="color" value={cardCfg.backdrop || '#fff5ed'} oninput={(e) => (cardCfg.backdrop = e.currentTarget.value)} />
										<input type="text" placeholder="stage default" bind:value={cardCfg.backdrop} />
										{#if cardCfg.backdrop}<button type="button" class="color-clear" onclick={() => (cardCfg.backdrop = '')}>Reset</button>{/if}
									</div>
								</div>
							{/if}
							<label class="ctrl-check"><input type="checkbox" bind:checked={cardCfg.paper} /> paper texture</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={cardCfg.layered} /> layered sheets</label>
							{#if !cardCfg.torn}
								<div class="ctrl">
									<span>Background (custom)</span>
									<div class="color-row">
										<input type="color" value={cardCfg.bg || '#ffffff'} oninput={(e) => (cardCfg.bg = e.currentTarget.value)} />
										<input type="text" placeholder="variant default" bind:value={cardCfg.bg} />
										{#if cardCfg.bg}<button type="button" class="color-clear" onclick={() => (cardCfg.bg = '')}>Reset</button>{/if}
									</div>
								</div>
							{/if}
							<div class="ctrl">
								<span>Border (custom)</span>
								<div class="color-row">
									<input type="color" value={cardCfg.borderColor || '#2b0f54'} oninput={(e) => (cardCfg.borderColor = e.currentTarget.value)} />
									<input type="text" placeholder="variant default" bind:value={cardCfg.borderColor} />
									{#if cardCfg.borderColor}<button type="button" class="color-clear" onclick={() => (cardCfg.borderColor = '')}>Reset</button>{/if}
								</div>
							</div>
							<div class="ctrl">
								<span>Text (custom)</span>
								<div class="color-row">
									<input type="color" value={cardCfg.textColor || '#2b0f54'} oninput={(e) => (cardCfg.textColor = e.currentTarget.value)} />
									<input type="text" placeholder="variant default" bind:value={cardCfg.textColor} />
									{#if cardCfg.textColor}<button type="button" class="color-clear" onclick={() => (cardCfg.textColor = '')}>Reset</button>{/if}
								</div>
							</div>
						{:else if activeId === 'decision-box'}
							<label class="ctrl"><span>Title</span><input type="text" bind:value={decisionCfg.title} /></label>
							<label class="ctrl"><span>Subtitle</span><input type="text" bind:value={decisionCfg.subtitle} /></label>
							<label class="ctrl"><span>Body</span><input type="text" bind:value={decisionCfg.body} /></label>
							<label class="ctrl"><span>Confirm label</span><input type="text" bind:value={decisionCfg.confirmLabel} /></label>
							<label class="ctrl"><span>Cancel label</span><input type="text" bind:value={decisionCfg.cancelLabel} /></label>
							<label class="ctrl">
								<span>Confirm tone</span>
								<select bind:value={decisionCfg.confirmVariant}>
									<option value="primary">primary</option>
									<option value="danger">danger</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Card variant</span>
								<select bind:value={decisionCfg.variant}>
									<option value="default">default</option>
									<option value="muted">muted</option>
									<option value="outline">outline</option>
									<option value="accent">accent</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={decisionCfg.torn} /> torn bottom edge</label>
							{#if decisionCfg.torn}
								<label class="ctrl"><span>Tear intensity ({decisionCfg.tornIntensity}px)</span><input type="range" min="4" max="26" bind:value={decisionCfg.tornIntensity} /></label>
								<div class="ctrl">
									<span>Seed</span>
									<div class="color-row">
										<input type="number" bind:value={decisionCfg.seed} />
										<button
											type="button"
											class="color-clear"
											onclick={() => (decisionCfg.seed = Math.floor(Math.random() * 9999) + 1)}
										>
											Randomize
										</button>
									</div>
								</div>
							{/if}
							<label class="ctrl-check"><input type="checkbox" bind:checked={decisionCfg.paper} /> paper texture</label>
						{:else if activeId === 'accordion'}
							<label class="ctrl-check"><input type="checkbox" bind:checked={accCfg.multiple} /> multiple open</label>
						{:else if activeId === 'separator'}
							<label class="ctrl">
								<span>Orientation</span>
								<select bind:value={sepCfg.orientation}>
									<option value="horizontal">horizontal</option>
									<option value="vertical">vertical</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={sepCfg.variant}>
									<option value="solid">solid</option>
									<option value="perforated">perforated</option>
								</select>
							</label>
							<label class="ctrl"><span>Label (horizontal)</span><input type="text" bind:value={sepCfg.label} /></label>
						{:else if activeId === 'dither-edge'}
							<label class="ctrl">
								<span>Side</span>
								<select bind:value={ditherCfg.side}>
									<option value="bottom">bottom</option>
									<option value="top">top</option>
									<option value="left">left</option>
									<option value="right">right</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Mid blend preset</span>
								<select bind:value={ditherCfg.tone}>
									<option value="auto">auto blend</option>
									<option value="accent">mascot pink accent</option>
									<option value="ink">ink monochrome</option>
									<option value="muted">muted</option>
								</select>
							</label>
							<label class="ctrl"><span>Cell size ({ditherCfg.cellSize}px)</span><input type="range" min="3" max="10" bind:value={ditherCfg.cellSize} /></label>
							<label class="ctrl"><span>Rows ({ditherCfg.rows})</span><input type="range" min="6" max="36" bind:value={ditherCfg.rows} /></label>
							<div class="ctrl">
								<span>Seed</span>
								<div class="color-row">
									<input type="number" bind:value={ditherCfg.seed} />
									<button
										type="button"
										class="color-clear"
										onclick={() => (ditherCfg.seed = Math.floor(Math.random() * 9999) + 1)}
									>
										Randomize
									</button>
								</div>
							</div>
							<div class="ctrl">
								<span>Background (from)</span>
								<div class="color-row">
									<input type="color" value={ditherCfg.bgColor || '#fff5ed'} oninput={(e) => (ditherCfg.bgColor = e.currentTarget.value)} />
									<input type="text" placeholder="page bg" bind:value={ditherCfg.bgColor} />
									{#if ditherCfg.bgColor}<button type="button" class="color-clear" onclick={() => (ditherCfg.bgColor = '')}>Reset</button>{/if}
								</div>
							</div>
							<div class="ctrl">
								<span>Foreground (to)</span>
								<div class="color-row">
									<input type="color" value={ditherCfg.color || '#2b0f54'} oninput={(e) => (ditherCfg.color = e.currentTarget.value)} />
									<input type="text" placeholder="auto" bind:value={ditherCfg.color} />
									{#if ditherCfg.color}<button type="button" class="color-clear" onclick={() => (ditherCfg.color = '')}>Reset</button>{/if}
								</div>
							</div>
							<div class="ctrl">
								<span>Mid accent (optional)</span>
								<div class="color-row">
									<input type="color" value={ditherCfg.midColor || '#ffbfea'} oninput={(e) => (ditherCfg.midColor = e.currentTarget.value)} />
									<input type="text" placeholder="auto blend" bind:value={ditherCfg.midColor} />
									{#if ditherCfg.midColor}<button type="button" class="color-clear" onclick={() => (ditherCfg.midColor = '')}>Reset</button>{/if}
								</div>
							</div>
							<label class="ctrl-check"><input type="checkbox" bind:checked={ditherCfg.paper} /> paper texture</label>
						{:else if activeId === 'dialog'}
							<label class="ctrl"><span>Title</span><input type="text" bind:value={dialogCfg.title} /></label>
							<label class="ctrl"><span>Description</span><input type="text" bind:value={dialogCfg.description} /></label>
							<label class="ctrl">
								<span>Size</span>
								<select bind:value={dialogCfg.size}>
									<option value="sm">sm</option>
									<option value="md">md</option>
									<option value="lg">lg</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={dialogCfg.torn} /> torn paper sheet</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={dialogCfg.closeOnBackdrop} /> closeOnBackdrop</label>
						{:else if activeId === 'drawer'}
							<label class="ctrl"><span>Title</span><input type="text" bind:value={drawerCfg.title} /></label>
							<label class="ctrl"><span>Description</span><input type="text" bind:value={drawerCfg.description} /></label>
							<label class="ctrl">
								<span>Side</span>
								<select bind:value={drawerCfg.side}>
									<option value="bottom">bottom</option>
									<option value="right">right</option>
									<option value="left">left</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={drawerCfg.closeOnBackdrop} /> closeOnBackdrop</label>
						{:else if activeId === 'popover'}
							<label class="ctrl">
								<span>Placement</span>
								<select bind:value={popCfg.placement}>
									<option value="bottom">bottom</option>
									<option value="top">top</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Align</span>
								<select bind:value={popCfg.align}>
									<option value="start">start</option>
									<option value="center">center</option>
									<option value="end">end</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Effect</span>
								<select bind:value={popCfg.effect}>
									<option value="genie">genie (slide from button)</option>
									<option value="fade">fade</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={popCfg.torn} /> torn paper edge</label>
						{:else if activeId === 'tooltip'}
							<label class="ctrl"><span>Tooltip text</span><input type="text" bind:value={tipCfg.text} /></label>
							<label class="ctrl">
								<span>Placement</span>
								<select bind:value={tipCfg.placement}>
									<option value="top">top</option>
									<option value="bottom">bottom</option>
									<option value="left">left</option>
									<option value="right">right</option>
								</select>
							</label>
							<label class="ctrl"><span>Delay (ms)</span><input type="number" min="0" max="1500" step="50" bind:value={tipCfg.delay} /></label>
						{:else if activeId === 'badge'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={badgeCfg.text} /></label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={badgeCfg.variant}>
									<option value="neutral">neutral</option>
									<option value="accent">accent</option>
									<option value="outline">outline</option>
									<option value="success">success</option>
									<option value="danger">danger</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Size</span>
								<select bind:value={badgeCfg.size}>
									<option value="sm">sm</option>
									<option value="md">md</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={badgeCfg.dot} /> dot</label>
						{:else if activeId === 'alert'}
							<label class="ctrl"><span>Title</span><input type="text" bind:value={alertCfg.title} /></label>
							<label class="ctrl"><span>Description</span><input type="text" bind:value={alertCfg.description} /></label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={alertCfg.variant}>
									<option value="neutral">neutral</option>
									<option value="accent">accent</option>
									<option value="success">success</option>
									<option value="danger">danger</option>
								</select>
							</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={alertCfg.dismissible} /> dismissible</label>
						{:else if activeId === 'toast'}
							<label class="ctrl"><span>Title</span><input type="text" bind:value={toastCfg.title} /></label>
							<label class="ctrl"><span>Description</span><input type="text" bind:value={toastCfg.description} /></label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={toastCfg.variant}>
									<option value="neutral">neutral</option>
									<option value="accent">accent</option>
									<option value="success">success</option>
									<option value="danger">danger</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Position</span>
								<select bind:value={toastCfg.position}>
									<option value="bottom-right">bottom-right</option>
									<option value="bottom-center">bottom-center</option>
									<option value="top-right">top-right</option>
								</select>
							</label>
							<label class="ctrl"><span>Duration (ms, 0=sticky)</span><input type="number" min="0" max="10000" step="500" bind:value={toastCfg.duration} /></label>
						{:else if activeId === 'progress'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={progCfg.label} /></label>
							<label class="ctrl"><span>Value (0–100)</span><input type="range" min="0" max="100" bind:value={progVal} /></label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={progCfg.variant}>
									<option value="solid">solid</option>
									<option value="segmented">segmented (splitted)</option>
									<option value="striped">striped</option>
									<option value="indeterminate">indeterminate</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Thickness</span>
								<select bind:value={progCfg.thickness}>
									<option value="xs">xs (6px)</option>
									<option value="sm">sm (10px)</option>
									<option value="md">md (14px)</option>
									<option value="lg">lg (20px)</option>
									<option value="xl">xl (26px)</option>
								</select>
							</label>
							<label class="ctrl">
								<span>Tone</span>
								<select bind:value={progCfg.tone}>
									<option value="accent">accent</option>
									<option value="ink">ink</option>
									<option value="success">success</option>
									<option value="danger">danger</option>
								</select>
							</label>
							{#if progCfg.variant === 'segmented'}
								<label class="ctrl"><span>Segments</span><input type="number" min="2" max="20" bind:value={progCfg.segments} /></label>
							{/if}
							<label class="ctrl-check"><input type="checkbox" bind:checked={progCfg.autoIncrement} /> autoIncrement</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={progCfg.rounded} /> rounded</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={progCfg.showValue} /> showValue</label>
						{:else if activeId === 'progress-ring'}
							<label class="ctrl"><span>Label</span><input type="text" bind:value={ringCfg.label} /></label>
							<label class="ctrl"><span>Value (0–100)</span><input type="range" min="0" max="100" bind:value={ringVal} /></label>
							<label class="ctrl">
								<span>Variant</span>
								<select bind:value={ringCfg.variant}>
									<option value="solid">solid</option>
									<option value="segmented">segmented (splitted)</option>
									<option value="indeterminate">indeterminate</option>
								</select>
							</label>
							<label class="ctrl"><span>Size (px)</span><input type="range" min="48" max="160" step="4" bind:value={ringCfg.size} /></label>
							<label class="ctrl"><span>Thickness (px)</span><input type="range" min="3" max="22" bind:value={ringCfg.thickness} /></label>
							<label class="ctrl">
								<span>Tone</span>
								<select bind:value={ringCfg.tone}>
									<option value="accent">accent</option>
									<option value="ink">ink</option>
									<option value="success">success</option>
									<option value="danger">danger</option>
								</select>
							</label>
							{#if ringCfg.variant === 'segmented'}
								<label class="ctrl"><span>Segments</span><input type="number" min="2" max="20" bind:value={ringCfg.segments} /></label>
							{/if}
							<label class="ctrl">
								<span>Center</span>
								<select bind:value={ringCfg.centerMode}>
									<option value="value">progress %</option>
									<option value="empty">empty</option>
									<option value="text">custom text</option>
								</select>
							</label>
							{#if ringCfg.centerMode === 'text'}
								<label class="ctrl"><span>Center text</span><input type="text" bind:value={ringCfg.centerText} /></label>
							{/if}
							<label class="ctrl-check"><input type="checkbox" bind:checked={ringCfg.autoIncrement} /> autoIncrement</label>
							<label class="ctrl-check"><input type="checkbox" bind:checked={ringCfg.rounded} /> rounded</label>
						{/if}

						{#if supportsWobble(activeId)}
							<label class="ctrl">
								<span>Wobble</span>
								<select
									value={getWobble(activeId)}
									onchange={(e) =>
										setWobble(
											activeId,
											e.currentTarget.value as WobbleSetting
										)}
								>
									<option value="off">off</option>
									<option value="interact">interact (click / key)</option>
									<option
										value="always"
										disabled={getWobble(activeId) !== 'always' &&
											alwaysCount >= MAX_ALWAYS_WOBBLE}
									>
										always ({alwaysCount}/{MAX_ALWAYS_WOBBLE} max)
									</option>
								</select>
							</label>
						{/if}
					</div>
				</section>
			{/if}
		</main>
	</div>
</div>

<style>
	/* Neutral modern shadcn-inspired shell (intentionally isolated from the landing page theme) */
	.showcase {
		--sh-bg: #ffffff;
		--sh-bg-subtle: #fafafa;
		--sh-bg-muted: #f4f4f5;
		--sh-fg: #09090b;
		--sh-fg-muted: #71717a;
		--sh-border: #e4e4e7;
		--sh-accent-bg: #18181b;
		--sh-accent-fg: #fafafa;
		--sh-code-bg: #18181b;
		--sh-code-fg: #f4f4f5;

		min-height: 100dvh;
		width: 100%;
		background: var(--sh-bg);
		color: var(--sh-fg);
		font-family:
			ui-sans-serif,
			system-ui,
			-apple-system,
			BlinkMacSystemFont,
			'Segoe UI',
			Roboto,
			sans-serif;
		line-height: 1.5;
	}

	.showcase.is-dark {
		--sh-bg: #09090b;
		--sh-bg-subtle: #0f0f12;
		--sh-bg-muted: #18181b;
		--sh-fg: #fafafa;
		--sh-fg-muted: #a1a1aa;
		--sh-border: #27272a;
		--sh-accent-bg: #fafafa;
		--sh-accent-fg: #09090b;
		--sh-code-bg: #111114;
		--sh-code-fg: #e4e4e7;
	}

	:global(html:has(.showcase)),
	:global(body:has(.showcase)) {
		background-color: #ffffff;
		background-image: none;
	}

	:global(html:has(.showcase.is-dark)),
	:global(body:has(.showcase.is-dark)) {
		background-color: #09090b;
	}

	/* Reset global layout.css overrides for the showcase shell only */
	.doc-head h1,
	.props-head h2,
	.all-card > header h3 {
		font-family: inherit;
		font-weight: 600;
	}

	.showcase a {
		text-decoration: none;
		color: inherit;
	}

	.showcase a:not(.nav-pill):not(.side-item):hover {
		background: transparent;
	}

	.showcase :focus-visible {
		outline: 2px solid var(--sh-fg);
		outline-offset: 2px;
	}

	.topbar {
		position: sticky;
		top: 0;
		z-index: 30;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		min-height: 56px;
		padding: 6px 20px;
		border-bottom: 1px solid var(--sh-border);
		background: var(--sh-bg);
	}

	.topbar-left,
	.topbar-right {
		display: flex;
		align-items: center;
		gap: 14px;
	}

	.topbar-navs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-weight: 600;
		font-size: 0.95rem;
		letter-spacing: -0.01em;
	}

	.brand-dot {
		width: 10px;
		height: 10px;
		border-radius: 3px;
		background: #ffbfea;
		border: 1.5px solid #2b0f54;
	}

	.brand-slash,
	.brand-sub {
		color: var(--sh-fg-muted);
		font-weight: 500;
	}

	.top-nav {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 3px;
		background: var(--sh-bg-muted);
		border-radius: 8px;
	}

	.nav-pill {
		display: inline-flex;
		align-items: center;
		border: 0;
		background: transparent;
		color: var(--sh-fg-muted);
		font-size: 0.82rem;
		font-weight: 500;
		padding: 5px 10px;
		border-radius: 6px;
		cursor: pointer;
	}

	.showcase a.nav-pill:hover {
		color: var(--sh-fg);
	}

	.showcase a.nav-pill.is-active,
	.nav-pill.is-active {
		background: var(--sh-bg);
		color: var(--sh-fg);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
	}

	.ghost-link {
		font-size: 0.82rem;
		color: var(--sh-fg-muted);
	}
	.showcase .ghost-link:hover {
		color: var(--sh-fg);
	}

	.shell-btn {
		border: 1px solid var(--sh-border);
		background: var(--sh-bg);
		color: var(--sh-fg);
		font-size: 0.8rem;
		font-weight: 500;
		padding: 6px 10px;
		border-radius: 7px;
		cursor: pointer;
	}

	.shell-btn:hover {
		background: var(--sh-bg-muted);
	}

	.workspace {
		max-width: 1320px;
		margin: 0 auto;
		display: grid;
		grid-template-columns: 240px minmax(0, 1fr);
		min-height: calc(100dvh - 56px);
	}

	.sidebar {
		border-right: 1px solid var(--sh-border);
		padding: 18px 14px;
		display: flex;
		flex-direction: column;
		gap: 14px;
		background: var(--sh-bg);
	}

	.sidebar-search input {
		width: 100%;
		height: 34px;
		padding: 0 10px;
		border: 1px solid var(--sh-border);
		border-radius: 7px;
		background: var(--sh-bg-subtle);
		color: var(--sh-fg);
		font-size: 0.84rem;
		outline: none;
	}

	.sidebar-search input:focus {
		border-color: var(--sh-fg-muted);
	}

	.sidebar-scroll {
		display: grid;
		gap: 18px;
	}

	.cat-title {
		margin: 0 0 6px;
		padding: 0 8px;
		font-size: 0.74rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--sh-fg-muted);
	}

	.cat-group ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 2px;
	}

	.side-item {
		display: block;
		width: 100%;
		text-align: left;
		border: 0;
		background: transparent;
		color: var(--sh-fg-muted);
		font-size: 0.875rem;
		padding: 6px 10px;
		border-radius: 6px;
		cursor: pointer;
	}

	.showcase a.side-item:hover,
	.side-item:hover {
		background: var(--sh-bg-muted);
		color: var(--sh-fg);
	}

	.showcase a.side-item.is-active,
	.side-item.is-active {
		background: var(--sh-bg-muted);
		color: var(--sh-fg);
		font-weight: 600;
	}

	.content {
		padding: 24px 32px 56px;
		display: grid;
		align-content: start;
		gap: 22px;
	}

	.stage-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 10px 14px;
		border: 1px solid var(--sh-border);
		border-radius: 10px;
		background: var(--sh-bg-subtle);
	}

	.palette-legend {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.swatch {
		width: 14px;
		height: 14px;
		border-radius: 4px;
		border: 1px solid rgba(0, 0, 0, 0.18);
	}

	.legend-text {
		font-size: 0.78rem;
		color: var(--sh-fg-muted);
		margin-left: 4px;
	}

	.stage-toggles {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.seg {
		display: inline-flex;
		flex-shrink: 0;
		padding: 2px;
		background: var(--sh-bg-muted);
		border-radius: 7px;
		border: 1px solid var(--sh-border);
	}

	.seg button,
	.grain-btn {
		border: 0;
		background: transparent;
		color: var(--sh-fg-muted);
		font-size: 0.78rem;
		font-weight: 500;
		line-height: 1.2;
		padding: 4px 9px;
		border-radius: 5px;
		cursor: pointer;
		white-space: nowrap;
		flex-shrink: 0;
	}

	.seg button.is-on {
		background: var(--sh-bg);
		color: var(--sh-fg);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
	}

	.grain-btn {
		border: 1px solid var(--sh-border);
		background: var(--sh-bg);
		padding: 5px 10px;
		border-radius: 7px;
	}

	.grain-btn.is-on {
		background: var(--sh-accent-bg);
		color: var(--sh-accent-fg);
		border-color: var(--sh-accent-bg);
	}

	.doc-head {
		display: grid;
		gap: 6px;
	}

	.crumb {
		font-size: 0.78rem;
		color: var(--sh-fg-muted);
	}

	.doc-head h1 {
		font-size: 1.75rem;
		letter-spacing: -0.025em;
		line-height: 1.2;
		margin: 0;
	}

	.doc-desc {
		margin: 0;
		font-size: 0.98rem;
		color: var(--sh-fg);
	}

	.doc-notes {
		margin: 0;
		font-size: 0.86rem;
		color: var(--sh-fg-muted);
	}

	.preview-card {
		border: 1px solid var(--sh-border);
		border-radius: 12px;
		background: var(--sh-bg);
	}

	.preview-tabs {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 14px;
		border-bottom: 1px solid var(--sh-border);
		border-radius: 12px 12px 0 0;
		background: var(--sh-bg-subtle);
	}

	.tab-list {
		display: flex;
		gap: 4px;
	}

	.tab-list button {
		border: 0;
		background: transparent;
		color: var(--sh-fg-muted);
		font-size: 0.84rem;
		font-weight: 500;
		padding: 5px 10px;
		border-radius: 6px;
		cursor: pointer;
	}

	.tab-list button.is-active {
		background: var(--sh-bg);
		color: var(--sh-fg);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.07);
	}

	.theme-chip {
		font-size: 0.76rem;
		color: var(--sh-fg-muted);
		font-family: ui-monospace, monospace;
	}

	.copy-btn {
		border: 1px solid var(--sh-border);
		background: var(--sh-bg);
		color: var(--sh-fg);
		font-size: 0.78rem;
		font-weight: 500;
		padding: 4px 10px;
		border-radius: 6px;
		cursor: pointer;
	}

	.preview-stage {
		position: relative;
		min-height: 280px;
		padding: 40px 24px 20px;
		border-radius: 0 0 12px 12px;
		background-color: var(--ui-bg);
		background-position: center 0;
		background-repeat: repeat;
		background-size: 480px 600px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 28px;
	}

	.stage-inner {
		width: min(440px, 100%);
		display: flex;
		justify-content: center;
	}

	.state-readout {
		font-family: ui-monospace, monospace;
		font-size: 0.78rem;
		padding: 4px 10px;
		border-radius: 9999px;
		border: 1px solid var(--ui-border-soft);
		background: var(--ui-surface);
		color: var(--ui-muted);
	}

	.state-readout code {
		color: var(--ui-ink);
		font-weight: 600;
	}

	.code-box {
		margin: 0;
		padding: 20px;
		border-radius: 0 0 12px 12px;
		background: var(--sh-code-bg);
		color: var(--sh-code-fg);
		font-family: ui-monospace, 'SFMono-Regular', Menlo, monospace;
		font-size: 0.84rem;
		line-height: 1.55;
		overflow-x: auto;
	}

	.props-panel {
		border: 1px solid var(--sh-border);
		border-radius: 12px;
		padding: 18px 20px;
		background: var(--sh-bg-subtle);
		display: grid;
		gap: 16px;
	}

	.props-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.props-head h2 {
		margin: 0;
		font-size: 1rem;
	}

	.reset-btn {
		border: 1px solid var(--sh-border);
		background: var(--sh-bg);
		color: var(--sh-fg-muted);
		font-size: 0.78rem;
		padding: 4px 10px;
		border-radius: 6px;
		cursor: pointer;
	}

	.reset-btn:hover {
		color: var(--sh-fg);
	}

	.props-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
		gap: 14px;
		align-items: end;
	}

	.props-grid > * {
		min-width: 0;
	}

	.ctrl {
		display: grid;
		gap: 5px;
		min-width: 0;
		font-size: 0.8rem;
		color: var(--sh-fg-muted);
	}

	.ctrl input:not([type='color']):not([type='range']):not([type='checkbox']),
	.ctrl select {
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		height: 34px;
		padding: 0 9px;
		border: 1px solid var(--sh-border);
		border-radius: 7px;
		background: var(--sh-bg);
		color: var(--sh-fg);
		font-size: 0.84rem;
		outline: none;
	}

	.ctrl input[type='range'] {
		width: 100%;
		min-width: 0;
		height: 34px;
		padding: 0;
	}

	.ctrl-check {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 34px;
		font-size: 0.84rem;
		color: var(--sh-fg);
		cursor: pointer;
	}

	.edge-sides {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.edge-side-btn {
		padding: 4px 10px;
		font-size: 0.78rem;
		border-radius: 7px;
		border: 1px solid var(--sh-border);
		background: var(--sh-bg);
		color: var(--sh-fg-muted);
		cursor: pointer;
		text-transform: capitalize;
	}

	.edge-side-btn.is-on {
		background: var(--sh-fg);
		color: var(--sh-bg);
		border-color: var(--sh-fg);
		font-weight: 600;
	}

	.color-row {
		display: flex;
		align-items: center;
		gap: 6px;
		width: 100%;
		min-width: 0;
	}

	.color-row input[type='color'] {
		width: 34px;
		height: 32px;
		padding: 2px;
		border: 1px solid var(--sh-border);
		border-radius: 6px;
		background: var(--sh-bg);
		cursor: pointer;
		flex: none;
	}

	.color-row input:not([type='color']) {
		flex: 1 1 0;
		width: 0;
		min-width: 0;
	}

	.color-clear {
		padding: 0 8px;
		height: 32px;
		border: 1px solid var(--sh-border);
		border-radius: 6px;
		background: var(--sh-bg);
		color: var(--sh-fg-muted);
		cursor: pointer;
		font-size: 0.78rem;
		white-space: nowrap;
		flex: none;
	}

	/* Palette Showcase Page */
	.palette-page {
		display: grid;
		gap: 20px;
	}

	.pal-sheet {
		display: grid;
		gap: 22px;
		padding: 28px 28px 30px;
		border-radius: 14px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		background: var(--ui-bg, #fff5ed);
		color: var(--ui-ink, #2b0f54);
		font-family: var(--ui-font, 'Pixellari', monospace);
	}

	.pal-sheet[data-ui-mode='light'] {
		--ui-bg: #fff5ed;
		--ui-surface: #ffffff;
		--ui-ink: #2b0f54;
		--ui-muted: #6b4718;
		--ui-border: #230b47;
		--ui-border-width: 2px;
	}

	.pal-sheet[data-ui-mode='dark'] {
		--ui-bg: #141414;
		--ui-surface: #1c1c1c;
		--ui-ink: #fff5ed;
		--ui-muted: #bfb0a0;
		--ui-border: #59544e;
		--ui-border-width: 3px;
	}

	.pal-sheet-head {
		display: grid;
		gap: 4px;
	}

	.pal-sheet-title {
		margin: 0;
		font-family: var(--ui-font-heading, 'Pirkkala', monospace);
		font-size: clamp(1.65rem, 3vw, 2.15rem);
		font-weight: var(--ui-heading-weight, normal);
		color: var(--ui-ink);
		line-height: 1.15;
	}

	.pal-sheet-sub {
		margin: 0;
		font-size: 0.98rem;
		color: var(--ui-muted);
	}

	.pal-swatches {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
		gap: 16px;
	}

	.pal-card {
		display: grid;
		gap: 10px;
		justify-items: start;
		text-align: left;
		padding: 0;
		border: 0;
		background: transparent;
		font-family: inherit;
		color: var(--ui-ink);
		cursor: pointer;
	}

	.pal-card:hover .pal-box {
		transform: translateY(-2px);
	}

	.pal-box {
		width: 100%;
		aspect-ratio: 3 / 3.6;
		border-radius: 10px;
		border: var(--ui-border-width, 2px) solid var(--ui-border, #230b47);
		transition: transform 0.12s ease;
	}

	.pal-labels {
		display: grid;
		gap: 2px;
		line-height: 1.25;
	}

	.pal-name {
		font-size: 0.98rem;
		font-weight: 600;
		color: var(--ui-ink);
	}

	.pal-hex {
		font-family: inherit;
		font-size: 0.9rem;
		color: var(--ui-ink);
		opacity: 0.88;
	}

	.font-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: 16px;
	}

	.font-card {
		display: grid;
		gap: 14px;
		padding: 18px;
		border-radius: 12px;
		border: var(--ui-border-width, 2px) solid var(--ui-border);
		background: var(--ui-surface);
		color: var(--ui-ink);
	}

	.font-card-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		padding-bottom: 10px;
		border-bottom: 1.5px dashed var(--ui-border-soft);
	}

	.font-card-title {
		margin: 0;
		font-size: 1.5rem;
		line-height: 1.1;
		font-weight: normal;
	}

	.font-card-role {
		margin: 3px 0 0;
		font-size: 0.85rem;
		color: var(--ui-muted);
	}

	.font-token {
		padding: 3px 8px;
		border-radius: 6px;
		border: 1.5px solid var(--ui-border);
		background: var(--ui-bg);
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.72rem;
		color: var(--ui-ink);
		white-space: nowrap;
	}

	.font-is-pirkkala {
		font-family: 'Pirkkala', monospace;
	}

	.font-is-pixellari {
		font-family: 'Pixellari', monospace;
	}

	.font-specimen {
		font-size: 2rem;
		line-height: 1.25;
		color: var(--ui-ink);
	}

	.font-scale {
		display: grid;
		gap: 8px;
		padding: 10px 12px;
		border-radius: 10px;
		background: var(--ui-bg);
		border: 1.5px solid var(--ui-border-soft);
	}

	.font-scale-row {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr);
		align-items: baseline;
		gap: 10px;
	}

	.font-px {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.72rem;
		color: var(--ui-muted);
	}

	.font-scale-text {
		line-height: 1.2;
		word-break: break-word;
	}

	.font-card-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		font-size: 0.76rem;
		color: var(--ui-muted);
	}

	.font-card-foot code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}

	.icons-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.icons-search {
		flex: 1 1 220px;
		max-width: 320px;
		height: 36px;
		padding: 0 12px;
		border-radius: 9px;
		border: var(--ui-border-width, 2px) solid var(--ui-border);
		background: var(--ui-surface);
		color: var(--ui-ink);
		font-family: inherit;
		font-size: 0.9rem;
		outline: none;
	}

	.icons-ctrls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
	}

	.icons-sizes {
		display: inline-flex;
		gap: 4px;
		padding: 3px;
		border-radius: 9px;
		border: 1.5px solid var(--ui-border-soft);
		background: var(--ui-surface);
	}

	.icons-size-btn {
		border: 0;
		background: transparent;
		color: var(--ui-muted);
		font-family: inherit;
		font-size: 0.78rem;
		padding: 4px 8px;
		border-radius: 6px;
		cursor: pointer;
	}

	.icons-size-btn.is-active {
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-weight: 600;
	}

	.icons-crisp {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.84rem;
		color: var(--ui-ink);
		cursor: pointer;
	}

	.icon-hero {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px;
		padding: 14px 16px;
		border-radius: 12px;
		border: var(--ui-border-width, 2px) solid var(--ui-border);
		background: var(--ui-surface);
		color: var(--ui-ink);
	}

	.icon-hero-meta {
		flex: 1 1 200px;
		display: grid;
		gap: 3px;
	}

	.icon-hero-meta code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.8rem;
		color: var(--ui-muted);
		word-break: break-all;
	}

	.icons-copy-btn {
		padding: 7px 12px;
		border-radius: 8px;
		border: var(--ui-border-width, 2px) solid var(--ui-border);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
		font-family: inherit;
		font-size: 0.82rem;
		font-weight: 600;
		cursor: pointer;
	}

	.icon-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
		gap: 8px;
	}

	.icon-tile {
		display: grid;
		justify-items: center;
		gap: 6px;
		padding: 10px 6px;
		border-radius: 10px;
		border: 1.5px solid var(--ui-border-soft);
		background: var(--ui-surface);
		color: var(--ui-ink);
		font-family: inherit;
		font-size: 0.72rem;
		cursor: pointer;
		transition:
			border-color 0.12s ease,
			background-color 0.12s ease,
			transform 0.12s ease;
	}

	.icon-tile:hover {
		border-color: var(--ui-border);
		transform: translateY(-1px);
	}

	.icon-tile.is-selected {
		border-color: var(--ui-border);
		background: var(--ui-accent, #ffbfea);
		color: var(--ui-accent-ink, #2b0f54);
	}

	.icon-tile-name {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* All Inputs Overview Grid */
	.all-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
		gap: 16px;
		padding: 20px;
		border-radius: 14px;
		border: 1px solid var(--sh-border);
		background-color: var(--ui-bg);
		background-position: center 0;
		background-repeat: repeat;
		background-size: 480px 600px;
	}

	.all-card {
		background: var(--ui-surface);
		border: 1.5px solid var(--ui-border-soft);
		border-radius: 12px;
		padding: 16px;
		display: grid;
		gap: 14px;
		align-content: start;
	}

	.all-card header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.all-card h3 {
		margin: 0;
		font-size: 0.92rem;
		color: var(--ui-ink);
	}

	.wobble-quota {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.78rem;
		font-family: ui-monospace, monospace;
		color: var(--sh-fg-muted);
		padding: 4px 10px;
		border: 1px solid var(--sh-border);
		border-radius: 7px;
		background: var(--sh-bg);
	}

	.quota-clear {
		border: 0;
		background: var(--sh-bg-muted);
		color: var(--sh-fg);
		font-size: 0.72rem;
		padding: 1px 6px;
		border-radius: 4px;
		cursor: pointer;
	}

	.card-actions {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.wobble-btn,
	.inspect-btn {
		border: 1px solid var(--ui-border-soft);
		background: var(--ui-surface-muted);
		color: var(--ui-ink);
		font-size: 0.75rem;
		font-weight: 600;
		padding: 3px 8px;
		border-radius: 6px;
		cursor: pointer;
	}

	.wobble-btn.is-interact {
		border-color: var(--ui-border);
		background: var(--ui-bg);
	}

	.wobble-btn.is-on {
		background: var(--ui-accent);
		color: var(--ui-accent-ink);
		border-color: var(--ui-selected-border, var(--ui-border));
	}

	.wobble-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.inspect-btn:hover {
		background: var(--ui-accent);
		color: var(--ui-accent-ink);
	}

	.all-demo {
		display: grid;
		gap: 10px;
	}

	.row-wrap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.demo-stack {
		display: grid;
		gap: 12px;
		width: 100%;
	}

	.sep-vert-row {
		display: inline-flex;
		align-items: center;
		gap: 12px;
		height: 32px;
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ui-ink);
	}

	.pop-copy {
		margin: 0 0 10px;
		font-size: 0.88rem;
		color: var(--ui-muted);
	}

	@media (max-width: 860px) {
		.workspace {
			grid-template-columns: 1fr;
		}
		.sidebar {
			border-right: 0;
			border-bottom: 1px solid var(--sh-border);
		}
		.sidebar-scroll {
			grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		}
		.content {
			padding: 18px 16px 40px;
		}
		.ghost-link {
			display: none;
		}
	}
</style>
