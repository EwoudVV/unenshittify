<script lang="ts" module>
	import type { PixelIconDef } from './builtin-icons.ts';
	import type { PixelIconName } from './pixelarticons.ts';

	interface LoadedPack {
		PIXELART_ICONS: Readonly<Record<string, PixelIconDef>>;
		getIconViewBox: (name: PixelIconName) => string;
	}

	let packPromise: Promise<LoadedPack> | null = null;
	let loadedPack: LoadedPack | null = null;

	function loadPack(): Promise<LoadedPack> {
		if (!packPromise) {
			packPromise = import('./pixelarticons.ts').then((mod) => {
				loadedPack = {
					PIXELART_ICONS: mod.PIXELART_ICONS as Readonly<Record<string, PixelIconDef>>,
					getIconViewBox: mod.getIconViewBox
				};
				return loadedPack;
			});
		}
		return packPromise;
	}
</script>

<script lang="ts">
	import SvgIcon from './SvgIcon.svelte';
	import { BUILTIN_ICON_DEFS, ICON_INFO_BOX } from './builtin-icons.ts';

	interface Props {
		name: PixelIconName | PixelIconDef;
		size?: number | string;
		label?: string;
		crisp?: boolean;
		class?: string;
	}

	let { name, size = '1em', label, crisp = true, class: className = '' }: Props = $props();

	let revision = $state(0);

	const builtinDef = $derived.by((): PixelIconDef | undefined => {
		if (typeof name !== 'string') return name;
		return Object.hasOwn(BUILTIN_ICON_DEFS, name) ? BUILTIN_ICON_DEFS[name] : undefined;
	});

	$effect(() => {
		if (builtinDef !== undefined || typeof name !== 'string') return;
		if (loadedPack) return;
		let cancelled = false;
		void loadPack().then(() => {
			if (!cancelled) revision++;
		});
		return () => {
			cancelled = true;
		};
	});

	const resolved = $derived.by(() => {
		void revision;
		if (builtinDef !== undefined) {
			return { def: builtinDef, viewBox: '0 0 24 24' };
		}
		if (loadedPack && typeof name === 'string') {
			const hasIcon = Object.hasOwn(loadedPack.PIXELART_ICONS, name);
			return {
				def: hasIcon ? loadedPack.PIXELART_ICONS[name] : ICON_INFO_BOX,
				viewBox: hasIcon ? loadedPack.getIconViewBox(name as PixelIconName) : '0 0 24 24'
			};
		}
		return { def: ICON_INFO_BOX, viewBox: '0 0 24 24' };
	});
</script>

<SvgIcon def={resolved.def} viewBox={resolved.viewBox} {size} {label} {crisp} class={className} />
