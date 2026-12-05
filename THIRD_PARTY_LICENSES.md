# Third-Party Icon Licenses & Attributions

The pixel icon registry (`src/lib/components/ui/pixelarticons.ts` and `src/lib/components/ui/builtin-icons.ts`) includes icons from the following open-source icon packs:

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
