# Third-Party Licenses & Attributions

The pixel icon registry (`src/lib/components/ui/pixelarticons.ts` and `src/lib/components/ui/builtin-icons.ts`), code language icons (`src/lib/codeLogos.ts`), Markdown/math/syntax pipeline (`src/lib/markdown.ts`, `src/lib/codeHighlight.ts`), sticker/emoji integrations, and bundled accessibility fonts (`static/fonts/`) include assets and libraries from the following open-source projects:

---

## 1. Pixelarticons — MIT License

- **Source:** https://github.com/halfmage/pixelarticons
- **Author:** Gerrit Halfmann

```text
MIT License

Copyright (c) 2019 Gerrit Halfmann

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. Memory Icons (`memory:*`) — Apache License 2.0

- **Source:** https://github.com/Pictogrammers/Memory (`@iconify-json/memory`)
- **Author:** Pictogrammers
- **License:** Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- **Changes Made:** Icons prefixed with `memory:` in `src/lib/components/ui/pixelarticons.ts` were modified from the original Iconify/SVG files by extracting `<path>` elements and converting them into standalone SVG `d` path (and optional opacity) strings on a `22x22` viewBox.

```text
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

---

## 3. Pixel Icon (`pixel:*`) — CC BY 4.0

- **Credit:** Pixel Icon library by **HackerNoon** (https://github.com/hackernoon/pixel-icon-library, packaged via `@iconify-json/pixel`)
- **License:** Creative Commons Attribution 4.0 International (CC BY 4.0) — https://creativecommons.org/licenses/by/4.0/
- **Changes Made:** Icons prefixed with `pixel:` in `src/lib/components/ui/pixelarticons.ts` were modified from the original Iconify/SVG files by extracting `<path>` elements and converting them into standalone SVG `d` path (and optional opacity) strings on a `24x24` viewBox.
- **Attribution Notice:** Icons prefixed with `pixel:` are derived from the HackerNoon Pixel Icon Library, used and modified as described above under CC BY 4.0 without endorsement by the licensor.

---

## 4. OpenDyslexic Font (`static/fonts/opendyslexic-*.woff2`) — SIL Open Font License 1.1

- **Creator / Copyright Holder:** **Abbie Gonzalez** (https://abbiecod.es | support@abbiecod.es)
- **Source:** https://github.com/antijingoist/opendyslexic (packaged via `@fontsource/opendyslexic@5.3.0`)
- **License:** SIL Open Font License, Version 1.1 (`OFL-1.1`, copy also bundled at `static/fonts/opendyslexic-OFL.txt`)

```text
Copyright (c) 2019-07-29, Abbie Gonzalez (https://abbiecod.es|support@abbiecod.es),
with Reserved Font Name OpenDyslexic.
Copyright (c) 12/2012 - 2019
This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

---

## 5. Material Icon Theme (`src/lib/codeLogos.ts`) — MIT License

- **Source:** https://github.com/material-extensions/vscode-material-icon-theme (packaged via https://icon-sets.iconify.design/material-icon-theme/ / `@iconify-json/material-icon-theme`)
- **Author / Maintainer:** Philipp Kief and Material Extensions contributors
- **Changes Made:** Selected language vector SVGs were extracted into `src/lib/codeLogos.ts`, with tight `viewBox="2 2 12 12"` crops on padded square icons (`typescript`, `typescript-def`, `javascript`) so rounded badge corners apply cleanly.

```text
The MIT License (MIT)

Copyright (c) Material Extensions / Philipp Kief

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 6. Shiki (`shiki`), Themes & Grammars (`@shikijs/themes`, `@shikijs/langs-precompiled`)

- **Core & Packaging:** https://github.com/shikijs/shiki (MIT License — Copyright (c) 2021 Pine Wu, Copyright (c) 2023 Anthony Fu)
- **Themes Used (`src/lib/codeHighlight.ts`):**
  - `light-plus` & `dark-plus` — `microsoft/vscode` (**MIT**)
- **Precompiled TextMate Grammars Loaded on Demand (`src/lib/codeHighlight.ts`, via `shikijs/textmate-grammars-themes`):**
  - **MIT (`microsoft/vscode`):** `bash` (`shellscript`), `bat`, `c`, `clojure`, `cpp`, `csharp`, `css`, `dart`, `diff`, `dockerfile` (`docker`), `fsharp`, `go`, `groovy`, `html`, `ini`, `java`, `javascript`, `json`, `jsonc`, `jsx`, `julia`, `latex`, `less`, `lua`, `makefile` (`make`), `markdown`, `perl`, `php`, `powershell`, `python`, `ruby`, `rust`, `scss`, `sql`, `tsx`, `typescript`, `xml`
  - **MIT (Upstream TextMate Grammars):** `astro` (`withastro/language-tools`), `cmake` (`twxs/vs.language.cmake`), `crystal` (`crystal-lang-tools/vscode-crystal-lang`), `dotenv` (`dotenvx/dotenv-vscode`), `elm` (`elm-tooling/elm-language-client-vscode`), `graphql` (`graphql/vscode-graphql`), `http` (`Huachao/vscode-restclient`), `mdx` (`wooorm/markdown-tm-language`), `nim` (`pragmagic/vscode-nim`), `nix` (`nix-community/vscode-nix-ide`), `proto` (`zxh0/vscode-proto3`), `r` (`posit-dev/positron`), `sass` (`TheRealSyler/vscode-sass-indented`), `scala` (`scala/vscode-scala-syntax`), `solidity` (`juanfranblanco/vscode-solidity`), `stylus` (`d4rkr00t/language-stylus`), `svelte` (`sveltejs/language-tools`), `swift` (`jtbandes/swift-tmlanguage`), `toml` (`textmate/toml.tmbundle`), `vue` (`vuejs/language-tools`), `wasm` (`wasmerio/vscode-wasm`), `yaml` (`textmate/yaml.tmbundle`), `zig` (`ziglang/vscode-zig`)
  - **Apache License 2.0:** `elixir` (`elixir-editors/elixir-tmbundle`), `erlang` (`erlang-ls/grammar`), `kotlin` (`fwcd/vscode-kotlin`), `ocaml` (`reasonml-editor/vscode-reasonml`), `prisma` (`prisma/language-tools`)
  - **BSD 3-Clause:** `haskell` (`octref/language-haskell`)
  - **MPL 2.0:** `hcl`, `terraform` (`hashicorp/syntax`)

```text
MIT License

Copyright (c) 2021 Pine Wu
Copyright (c) 2023 Anthony Fu <https://github.com/antfu>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 7. KaTeX (`katex`) — MIT License & KaTeX Fonts — SIL Open Font License 1.1

- **Source:** https://github.com/KaTeX/KaTeX & https://github.com/KaTeX/katex-fonts
- **Authors:** Khan Academy and contributors
- **Code & Stylesheets (`katex` JS/CSS):** MIT License (below)
- **Bundled Math Fonts (`node_modules/katex/dist/fonts/KaTeX_*.woff2`, `.woff`, `.ttf`):** **SIL Open Font License, Version 1.1 (`OFL-1.1`)** (derived from AMS / Computer Modern / MathJax fonts; full `OFL-1.1` terms appear in Section 4 above). Note that the font binaries are licensed under SIL OFL 1.1, **not** MIT.

```text
The MIT License (MIT)

Copyright (c) 2013-2020 Khan Academy and other contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 8. Marked (`marked`) — MIT License

- **Source:** https://github.com/markedjs/marked
- **Authors:** Christopher Jeffrey (https://github.com/chjj/) and MarkedJS contributors

```text
Copyright (c) 2018+, MarkedJS (https://github.com/markedjs/)
Copyright (c) 2011-2018, Christopher Jeffrey (https://github.com/chjj/)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 9. Isomorphic DOMPurify (`isomorphic-dompurify`), DOMPurify (`dompurify`) & jsdom (`jsdom`)

- **Isomorphic DOMPurify (`isomorphic-dompurify`):** https://github.com/kkomelin/isomorphic-dompurify — **MIT License** (Copyright (c) 2020 Konstantin Komelin)
- **DOMPurify (`dompurify`):** https://github.com/cure53/DOMPurify (Mario Heiderich, Cure53, and contributors) — Dual-licensed under the **Apache License, Version 2.0** (terms in Section 2 above) or the **Mozilla Public License, Version 2.0** (https://www.mozilla.org/en-US/MPL/2.0/).
- **jsdom (`jsdom`, SSR DOM used by `isomorphic-dompurify`):** https://github.com/jsdom/jsdom (Copyright (c) 2010 Elijah Insua and contributors) — **MIT License** (with included CSS Color 4 W3C Software and Document License 2023 notice and Unicode Character Database UCD Unicode License v3).

---

## 10. Hack Club Stickers & Cachet Workspace Emojis

- **Stickers:** Metadata & CDN references in `src/lib/components/ui/hackclub-stickers.ts` come from the official **Hack Club Stickers Catalog** (`https://stickers.hackclub.com/catalog` / `https://stickers.hackclub.com/api/stickers`), preserving each sticker's original `artist` and `event` credit.
- **Workspace Emojis (Cachet):** Custom workspace emojis synced into `slack_emojis` (`src/lib/server/emojis.ts`, `src/hooks.server.ts`, `scripts/sync-slack-emojis.ts`) are fetched from **Cachet** (`https://cachet.dunkirk.sh/emojis` — https://github.com/TaciturnAxolotl/cachet) and served from Hack Club's CDN (`emoji.slack-edge.com`).

---

## 11. Site Fonts (`static/fonts/pirkkala.ttf`, `static/fonts/pixellari.ttf`)

- **Pirkkala:** by Otto Ojala, https://ottoojala.itch.io/pirkkala. **CC0 1.0 Universal** (public domain)
- **Pixellari:** by Zacchary Dempsey-Plante, https://github.com/zedseven/Pixellari. **SIL Open Font License 1.1** (copy bundled at `static/fonts/pixellari-OFL.txt`)

---

## 12. Event Photos (`static/photos/outernet-*.webp`)

- **Credit:** photos from Outernet by Hack Club, from https://github.com/hackclub/hackathon-photos
- **License:** Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/
- **Changes Made:** cropped, resized to 1200x800 and converted to WebP

---

## 13. Example Project Screenshots (`static/examples/*.webp`)

Screenshots and product photos displayed on the landing page showcase come from each project's official repository or website. Trademarks and visual assets belong to their respective projects; they are shown strictly as open-source examples without implying endorsement.

- **`jellyfin.webp`** — **Jellyfin** (https://github.com/jellyfin/jellyfin, **GPL-2.0**)
- **`ublock.webp`** — **uBlock Origin** (https://github.com/gorhill/uBlock, **GPL-3.0**)
- **`localsend.webp`** — **LocalSend** (https://github.com/localsend/localsend, **Apache-2.0**)
- **`excalidraw.webp`** — **Excalidraw** (https://github.com/excalidraw/excalidraw, **MIT**)
- **`freetube.webp`** — **FreeTube** (https://github.com/FreeTubeApp/FreeTube, **AGPL-3.0**)
- **`ryd.webp`** — **Return YouTube Dislike** (https://github.com/Anarios/return-youtube-dislike, **GPL-3.0**)
- **`immich.webp`** — **Immich** (https://github.com/immich-app/immich, **AGPL-3.0**)
- **`ploopy.webp`** — **Ploopy Headphones** (`headphones.jpg` from https://github.com/ploopyco/headphones; hardware **CERN-OHL-S v2**, firmware **GPL-3.0**)
- **Changes Made:** resized and converted to WebP for web performance.
