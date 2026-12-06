# Database Setup & Schema Decisions

This document describes the PostgreSQL + Prisma database setup introduced on `database-setup`, extending the existing 4 tables (`rsvps`, `tickets`, `team_members`, `slack_emojis`).

> **Scope Notes:**
>
> - `team_members` (`TeamMember` & `Role`) is intentionally left **unchanged** on this branch because team linking and its UI are not wired up yet.
> - Review tables (`ships` and `review_claims`) have **not** been finalized yet and are excluded from this setup.

---

## Setup & Pushing to PostgreSQL

1. Generate the Prisma client and push the schema (`DATABASE_URL` required):

   ```sh
   bun x prisma generate
   bun x prisma db push
   ```

2. Apply the PostgreSQL immutability triggers so rows in `audit_events` and `rolls_ledger` cannot be updated or deleted:

   ```sh
   psql "$DATABASE_URL" -f prisma/audit-immutability.sql
   ```

_(In production, also revoke `UPDATE`, `DELETE`, and `TRUNCATE` on `audit_events` and `rolls_ledger` from the application database role so only `SELECT` and `INSERT` are allowed.)_

---

## Schema Reference (`prisma/schema.prisma`)

### Existing Tables Preserved Unchanged (4)

- `rsvps` (`Rsvp`) — pre-launch email waitlist & Slack invite sync
- `tickets` (`Ticket`) — Wipey Slack help-desk tickets
- `team_members` (`TeamMember`) — staff roles (**kept untouched**)
- `slack_emojis` (`SlackEmoji`) — cached workspace custom emojis & aliases

### 1. `users` (`User`)

Stores maker accounts authenticated via Hack Club Auth (`hcaId`), optional Hackatime linking, and shipping PII:

- **Identity & Auth:** `id`, `hcaId` (`unique`), `email` (`indexed`), `firstName`, `lastName`, `slackId` (`unique`), `slackUsername`, `githubUsername`, `verificationStatus`, `yswsEligible`
- **Hackatime:** `hackatimeId` (`unique`), `hackatimeAccessToken`, `hackatimeLinkedAt`
- **Shipping / Sensitive PII:** `birthday` _(restricted — **not** visible to `reviewer` or `fulfillment`)_, `addressLine1`, `addressLine2`, `city`, `stateProvince`, `country`, `zipCode`
- **Timestamps:** `createdAt`, `updatedAt`

### 2. `projects` (`Project`) & `payout` (`Payout`)

Each Design Review and Build Review is stored as its own `projects` row. After a `design` project is approved, the maker can start a `build` project linked back to it via `parentProjectId`.

- **`projects`:**
  - Hierarchy & ownership: `id`, `userId`, `projectType` (`design` | `build`), `parentProjectId` _(nullable self-FK)_
  - Core fields: `name`, `description`, `kind` (`software` | `hardware`), `tier` (`ProjectTier`: `tier1` | `tier2` | `tier3` | `tier4` | `build`, non-nullable; `build` is excluded from the public 1–4 tier list and defines payout for `build` projects), `coverImageUrl`, `journalId`, `status` (`draft` | `under_review` | `pending_changes` | `approved` | `approved_with_deflation` | `rejected`), `rollsFulfilled`, `version` _(starts at `1`; increments on return-for-changes)_, `hackatimeProjects` (`String[]`), `flags` (`String[]`), `demoUrl`
  - Optional / Staff fields: `repoUrl`, `replacesWhat`, `whatGotWorse`, `gotWorseLink`, `isHidden`, `internalNotes`, `deletedAt`, `createdAt`, `updatedAt`
  - _(Tier lock rule enforced in app/service logic: `tier` cannot be modified when `status` is `approved`, `approved_with_deflation`, `rejected`, or `under_review`.)_
- **`payout`:**
  - `tier` (`ProjectTier`, `@id`) & `rate` (`Decimal(6,2)` — rolls per hour)
  - Existing payouts snapshot awarded amounts in the ledger so rate updates only affect future approvals.

### 3. `journals` (`Journal`) & `journal_entries` (`JournalEntry`)

- **`journals`:** parent journal record (`id`, `projectId` unique, `userId`, timestamps) compatible with `projects.journalId`.
- **`journal_entries`:** one row per logged session (`id`, `journalId`, `projectId`, `userId`, `loggedAt`, `lapseUrl` nullable, `timeLogged`, `title`, `content`, timestamps).

### 4. `shop_items`, `shop_item_prices`, `shop_snapshots` & `shop_orders`

- **`shop_items`:** `id`, `name`, `description`, `imageUrl`, `kind` _(kept flexible as `String?` — enum TBD)_, `isActive`, timestamps.
- **`shop_item_prices`:** composite `(shopItemId, region)` across Forge's 7 regions (`ShopRegion`: `us`, `eu`, `uk`, `in`, `ca`, `au`, `row`) with nullable `priceRolls` (`null` = not shippable / unavailable in that region).
- **`shop_snapshots`:** catalog version history (`id`, `version` unique, nullable `region`, `diff` JSON containing item IDs and field diffs, `updatedBy`, `updatedAt`).
- **`shop_orders`:** `id`, `userId`, `shopItemId`, `shopSnapshotId`, `region`, `quantity`, `totalRolls`, `status` (`pending` | `fulfilled` | `cancelled` | `rejected`), `shippingAddress` _(snapshot, restricted to `fulfillment` / `admin`)_, `trackingUrl`, `fulfillmentNotes` _(maker-provided, nullable)_, `internalNotes` _(staff-only, nullable)_, `decisionReason`, `handledByUserId`, `requestedAt`, `updatedAt`.

### 5. `roll_balances` (`RollBalance`) & `rolls_ledger` (`RollsLedger`)

Bank-style separation of live spendable balance and immutable transaction history:

- **`roll_balances`:** `userId` (`@id`), `balance`, `lastTransactionId` _(nullable unique FK → `rolls_ledger.id`)_, `updatedAt`. Locked with `SELECT ... FOR UPDATE` during checkout/payouts so concurrent spends cannot double-spend.
- **`rolls_ledger`:** append-only statement rows (`id`, `userId`, `type` (`project_payout` | `shop_order` | `shop_refund` | `admin_adjustment` | `rollback`), signed `amount`, `balanceAfter`, `reason`, `referenceType`, `referenceId`, `actorType`, `actorId` non-null, `createdAt`).

### 6. `audit_events` (`AuditEvent`)

Append-only mutation log (database writes only — no reads) using sparse diffs in non-nullable `details`:

- **Fields:** `id`, `actorType` (`user` | `staff` | `bot` | `system`), `actorId` _(non-null — user ID, `"wipey"`, `"claim-sweeper"`, etc.)_, `domain`, `action` (`domain.verb`), `targetType`, `targetId`, `projectId` _(optional)_, `affectedUserId` _(optional)_, `details` _(`Json`, required)_, `createdAt`.
- **Indexes:** B-tree indexes on `(createdAt DESC, id DESC)`, `(domain, createdAt DESC)`, `(action, createdAt DESC)`, `(actorType, actorId, createdAt DESC)`, `(targetType, targetId, createdAt DESC)`, `(projectId, createdAt DESC)`, and `(affectedUserId, createdAt DESC)` so `/admin/log` and `/admin/projects/[id]` timelines avoid scanning `jsonb`.
- **Immutability:** Protected by `audit_events_no_update_delete` in [`prisma/audit-immutability.sql`](../prisma/audit-immutability.sql).
