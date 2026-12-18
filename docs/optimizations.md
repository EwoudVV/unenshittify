# Performance & Network Optimization Plan

Tracks optimizations to make inter-page transitions feel instantaneous while keeping data live and accurate across devices.

---

## 1. Instantaneous Cross-Device Sync & Shell Freshness
- **Problem:** `(app)/+layout.server.ts` sets `cache-control: private, no-store` and re-runs `loadWorkspaceShell()` (including `staffAccess()`, `rollBalance`, `project.count`, `ship.count`, and optional `fetchPublicSlackProfile()`) on navigations. Caching the balance with a TTL would show stale rolls on another device (e.g. phone vs desktop after a shop purchase).
- **Plan:**
  - **Never block on Slack in `loadWorkspaceShell()`:** Remove synchronous `fetchPublicSlackProfile()` from layout loads (backfill asynchronously or on login).
  - **Keep shell DB reads ultra-light & indexed:** Fetch only `(balance, projectCount, reviewCount)` in one fast query, and memoize `staffAccess` on `event.locals` per request so `hooks.server.ts`, `workspaceShell.ts`, and page loads don't query `team_members` multiple times.
  - **Real-time push invalidation (SSE) for cross-device freshness:** Emit lightweight per-user events (e.g. on `moveRolls`, `createProject`, `deleteProject`, `createShip`, `submitReview`) over a minimal Server-Sent Events (`/api/events`) stream so another open tab/phone immediately calls `invalidate('app:shell')` the instant a balance or project changes—giving **0-second staleness** without re-fetching on every click.

---

## 2. Data Streaming + `#ui/Skeleton.svelte` for Slow External APIs
- **Problem:** `load()` functions currently `await` external network calls before sending the page:
  - `fetchHackatimeProjects()` in `src/routes/(app)/projects/[id]/+page.server.ts` (even serialized *before* `Promise.all` DB queries).
  - `fetchRepoBomRows()` in `src/routes/(app)/projects/[id]/ship/+page.server.ts`.
  - `fetchPublicSlackProfile()` and `fetchThreadMessages()` in `src/routes/(app)/home/+page.server.ts`, `support/+page.server.ts`, and `support/tickets/+page.server.ts`.
- **Plan:**
  - Return slow external promises unawaited from `load()` (SvelteKit streaming).
  - Wrap those sections in `{#await ...}` with `#ui/Skeleton.svelte` (`<Skeleton loading={true} />` -> `<Skeleton loading={false}>`) so page transitions happen immediately and external data unmasks smoothly when ready.
  - Add short in-memory TTL caching (2–5 min) on `fetchHackatimeProjects()` per `hackatimeId`.

---

## 3. Image Pre-Compression, Progressive Quality & Persistent Palettes
- **Problem:** `getPrecomputedPalette()` (`src/lib/server/imagePalette.ts`) spawns `ffmpeg` subprocesses for uncached remote images during `/projects`, `/projects/[id]`, and `/shop` `load()` calls.
- **Plan:**
  - **Compute once on upload:** When a cover image or shop item image is uploaded (`src/lib/server/cdn.ts`), pre-compress/resize (e.g. WebP max `1600px` + small `400px` thumbnail) and extract `paletteBottom` / `paletteRight` once.
  - **Persist in PostgreSQL:** Store the precomputed palette and thumbnail URL on `Project` / `ShopItem` (or an `image_palettes` cache table) so `load()` never spawns `ffmpeg`.
  - **Progressive upgrade on client:** Paint immediately using the stored palette gradient / small thumbnail, then swap in the full-res image on load (`decoding="async"`, `loading="lazy"` below the fold).

---

## 4. Slimmer Database Queries ("Only Fetch Data Needed")
- **Problem:** Several loaders fetch full rows or unpaginated lists when only summaries are rendered:
  - `src/routes/(app)/projects/[id]/+page.server.ts` loads all `journalEntries` with full markdown `content` upfront.
  - `src/routes/(app)/support/tickets/+page.server.ts` loads up to 100 full tickets + mentions on every visit.
  - `src/hooks.server.ts` runs `validateSession()` (`session` + `user` `JOIN`) and `networkMetrics.ts` fires an `INSERT` into `network_events` on every single HTTP request.
- **Plan:**
  - Tighten `select` clauses to only the fields each UI actually renders.
  - Paginate journal entries (load latest ~10, lazy-load older entries on demand) and support tickets (e.g. 30 per page).
  - Deduplicate `staffAccess(user)` on `event.locals` per request (and cache `teamMember` roles in memory with invalidation on `/admin/team` edits).
  - Batch `network_events` writes (buffer in memory and flush via `createMany` every 5–10s instead of 1 `INSERT` per request).
  - Add a short-lived session cache (invalidated immediately on logout/ban/reauth) to avoid repeating the `session` + `user` `JOIN` on rapid `__data.json` navigations.

---

## 5. Client-Side Transition & Asset Polish
- **Avoid redundant `afterNavigate` DOM work:** `src/routes/+layout.svelte` calls `applyA11yPrefs(loadA11yPrefs())` on every navigation even though `app.html` and `onMount` already apply them; only re-apply when preferences actually change.
- **Reduce `Wobble` mount spike:** Defer or batch non-critical `ResizeObserver` SVG path calculations for below-the-fold cards during page transitions.
- **Font compression:** Convert `static/fonts/pixellari.ttf` (39 KB) and `static/fonts/pirkkala.ttf` (14 KB) to `.woff2`.
