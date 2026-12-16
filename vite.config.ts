import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-bun';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

const UI_DIR = path.resolve('src/lib/components/ui');
const UI_INDEX = path.join(UI_DIR, 'index.ts');

function parseUiBarrelExports(): Map<string, { target: string; imported: string }> {
	const map = new Map<string, { target: string; imported: string }>();
	const src = fs.readFileSync(UI_INDEX, 'utf8');
	const exportRe = /export\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g;
	for (const match of src.matchAll(exportRe)) {
		const specList = match[1];
		const relTarget = match[2];
		const absTarget = path.resolve(UI_DIR, relTarget);
		for (const rawSpec of specList.split(',')) {
			const spec = rawSpec.trim();
			if (!spec || spec.startsWith('type ')) continue;
			const asMatch = spec.match(/^(\w+)\s+as\s+(\w+)$/);
			const imported = asMatch ? asMatch[1] : spec;
			const exported = asMatch ? asMatch[2] : spec;
			map.set(exported, { target: absTarget, imported });
		}
	}
	return map;
}

/** Rewrites `#ui` / `ui/index.ts` named imports directly to individual modules so barrel imports tree-shake. */
function uiBarrelTreeshake(): Plugin {
	let exportMap: Map<string, { target: string; imported: string }> | null = null;
	const importRe = /import\s*\{([^}]+)\}\s*from\s*(['"])([^'"]+)\2\s*;?/g;

	return {
		name: 'ui-barrel-treeshake',
		buildStart() {
			exportMap = parseUiBarrelExports();
		},
		async transform(code, id) {
			if (id.includes('node_modules')) return null;
			if (!/\.(?:js|ts|mjs|svelte)$/.test(id)) return null;
			if (!code.includes('import') || !code.includes('{')) return null;

			const map = (exportMap ??= parseUiBarrelExports());
			const matches = Array.from(code.matchAll(importRe));
			if (matches.length === 0) return null;

			let out = '';
			let lastIndex = 0;
			let changed = false;

			for (const m of matches) {
				const fullMatch = m[0];
				if (/^import\s+type\b/.test(fullMatch)) continue;
				const specRaw = m[1];
				const source = m[3];
				const resolved = await this.resolve(source, id);
				if (!resolved || path.resolve(resolved.id.split('?')[0]) !== UI_INDEX) continue;

				const lines: string[] = [];
				let unknown = false;
				for (const item of specRaw.split(',')) {
					const trimmed = item.trim();
					if (!trimmed || trimmed.startsWith('type ')) continue;
					const asMatch = trimmed.match(/^(\w+)\s+as\s+(\w+)$/);
					const name = asMatch ? asMatch[1] : trimmed;
					const local = asMatch ? asMatch[2] : trimmed;
					const entry = map.get(name);
					if (!entry) {
						unknown = true;
						break;
					}
					if (entry.imported === 'default') {
						lines.push(`import ${local} from ${JSON.stringify(entry.target)};`);
					} else if (entry.imported === local) {
						lines.push(`import { ${entry.imported} } from ${JSON.stringify(entry.target)};`);
					} else {
						lines.push(
							`import { ${entry.imported} as ${local} } from ${JSON.stringify(entry.target)};`
						);
					}
				}
				if (unknown) continue;

				changed = true;
				const idx = m.index ?? 0;
				out += code.slice(lastIndex, idx) + lines.join('\n');
				lastIndex = idx + fullMatch.length;
			}

			if (!changed) return null;
			out += code.slice(lastIndex);
			return { code: out, map: null };
		}
	};
}

export default defineConfig({
	server: {
		// the preview deployment is served through this hostname, so the dev server must accept it
		allowedHosts: ['unenshittify.preview.httperry.hackclub.app']
	},
	plugins: [
		uiBarrelTreeshake(),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	]
});
