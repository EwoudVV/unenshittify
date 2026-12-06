import { describe, expect, it } from 'vitest';
import {
	ensureMarkdownCodeLangs,
	extractSlackEmojiNames,
	renderMarkdown
} from '../src/lib/markdown.ts';

describe('markdown + katex + slack emoji renderer', () => {
	it('extracts unique emoji names while ignoring code, math, URLs, and timestamps', () => {
		const md = [
			'Shipped :yay: and :Blobhaj: back-to-back :yay::parrot-hd: at 12:10:00.',
			'Link https://example.com:8080/a:b:c and inline `:ignored_inline:` code.',
			'Math $x + :math_ignored:$ and $$y = :display_ignored:$$.',
			'```ts\nconst x = ":fenced_ignored:";\n```'
		].join('\n\n');

		const names = extractSlackEmojiNames(md);
		expect(names).toEqual(['yay', 'blobhaj', 'parrot-hd']);
	});

	it('renders inline and display LaTeX without marked mangling underscores', () => {
		const md = [
			'Inline $a_b + c_d$ and \\(e^{i\\pi} + 1 = 0\\).',
			'',
			'$$\\sum_{i=1}^n i = \\frac{n(n+1)}{2}$$',
			'',
			'```math\n\\int_0^1 x^2 \\, dx\n```'
		].join('\n');

		const html = renderMarkdown(md);
		expect(html).toContain('class="md-math-inline"');
		expect(html).toContain('class="md-math-display"');
		expect(html).toContain('class="katex"');
		expect(html).not.toContain('<em>');
		expect(html).not.toContain('<p><div class="md-math-display">');
	});

	it('keeps currency values literal rather than parsing them as inline math', () => {
		const html = renderMarkdown('Two rolls cost $5 and $10 total.');
		expect(html).not.toContain('katex');
		expect(html).toContain('$5 and $10 total.');
	});

	it('renders custom Hack Club Slack emojis and ignores timestamps or unknown tags', () => {
		const html = renderMarkdown('LFG :yay::blobhaj: at 12:10:00 and :unknown_one:', {
			emojis: {
				'10': 'https://emoji.slack-edge.com/T0/10/10.png',
				yay: 'https://emoji.slack-edge.com/T0/yay/yay.gif',
				blobhaj: 'https://emoji.slack-edge.com/T0/blobhaj/blobhaj.png'
			}
		});

		expect(html).toContain(
			'<img class="md-emoji" src="https://emoji.slack-edge.com/T0/yay/yay.gif" alt=":yay:" title=":yay:"'
		);
		expect(html).toContain('src="https://emoji.slack-edge.com/T0/blobhaj/blobhaj.png"');
		expect(html).toContain('12:10:00');
		expect(html).not.toContain('10.png');
		expect(html).toContain(':unknown_one:');
	});

	it('escapes raw HTML by default and blocks javascript: links', () => {
		const inlineHtml = renderMarkdown(
			'Hello <script>alert(1)</script> [click](javascript:alert(1)) ![bad](data:text/html,hi)'
		);
		expect(inlineHtml).not.toContain('<script>');
		expect(inlineHtml).toContain('&lt;script&gt;');
		expect(inlineHtml).not.toContain('javascript:');
		expect(inlineHtml).toContain('click');
		expect(inlineHtml).not.toContain('<img');
		expect(inlineHtml).toContain('bad');
	});

	it('renders headings H1-H6, setext headings, horizontal rules, formatting, and blockquotes', () => {
		const md = [
			'# Title :yay:',
			'## Section $x_1$',
			'### Level 3',
			'#### Level 4',
			'##### Level 5',
			'###### Level 6',
			'',
			'---',
			'',
			'> Outer quote :yay:',
			'>',
			'> > Nested quote with **bold**, *italic*, ~~old~~, and `inline_code`'
		].join('\n');

		const html = renderMarkdown(md, {
			emojis: { yay: 'https://emoji.slack-edge.com/T0/yay/yay.gif' }
		});

		expect(html).toContain('<h1>Title <img class="md-emoji"');
		expect(html).toContain('<h2>Section <span class="md-math-inline">');
		expect(html).toContain('<h3>Level 3</h3>');
		expect(html).toContain('<h4>Level 4</h4>');
		expect(html).toContain('<h5>Level 5</h5>');
		expect(html).toContain('<h6>Level 6</h6>');
		expect(html).toContain('<hr>');
		expect(html).toContain('<blockquote>');
		expect(html).toContain('<strong>bold</strong>');
		expect(html).toContain('<em>italic</em>');
		expect(html).toContain('<del>old</del>');
		expect(html).toContain('<code>inline_code</code>');
	});

	it('renders nested unordered/ordered lists and GFM task checklists with emojis', () => {
		const md = [
			'3. Ordered start :yay:',
			'   - Nested bullet',
			'   - Second bullet',
			'4. Fourth item',
			'',
			'- [x] Done task :yay:',
			'- [ ] Pending task'
		].join('\n');

		const html = renderMarkdown(md, {
			emojis: { yay: 'https://emoji.slack-edge.com/T0/yay/yay.gif' }
		});

		expect(html).toContain('<ol start="3">');
		expect(html).toContain('<ul>');
		expect(html).toContain('<li>Ordered start <img class="md-emoji"');
		expect(html).toContain('type="checkbox"');
		expect(html).toContain('checked=""');
		expect(html).toContain('Done task <img class="md-emoji"');
	});

	it('renders aligned GFM tables containing inline LaTeX and custom Slack emojis', () => {
		const md = [
			'| Metric | Formula | Mood |',
			'| :--- | :---: | ---: |',
			'| Speed | $O(1)$ | :yay: |',
			'| Accuracy | $99.9\\%$ | `[safe]` |'
		].join('\n');

		const html = renderMarkdown(md, {
			emojis: { yay: 'https://emoji.slack-edge.com/T0/yay/yay.gif' }
		});

		expect(html).toContain('<table>');
		expect(html).toContain('<th align="left">Metric</th>');
		expect(html).toContain('<th align="center">Formula</th>');
		expect(html).toContain('<th align="right">Mood</th>');
		expect(html).toContain('class="md-math-inline"');
		expect(html).toContain('<td align="right"><img class="md-emoji"');
	});

	it('respects breaks, escaped colons, safe links with emojis, allowHtml, and emoji cache updates', () => {
		const md = 'Line 1\nLine 2 \\:yay: [ship :yay:](https://example.com/:yay:)';

		const uncached = renderMarkdown(md);
		expect(uncached).toContain('Line 1\nLine 2 :yay:');
		expect(uncached).toContain('<a href="https://example.com/:yay:">ship :yay:</a>');

		const withEmojisAndBreaks = renderMarkdown(md, {
			breaks: true,
			emojis: { yay: 'https://emoji.slack-edge.com/T0/yay/yay.gif' }
		});
		expect(withEmojisAndBreaks).toContain('Line 1<br>Line 2 :yay:');
		expect(withEmojisAndBreaks).not.toContain('Line 2 <img');
		expect(withEmojisAndBreaks).toContain(
			'<a href="https://example.com/:yay:">ship <img class="md-emoji"'
		);

		const allowed = renderMarkdown('<span class="custom-badge">ok</span>', { allowHtml: true });
		expect(allowed).toContain('<span class="custom-badge">ok</span>');
	});

	it('renders fenced code blocks instantly synchronously and upgrades to dual-theme Shiki VS Code colors once loaded', async () => {
		const md = [
			'```ts',
			'// Fast lookup',
			'export const rolls: number = 45;',
			'```',
			'',
			'```unknownlang',
			'raw text line',
			'```'
		].join('\n');

		const syncHtml = renderMarkdown(md);
		expect(syncHtml).toContain('<div class="md-code" data-lang="ts">');
		expect(syncHtml).toContain('viewBox="2 2 12 12"');
		expect(syncHtml).toContain('class="md-code-copy"');
		expect(syncHtml).toContain('export const rolls: number = 45;');

		const loadedTs = await ensureMarkdownCodeLangs(md);
		expect(loadedTs).toBe(true);
		const html = renderMarkdown(md);
		expect(html).toContain('light-plus');
		expect(html).toContain('dark-plus');
		expect(html).toContain('style="color:#008000;--shiki-dark:#6A9955"'); // comment
		expect(html).toContain('style="color:#AF00DB;--shiki-dark:#C586C0">export'); // control keyword
		expect(html).toContain('style="color:#0000FF;--shiki-dark:#569CD6"> const'); // decl keyword
		expect(html).toContain('style="color:#098658;--shiki-dark:#B5CEA8">45'); // number
		expect(html).toContain('<div class="md-code" data-lang="ts">');
		expect(html).toContain('class="md-lang-logo"');
		expect(html).toContain('viewBox="2 2 12 12"');
		expect(html).toContain('fill="#0288d1"'); // Material Icon Theme TypeScript vector path
		expect(html).not.toContain('<text');
		expect(html).toContain('class="md-code-copy"');
		expect(html).toContain('title="Copy code"');
		expect(html).not.toContain('md-code-copy-text');
		expect(html.indexOf('</pre>')).toBeLessThan(html.indexOf('class="md-code-foot"'));
		expect(html).toContain('raw text line');

		const csMd = '```cs\nConsole.WriteLine("hi");\n```';
		const csharpBefore = renderMarkdown(csMd);
		expect(csharpBefore).toContain('data-lang="cs"');
		expect(csharpBefore).toContain('class="md-lang-logo"');
		expect(csharpBefore).toContain('M30 14v-2h-2V8'); // Material Icon Theme C# vector path

		const loaded = await ensureMarkdownCodeLangs(csMd);
		expect(loaded).toBe(true);
		const csharpAfter = renderMarkdown(csMd);
		expect(csharpAfter).toContain('#A31515'); // C# string literal color in Light+
	});

	it('blocks HTML-entity and control-char obfuscated javascript/vbscript URLs', () => {
		const md = [
			'[a](javascript&#58;alert(1))',
			'[b](javascript&colon;alert(1))',
			'[c](&#x6a;avascript:alert(1))',
			'[d](java&#x09;script:alert(1))',
			'[e](vbscript&#58;msgbox(1))',
			'[ok](https://example.com/a&#58;b)'
		].join(' ');

		const html = renderMarkdown(md);
		expect(html).not.toContain('javascript:');
		expect(html).not.toContain('vbscript:');
		expect(html).not.toContain('alert(1)');
		expect(html).toContain('<p>a b c d e <a href="https://example.com/a:b">ok</a></p>');
	});

	it('strips base, meta refresh, and svg animate tags even when allowHtml is enabled on SSR', () => {
		const md = [
			'<base href="https://evil.example/">',
			'<meta http-equiv="refresh" content="0;url=https://evil.example">',
			'<svg><animate onbegin="alert(1)" attributeName="href" values="javascript:alert(1)" /></svg>',
			'<span class="custom-badge">ok</span>'
		].join('\n');

		const html = renderMarkdown(md, { allowHtml: true });
		expect(html).not.toContain('<base');
		expect(html).not.toContain('<meta');
		expect(html).not.toContain('<svg');
		expect(html).not.toContain('<animate');
		expect(html).not.toContain('alert(1)');
		expect(html).toContain('<span class="custom-badge">ok</span>');
	});

	it('does not crash or leak Object.prototype properties for :constructor: / :__proto__: emojis', () => {
		const md = ':constructor: :toString: :__proto__: :hasOwnProperty: :yay:';
		const html = renderMarkdown(md, {
			emojis: { yay: 'https://emoji.slack-edge.com/T0/yay/yay.gif' }
		});

		expect(html).toContain(':constructor:');
		expect(html).toContain(':toString:');
		expect(html).toContain('proto');
		expect(html).toContain(':hasOwnProperty:');
		expect(html).not.toContain('function Object');
		expect(html).toContain('<img class="md-emoji"');
	});

	it('clamps oversized and negative KaTeX rule/raisebox sizes to [-10em, 10em]', () => {
		const pos = renderMarkdown('$\\rule{9999em}{9999em}$');
		expect(pos).toContain('katex');
		expect(pos).toContain('width="10em" height="10em"');
		expect(pos).toContain('border-right-width:10em;border-top-width:10em');
		expect(pos).not.toContain('width:9999em');
		expect(pos).not.toContain('width="9999em"');

		const negRule = renderMarkdown('$\\rule[-9999em]{1em}{1em}$');
		expect(negRule).not.toContain('height:9999em');
		expect(negRule).not.toContain('vertical-align:-9999em');
		expect(negRule).not.toContain('bottom:-9999em');
		expect(negRule).toContain('vertical-align:-10em');

		const negRaise = renderMarkdown('$\\raisebox{-9999em}{hi}$');
		expect(negRaise).not.toContain('height:9999em');
		expect(negRaise).not.toContain('vertical-align:-9999em');
	});
});
