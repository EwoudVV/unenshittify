export type ComponentId =
	| 'button'
	| 'input'
	| 'textarea'
	| 'otp-input'
	| 'tag-input'
	| 'select'
	| 'combobox'
	| 'checkbox'
	| 'radio-group'
	| 'switch'
	| 'toggle-group'
	| 'slider'
	| 'date-input'
	| 'color-input'
	| 'file-input'
	| 'tabs'
	| 'card'
	| 'decision-box'
	| 'accordion'
	| 'separator'
	| 'dither-edge'
	| 'dialog'
	| 'drawer'
	| 'popover'
	| 'tooltip'
	| 'badge'
	| 'alert'
	| 'toast'
	| 'progress'
	| 'progress-ring';

export interface ComponentMeta {
	id: ComponentId;
	name: string;
	category:
		| 'Actions'
		| 'Text & Entry'
		| 'Selection'
		| 'Pickers & Range'
		| 'Navigation & Layout'
		| 'Overlays'
		| 'Feedback & Progress';
	description: string;
	notes: string;
}

export const COMPONENTS: ComponentMeta[] = [
	{
		id: 'button',
		name: 'Button',
		category: 'Actions',
		description: 'Tactile action trigger with semantic variants, sizes, and loading feedback.',
		notes: 'Supports primary, secondary, outline, ghost, and danger variants.'
	},
	{
		id: 'input',
		name: 'Input',
		category: 'Text & Entry',
		description:
			'Single-line text field supporting text, email, password reveal, search clear, and affixes.',
		notes: 'Includes label, hint, validation error, prefix/suffix slots, and clearable mode.'
	},
	{
		id: 'textarea',
		name: 'Textarea',
		category: 'Text & Entry',
		description: 'Multi-line text entry with optional auto-resize and live character counter.',
		notes: 'Grows smoothly with content when autoResize is enabled.'
	},
	{
		id: 'otp-input',
		name: 'OTP Input',
		category: 'Text & Entry',
		description: 'Segmented verification code cells with auto-advance, arrow nav, and paste.',
		notes: 'Supports 4 or 6 cells, numeric keypad hint, and optional masked characters.'
	},
	{
		id: 'tag-input',
		name: 'Tag Input',
		category: 'Text & Entry',
		description: 'Multi-value chip input where Enter or comma commits a removable pill.',
		notes: 'Supports Backspace deletion, duplicate prevention, and maxTags cap.'
	},
	{
		id: 'select',
		name: 'Select',
		category: 'Selection',
		description: 'Accessible combobox dropdown with torn toilet-paper sheet menu and keyboard nav.',
		notes: 'Handles ArrowUp/ArrowDown, Enter/Space, Escape, and outside click dismissal.'
	},
	{
		id: 'combobox',
		name: 'Combobox',
		category: 'Selection',
		description: 'Searchable single or multi-select dropdown with live filtering and removable chips.',
		notes: 'Pairs text query filtering with Select’s static torn paper sheet.'
	},
	{
		id: 'checkbox',
		name: 'Checkbox',
		category: 'Selection',
		description: 'Binary or tri-state selection control with checked, unchecked, and indeterminate.',
		notes: 'Syncs native input indeterminate property and pairs with optional description copy.'
	},
	{
		id: 'radio-group',
		name: 'Radio Group',
		category: 'Selection',
		description: 'Mutually exclusive choices rendered as classic radios or selectable cards.',
		notes: 'Supports vertical/horizontal layout, per-option descriptions, and card variant.'
	},
	{
		id: 'switch',
		name: 'Switch',
		category: 'Selection',
		description: 'Accessible role="switch" binary toggle with tap and click-and-drag thumb sliding.',
		notes: 'Available in sm, md, and lg track dimensions.'
	},
	{
		id: 'toggle-group',
		name: 'Toggle Group',
		category: 'Selection',
		description: 'Segmented control with sliding pill drag animation in single mode and multi-paint.',
		notes: 'Drag across or outside the tray smoothly; wobble animates the active inner pill.'
	},
	{
		id: 'slider',
		name: 'Slider',
		category: 'Pickers & Range',
		description: 'Range slider with filled progress track, live value badge, and min/max ticks.',
		notes: 'Configurable min, max, step, unit suffix, and tick labels.'
	},
	{
		id: 'date-input',
		name: 'Date & Time',
		category: 'Pickers & Range',
		description: 'Styled native date, time, and datetime-local picker with clear button.',
		notes: 'Preserves native mobile/desktop calendar ergonomics inside the template frame.'
	},
	{
		id: 'color-input',
		name: 'Color Input',
		category: 'Pickers & Range',
		description: 'Native color swatch picker paired with editable hex input and preset dots.',
		notes: 'Pre-seeded with the 5 mascot palette swatches by default.'
	},
	{
		id: 'file-input',
		name: 'File Input',
		category: 'Pickers & Range',
		description: 'Drag-and-drop file dropzone with click-to-browse and removable file chips.',
		notes: 'Displays file sizes and supports single or multiple file queues.'
	},
	{
		id: 'tabs',
		name: 'Tabs',
		category: 'Navigation & Layout',
		description: 'Sliding pill tablist with keyboard arrow navigation and integrated tab panel.',
		notes: 'Shares the smooth indicator glide animation and supports optional inner pill wobble.'
	},
	{
		id: 'card',
		name: 'Card',
		category: 'Navigation & Layout',
		description:
			'Editable paper card supporting default, muted, outline, accent, and custom color themes, multi-side torn edges, stacked layers, wobble, and paper texture.',
		notes: 'Mix and match torn sides, custom colors, paper grain, and layered backing sheets.'
	},
	{
		id: 'decision-box',
		name: 'Decision Box',
		category: 'Navigation & Layout',
		description:
			'Confirmation and prompt box built on Card with cancel/confirm footer actions and customizable paper styling.',
		notes: 'Supports primary or danger confirm actions, torn edges, paper texture, and wobble.'
	},
	{
		id: 'accordion',
		name: 'Accordion',
		category: 'Navigation & Layout',
		description: 'Collapsible paper sections that unroll smoothly in single or multi-open mode.',
		notes: 'Uses animated grid-row collapse with keyboard and aria-expanded semantics.'
	},
	{
		id: 'separator',
		name: 'Separator',
		category: 'Navigation & Layout',
		description: 'Crisp divider line with solid or perforated paper tear-strip variants and optional label.',
		notes: 'Works horizontally or vertically between sections.'
	},
	{
		id: 'dither-edge',
		name: 'Dither Edge',
		category: 'Navigation & Layout',
		description:
			'Standalone 3-tone Floyd-Steinberg pixel-art dither dissolve band for section transitions and card rims.',
		notes: 'Configurable side orientation, pixel cell size, row depth, custom colors, and paper texture.'
	},
	{
		id: 'dialog',
		name: 'Dialog',
		category: 'Overlays',
		description: 'Accessible modal overlay with backdrop blur, Escape dismissal, and optional torn sheet.',
		notes: 'Supports sm, md, lg widths and custom footer action buttons.'
	},
	{
		id: 'drawer',
		name: 'Drawer',
		category: 'Overlays',
		description: 'Slide-in sheet panel anchored to bottom, right, or left viewport edges.',
		notes: 'Includes bottom grab handle indicator, Escape handling, and backdrop click-out.'
	},
	{
		id: 'popover',
		name: 'Popover',
		category: 'Overlays',
		description: 'Click-triggered anchored floating card with placement/alignment and optional torn edge.',
		notes: 'Closes on Escape key or clicking outside the trigger/panel.'
	},
	{
		id: 'tooltip',
		name: 'Tooltip',
		category: 'Overlays',
		description: 'Lightweight hover and keyboard focus hint bubble positioned around a trigger.',
		notes: 'Supports top, bottom, left, and right placements with configurable hover delay.'
	},
	{
		id: 'badge',
		name: 'Badge',
		category: 'Feedback & Progress',
		description: 'Compact status pill with neutral, accent, outline, success, and danger tones.',
		notes: 'Optional leading status dot and interactive wobble.'
	},
	{
		id: 'alert',
		name: 'Alert',
		category: 'Feedback & Progress',
		description: 'Inline notification banner with semantic colors and optional dismiss button.',
		notes: 'Uses ARIA role="alert" for danger notices and role="status" otherwise.'
	},
	{
		id: 'toast',
		name: 'Toast',
		category: 'Feedback & Progress',
		description: 'Transient floating status card with auto-dismiss timer and corner placement.',
		notes: 'Set duration={0} for persistent sticky toasts.'
	},
	{
		id: 'progress',
		name: 'Progress Bar',
		category: 'Feedback & Progress',
		description:
			'Linear progress indicator supporting solid, segmented (splitted), striped, and indeterminate modes.',
		notes: 'Includes xs-to-xl thickness, tone presets, rounded/square corners, and autoIncrement loop.'
	},
	{
		id: 'progress-ring',
		name: 'Progress Ring',
		category: 'Feedback & Progress',
		description:
			'Circular SVG progress ring with continuous, segmented (splitted), and spinning modes.',
		notes: 'Configurable pixel size, stroke thickness, tone, round/butt caps, and autoIncrement.'
	}
];

export const CATEGORIES = [
	'Actions',
	'Text & Entry',
	'Selection',
	'Pickers & Range',
	'Navigation & Layout',
	'Overlays',
	'Feedback & Progress'
] as const;

export const SELECT_OPTIONS = [
	{ value: 'youtube', label: 'YouTube (ad-free)' },
	{ value: 'snapchat', label: 'Snapchat Memories' },
	{ value: 'printer', label: 'HP Ink Cartridges' },
	{ value: 'deprecated', label: 'Closed SaaS (disabled)', disabled: true }
];

export const COMBOBOX_OPTIONS = [
	{ value: 'svelte', label: 'Svelte 5' },
	{ value: 'typescript', label: 'TypeScript' },
	{ value: 'vite', label: 'Vite' },
	{ value: 'rust', label: 'Rust' },
	{ value: 'sqlite', label: 'SQLite' },
	{ value: 'locked', label: 'Proprietary SDK (disabled)', disabled: true }
];

export const RADIO_OPTIONS = [
	{ value: 'solo', label: 'Solo build', description: 'One maker, full control.' },
	{ value: 'hardware', label: 'Hardware + journal', description: 'Includes parts & BOM.' },
	{ value: 'locked', label: 'Locked tier', description: 'Unavailable option.', disabled: true }
];

export const TOGGLE_OPTIONS = [
	{ value: 'web', label: 'Web' },
	{ value: 'cli', label: 'CLI' },
	{ value: 'hw', label: 'Hardware' }
];

export const TAB_ITEMS = [
	{
		value: 'overview',
		label: 'Overview',
		content: 'Local-first templates designed around the mascot palette and crisp 2px/3px borders.'
	},
	{
		value: 'tokens',
		label: 'Tokens',
		content: 'Switch Light/Dark mode or Sans/Pixel typography live in the toolbar above.'
	},
	{
		value: 'motion',
		label: 'Motion',
		content: 'Supports tactile click/key wobble and sliding indicators without sluggish lag.'
	}
];

export const ACCORDION_ITEMS = [
	{
		value: 'palette',
		title: 'Why violet in dark mode?',
		content: 'Dark charcoal surfaces swap pastel pink (#ffbfea) for vibrant violet (#7655f2) with luminous lavender rims (#c2b2ff).'
	},
	{
		value: 'paper',
		title: 'How does the torn sheet work?',
		content: 'Select, Combobox, Card, Dialog, and Popover optionally draw a static torn toilet-paper silhouette via #lib/wobble.ts.'
	},
	{
		value: 'wobble',
		title: 'When should wobble be enabled?',
		content: 'Keep wobble off by default, use "interact" for press/key tactile feedback, and restrict continuous wobble to at most a couple focal elements.'
	}
];
