import { describe, expect, it } from 'vitest';
import { getFileLogoSvg } from '#lib/codeHighlight.ts';

describe('getFileLogoSvg', () => {
	it('resolves language SVG icons for code, markup, and config filenames', () => {
		expect(getFileLogoSvg('Sidebar.svelte')).toContain('md-lang-logo');
		expect(getFileLogoSvg('markdown.ts')).toContain('md-lang-logo');
		expect(getFileLogoSvg('Program.cs')).toContain('md-lang-logo');
		expect(getFileLogoSvg('types.d.ts')).toContain('md-lang-logo');
		expect(getFileLogoSvg('package.json')).toContain('md-lang-logo');
		expect(getFileLogoSvg('schema.prisma')).toContain('md-lang-logo');
		expect(getFileLogoSvg('Dockerfile')).toContain('md-lang-logo');
		expect(getFileLogoSvg('favicon.svg')).toContain('md-lang-logo');
	});

	it('returns null for unknown non-code files so TreeView falls back to pixel file icon', () => {
		expect(getFileLogoSvg('pixellari.ttf')).toBeNull();
		expect(getFileLogoSvg('README_WITHOUT_EXT')).toBeNull();
	});
});
