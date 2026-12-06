import type { SidebarSection } from '#ui/Sidebar.svelte';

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
	| 'progress-ring'
	| 'number-stepper'
	| 'dropdown-menu'
	| 'breadcrumbs'
	| 'pagination'
	| 'command-palette'
	| 'table'
	| 'receipt'
	| 'timeline'
	| 'code-block'
	| 'markdown'
	| 'avatar'
	| 'sticker'
	| 'skeleton'
	| 'empty-state'
	| 'split-button'
	| 'rating'
	| 'tree-view'
	| 'sidebar';

export interface ComponentMeta {
	id: ComponentId;
	name: string;
	category:
		| 'Actions'
		| 'Text & Entry'
		| 'Selection'
		| 'Pickers & Range'
		| 'Navigation & Layout'
		| 'Data & Display'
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
		id: 'split-button',
		name: 'Split Button',
		category: 'Actions',
		description: 'Joined primary action button and dropdown menu trigger for secondary modes.',
		notes: 'Shares Button variants and torn dropdown sheets with keyboard navigation.'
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
		description:
			'Searchable single or multi-select dropdown with live filtering and removable chips.',
		notes: 'Pairs text query filtering with Select’s static torn paper sheet.'
	},
	{
		id: 'checkbox',
		name: 'Checkbox',
		category: 'Selection',
		description:
			'Binary or tri-state selection control with checked, unchecked, and indeterminate.',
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
		description:
			'Accessible role="switch" binary toggle with tap and click-and-drag thumb sliding.',
		notes: 'Available in sm, md, and lg track dimensions.'
	},
	{
		id: 'toggle-group',
		name: 'Toggle Group',
		category: 'Selection',
		description:
			'Segmented control with sliding pill drag animation in single mode and multi-paint.',
		notes: 'Drag across or outside the tray smoothly; wobble animates the active inner pill.'
	},
	{
		id: 'rating',
		name: 'Rating',
		category: 'Selection',
		description:
			'Interactive pixel-icon score bar supporting full steps, half steps, and keyboard nav.',
		notes: 'Choose star, heart, or sparkles icons with optional live numeric score badge.'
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
		description:
			'Crisp divider line with solid or perforated paper tear-strip variants and optional label.',
		notes: 'Works horizontally or vertically between sections.'
	},
	{
		id: 'dither-edge',
		name: 'Dither Edge',
		category: 'Navigation & Layout',
		description:
			'Standalone 3-tone Floyd-Steinberg pixel-art dither dissolve band for section transitions and card rims.',
		notes:
			'Configurable side orientation, pixel cell size, row depth, custom colors, and paper texture.'
	},
	{
		id: 'dialog',
		name: 'Dialog',
		category: 'Overlays',
		description:
			'Accessible modal overlay with backdrop blur, Escape dismissal, and optional torn sheet.',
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
		description:
			'Click-triggered anchored floating card with placement/alignment and optional torn edge.',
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
		notes:
			'Includes xs-to-xl thickness, tone presets, rounded/square corners, and autoIncrement loop.'
	},
	{
		id: 'progress-ring',
		name: 'Progress Ring',
		category: 'Feedback & Progress',
		description:
			'Circular SVG progress ring with continuous, segmented (splitted), and spinning modes.',
		notes: 'Configurable pixel size, stroke thickness, tone, round/butt caps, and autoIncrement.'
	},
	{
		id: 'number-stepper',
		name: 'Number Stepper',
		category: 'Pickers & Range',
		description: 'Tactile minus/plus counter with unit suffix, clamping, and direct input.',
		notes: 'Uses pixel plus/minus icons and supports interact/always wobble.'
	},
	{
		id: 'breadcrumbs',
		name: 'Breadcrumbs',
		category: 'Navigation & Layout',
		description: 'Hierarchical path trail with pixel chevron, arrow, or slash separators.',
		notes: 'Optional framed pill shell and leading pixel icons per crumb.'
	},
	{
		id: 'pagination',
		name: 'Pagination',
		category: 'Navigation & Layout',
		description:
			'Page switcher with sibling ellipsis collapsing, edge arrows, and wobble active button.',
		notes: 'Binds active page cleanly and disables boundary arrows automatically.'
	},
	{
		id: 'tree-view',
		name: 'Tree View',
		category: 'Navigation & Layout',
		description:
			'Collapsible recursive hierarchy with folder/file pixel icons, guide lines, and badges.',
		notes: 'Supports ArrowLeft/Right expand/collapse, Enter selection, and compact density.'
	},
	{
		id: 'sidebar',
		name: 'Sidebar',
		category: 'Navigation & Layout',
		description: 'Floating perforated toilet-paper sheet sidebar offset from the screen edge.',
		notes:
			'Features dashed perforated tear seams between nav squares, paper texture, and torn top/bottom edges.'
	},
	{
		id: 'table',
		name: 'Table',
		category: 'Data & Display',
		description:
			'Ledger table with dashed row dividers, sortable headers, paper texture, and torn edge.',
		notes: 'Ideal for tier tables, hardware BOMs, and payout breakdowns.'
	},
	{
		id: 'receipt',
		name: 'Receipt',
		category: 'Data & Display',
		description:
			'Perforated paper claim slip with torn top/bottom silhouette, notches, status stamps, and deflation lines.',
		notes:
			'Supports approved, returned for changes, and rejected stamps plus red-toned deflation line items.'
	},
	{
		id: 'timeline',
		name: 'Timeline',
		category: 'Data & Display',
		description: 'Vertical stepped milestone log with pixel icon nodes and status colors.',
		notes: 'Supports done, active, pending, and danger nodes plus compact density.'
	},
	{
		id: 'code-block',
		name: 'Code Block',
		category: 'Data & Display',
		description:
			'Framed code viewer with filename badge, optional line numbers, torn edge, and copy button.',
		notes: 'Swaps copy to check pixel icon when copied to clipboard.'
	},
	{
		id: 'markdown',
		name: 'Markdown',
		category: 'Data & Display',
		description:
			'Cached GFM Markdown + KaTeX LaTeX + Hack Club Slack custom emoji renderer backed by SQL lookup.',
		notes:
			'Lives in #lib/components/Markdown.svelte; powered by Marked, KaTeX, Shiki (Pine Wu & Anthony Fu), Material Icon Theme (Philipp Kief), and Hack Club Cachet (cachet.dunkirk.sh).'
	},
	{
		id: 'avatar',
		name: 'Avatar & Group',
		category: 'Data & Display',
		description:
			'Pixel-framed builder portraits with initials/icon fallback, status badges, and stacked groups.',
		notes: 'Supports square, rounded, and circle shapes plus overflow +N count.'
	},
	{
		id: 'sticker',
		name: 'Sticker',
		category: 'Data & Display',
		description:
			'Die-cut Hack Club catalog stickers with foil shimmer or tilted masking-tape paper callouts.',
		notes:
			'Bundles 294 stickers from stickers.hackclub.com/catalog alongside tape & paper badge mode.'
	},
	{
		id: 'dropdown-menu',
		name: 'Dropdown Menu',
		category: 'Overlays',
		description: 'Action flyout menu rendered on a static torn toilet-paper silhouette sheet.',
		notes: 'Handles ArrowUp/ArrowDown, Enter, Escape, shortcuts, dividers, and destructive items.'
	},
	{
		id: 'command-palette',
		name: 'Command Palette',
		category: 'Overlays',
		description: 'Keyboard-navigable quick launcher modal with grouped actions and live filtering.',
		notes: 'Supports optional Cmd/Ctrl+K shortcut, icons, and keyboard hint badges.'
	},
	{
		id: 'skeleton',
		name: 'Skeleton',
		category: 'Feedback & Progress',
		description:
			'Smooth warm-shimmer loading placeholders for text lines, rects, avatars, and cards.',
		notes: 'Staggered diagonal sheen sweep over soft rounded surfaces matching light & dark themes.'
	},
	{
		id: 'empty-state',
		name: 'Empty State',
		category: 'Feedback & Progress',
		description:
			'Centered placeholder card with pixel icon badge, heading, copy, and primary action.',
		notes: 'Supports dashed outline, torn bottom edge, and crumpled paper texture.'
	}
];

export const CATEGORIES = [
	'Actions',
	'Text & Entry',
	'Selection',
	'Pickers & Range',
	'Navigation & Layout',
	'Data & Display',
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
		content:
			'Dark charcoal surfaces swap pastel pink (#ffbfea) for vibrant violet (#7655f2) with luminous lavender rims (#c2b2ff).'
	},
	{
		value: 'paper',
		title: 'How does the torn sheet work?',
		content:
			'Select, Combobox, Card, Dialog, and Popover optionally draw a static torn toilet-paper silhouette via #lib/wobble.ts.'
	},
	{
		value: 'wobble',
		title: 'When should wobble be enabled?',
		content:
			'Keep wobble off by default, use "interact" for press/key tactile feedback, and restrict continuous wobble to at most a couple focal elements.'
	}
];

export const DROPDOWN_ITEMS = [
	{ id: 'copy', label: 'Copy project link', icon: 'copy' as const, shortcut: '⌘C' },
	{ id: 'logs', label: 'Open build journal', icon: 'calendar' as const, shortcut: '⌘J' },
	{ id: 'prefs', label: 'Preferences', icon: 'sliders' as const },
	{ id: 'sep-1', separator: true },
	{ id: 'delete', label: 'Archive draft', icon: 'trash' as const, danger: true }
];

export const BREADCRUMB_ITEMS = [
	{ id: 'home', label: 'Home', href: '#home', icon: 'home' as const },
	{ id: 'docs', label: 'Docs', href: '#docs' },
	{ id: 'tiers', label: 'Tier Payouts' }
];

export const COMMAND_ITEMS = [
	{
		id: 'new-log',
		label: 'New build journal entry',
		group: 'Journal',
		icon: 'plus' as const,
		shortcut: 'N'
	},
	{
		id: 'upload-bom',
		label: 'Upload BOM CSV',
		group: 'Hardware',
		icon: 'upload' as const,
		shortcut: 'U'
	},
	{
		id: 'view-receipt',
		label: 'Open latest roll slip',
		group: 'Rolls',
		icon: 'file' as const,
		shortcut: 'R'
	},
	{
		id: 'toggle-mode',
		label: 'Switch Light / Dark preview',
		group: 'Theme',
		icon: 'sun' as const,
		shortcut: 'T'
	},
	{ id: 'open-icons', label: 'Browse 2,265 pixel icons', group: 'Theme', icon: 'sparkles' as const }
];

export const TABLE_COLUMNS = [
	{ key: 'tier', label: 'Tier', sortable: true },
	{ key: 'scope', label: 'Scope' },
	{ key: 'rate', label: 'Rolls / hr', numeric: true, sortable: true }
];

export const TABLE_ROWS = [
	{ tier: 'Tier 1', scope: 'Small script / exporter', rate: 4.5 },
	{ tier: 'Tier 2', scope: 'Browser extension', rate: 5 },
	{ tier: 'Tier 3', scope: 'Client + backend', rate: 6.5 },
	{ tier: 'Tier 4', scope: 'Complete core / hardware', rate: 7.5 }
];

export const RECEIPT_ITEMS = [
	{ label: 'Design review (20h @ Tier 2)', value: '100 rolls', note: 'Approved' },
	{
		label: 'Hour deflation (-2h @ Tier 2)',
		value: '-10 rolls',
		note: 'AFK time cut',
		tone: 'deflation' as const
	},
	{ label: 'Hardware BOM allocation', value: '-70 rolls', note: 'HCB card' },
	{ label: 'Playtest bonus', value: '+15 rolls', tone: 'bonus' as const }
];

export const TIMELINE_ITEMS = [
	{
		id: 'pitch',
		title: 'Pitch approved in #unenshittify',
		description: 'Reviewer assigned Tier 3 and unlocked BOM parts budget.',
		date: 'Dec 02',
		status: 'done' as const
	},
	{
		id: 'build',
		title: 'Prototype firmware flashing',
		description: '2 work sessions logged with photos and serial capture.',
		date: 'Dec 04',
		status: 'active' as const
	},
	{
		id: 'ship',
		title: 'Final ship & roll payout',
		description: 'Publish repo, demo video, and claim remaining rolls.',
		date: 'Pending',
		status: 'pending' as const
	}
];

export const CODE_SAMPLE = `import Button from '#ui/Button.svelte';
import Receipt from '#ui/Receipt.svelte';
import Icon from '#ui/Icon.svelte';

export function ClaimCard() {
	return '45 rolls ready';
}`;

export const MARKDOWN_SAMPLE = `# Unenshittify Field Notes :yay:

Shipped the WebGL2 paper shader, \`<Markdown />\` renderer :uwu:, **bold**, *italic*, ~~legacy CSS~~, and [docs](/docs) at **12:10:00**!

## Headings, Lists & Math :partyparrot:

> Built fast on-device: currency stays literal (**$5 and $10**), while inline math $a_b + c_d = \\sqrt{x^2 + y^2}$ and \\(e^{i\\pi} + 1 = 0\\) render via KaTeX.

### Nested Bullet & Ordered Lists

1. First ordered step :sparkles:
   - Nested bullet item
   - Another nested bullet
2. Second ordered step

#### Task Checklist (H4)

- [x] Indexed SQL \`slack_emojis\` table :yay:
- [x] KaTeX math protection inside prose & tables
- [ ] Run \`bun run emojis:sync\` against Postgres

##### Table Benchmark (H5)

| Layer | Latency | Status |
| :--- | :---: | ---: |
| LRU memory hit | $O(1)$ | Instant :sparkles: |
| Indexed \`slack_emojis\` | $\\le 2\\text{ ms}$ | Ready :partyparrot: |

---

###### Display Formula & Code Fence (H6)

$$
\\sum_{i=1}^{n} \\text{rolls}_i = \\frac{n(n + 1)}{2}
$$

\`\`\`ts
// Code spans and fences ignore :not_an_emoji: and $a_b$
export const rolls = 45;
\`\`\``;

export const AVATAR_GROUP_ITEMS = [
	{ name: 'Ewoud', icon: 'sparkles' as const, status: 'online' as const },
	{ name: 'Perry', icon: 'heart' as const, status: 'online' as const },
	{ name: 'Wipey', icon: 'bell' as const, status: 'busy' as const },
	{ name: 'Rowan', icon: 'code' as const, status: 'offline' as const },
	{ name: 'Ada' },
	{ name: 'Linus' }
];

export const SPLIT_BUTTON_ITEMS = [
	{ id: 'save-draft', label: 'Save as draft', icon: 'bookmark' as const, shortcut: '⌘S' },
	{ id: 'notify-slack', label: 'Submit & notify #unenshittify', icon: 'send' as const },
	{ id: 'copy-link', label: 'Copy preview link', icon: 'copy' as const },
	{ id: 'sep-1', separator: true },
	{ id: 'discard', label: 'Discard pitch', icon: 'trash' as const, danger: true }
];

export const TREE_NODES = [
	{
		id: 'src',
		label: 'src',
		badge: '14',
		children: [
			{
				id: 'src/ui',
				label: 'components/ui',
				children: [
					{ id: 'Receipt.svelte', label: 'Receipt.svelte', badge: 'ui' },
					{ id: 'Sidebar.svelte', label: 'Sidebar.svelte', badge: 'ui' },
					{ id: 'Sticker.svelte', label: 'Sticker.svelte', badge: 'ui' }
				]
			},
			{
				id: 'src/lib',
				label: 'lib',
				children: [
					{ id: 'markdown.ts', label: 'markdown.ts' },
					{ id: 'schema.prisma', label: 'schema.prisma' }
				]
			},
			{
				id: 'src/routes',
				label: 'routes',
				children: [
					{ id: '+page.svelte', label: '+page.svelte' },
					{ id: '+layout.svelte', label: '+layout.svelte' },
					{ id: 'app.css', label: 'app.css' }
				]
			}
		]
	},
	{
		id: 'static',
		label: 'static',
		children: [
			{ id: 'favicon.svg', label: 'favicon.svg' },
			{ id: 'fonts', label: 'pixellari.ttf' }
		]
	},
	{ id: 'package.json', label: 'package.json', badge: 'v2' }
];

export const SIDEBAR_SECTIONS: SidebarSection[] = [
	{
		id: 'main',
		title: 'Workspace',
		items: [
			{ id: 'overview', label: 'Overview', icon: 'home' as const },
			{ id: 'pitches', label: 'Pitches', icon: 'sparkles' as const, badge: '4' },
			{
				id: 'ships',
				label: 'Shipped builds',
				mobileLabel: 'Ships',
				icon: 'zap' as const,
				badge: '12'
			}
		]
	},
	{
		id: 'rolls',
		title: 'ledger',
		items: [
			{ id: 'receipts', label: 'Receipts', icon: 'bookmark' as const },
			{
				id: 'alerts',
				label: 'Reviewer feed',
				mobileLabel: 'Feed',
				icon: 'bell' as const,
				badge: '2'
			}
		]
	},
	{
		id: 'system',
		title: 'System',
		mobile: false,
		items: [
			{ id: 'safety', label: 'Moderation', icon: 'shield' as const },
			{ id: 'archived', label: 'Archived', icon: 'trash' as const, disabled: true }
		]
	}
];
