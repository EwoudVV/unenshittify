# Database Setup & Schema Decisions

This document describes the PostgreSQL + Prisma database setup introduced on `database-setup`, extending the existing 4 tables (`rsvps`, `tickets`, `team_members`, `slack_emojis`).

> **Scope Notes:**
>
> - `team_members` keeps its existing structure (`slack_user_id`, `roles`), with `fulfillment` added to `enum Role` for shop order handlers.
> - Review claim assignment tables (e.g. `review_claims`) are not included yet and remain deferred.

---

## Setup & Pushing to PostgreSQL

1. Generate the Prisma client and push the schema (`DATABASE_URL` required):

   ```sh
   bun x prisma generate
   bun x prisma db push
   ```

2. Apply the PostgreSQL immutability triggers so rows in `audit_events` and `rolls_ledger` cannot be updated or deleted:

   ```sh
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/audit-immutability.sql
   ```

   Both [`deploy/setup.sh`](../deploy/setup.sh) and the production update command in [`README.md`](../README.md) run this step automatically right after `prisma db push`.

_(In production, also revoke `UPDATE`, `DELETE`, and `TRUNCATE` on `audit_events` and `rolls_ledger` from the application database role so only `SELECT` and `INSERT` are allowed.)_

---

## Schema Reference (`prisma/schema.prisma`)

### Existing Tables Preserved (4)

- `rsvps` (`Rsvp`) — pre-launch email waitlist & Slack invite sync
- `tickets` (`Ticket`) — Wipey Slack help-desk tickets
- `team_members` (`TeamMember`) — staff roles (`Role`: `support` | `reviewer` | `fulfillment` | `admin`)
- `slack_emojis` (`SlackEmoji`) — cached workspace custom emojis & aliases

### 1. `users` (`User`)

Stores maker accounts authenticated via Hack Club Auth (`hcaId`) and shipping PII:

- **Identity & Auth:** `id`, `hcaId` (`unique`), `email` (`indexed`), `firstName`, `lastName`, `slackId` (`unique`), `slackUsername`, `githubUsername`, `verificationStatus`, `yswsEligible`, `hackatimeId` (`unique`, nullable — only the id, which the Unified hours justification needs; no Hackatime tokens are stored)
- **Shipping / Sensitive PII** _(only `fulfillment` and `admin` can see these, not `reviewer`)_: `birthday`, `addressLine1`, `addressLine2`, `city`, `stateProvince`, `country`, `zipCode`
- **Timestamps:** `createdAt`, `updatedAt`

### 2. `projects` (`Project`), `ships` (`Ship`) & `payout` (`Payout`)

Each project has a single `projects` row (`software` or `hardware`). Every submission for review—hardware design reviews, final builds, resubmissions after "send back", or software releases—is recorded as a new row in `ships`.

- **`projects`:**
  - Identity & ownership: `id`, `userId`
  - Core metadata: `name`, `description`, `kind` (`ProjectKind`: `software` | `hardware`), `tier` (`ProjectTier?`: `tier1` | `tier2` | `tier3` | `tier4`, nullable until picked by the reviewer when shipped; no separate `build` tier), `coverImageUrl` _(nullable)_, `version` _(starts at `1`)_, `repoUrl`, `hackatimeProject` _(nullable, the hackatime project software hours are read from; software needs one to ship)_, `trackedSeconds` _(seconds tracked in it, refreshed in the background when the projects page opens, at most every 10 minutes)_, `trackedAt` _(when it was last refreshed)_, `replacesWhat`, `whatGotWorse`, `gotWorseLink`, `isHidden`, `internalNotes`, `deletedAt`, `createdAt`, `updatedAt`
- **`ships`:**
  - Links to project: `id`, `projectId`
  - Stage & status: `shipType` (`ShipType?`: `design` | `build` for hardware ships, `null` for software projects), `status` (`ShipStatus`: `pending` | `approved` | `approved_with_hours_cut` | `sent_back` | `rejected`)
  - Submission & media: `demoUrl`, `screenshots` (`String[]` — static showcase images or hardware photos/renders uploaded on ship; no GIFs/videos), `hackatimeProjects` (`String[]`), `usedAi` (`Boolean`), `aiUsageDetails`, `makerNotes`
  - Hardware fields: `journalLink`, `bomTotal` (`Decimal(10,2)`)
  - Review, HQ Unified justifications & sync: `approvedHours` (`Decimal(8,2)`), `rollsFulfilled` (`Boolean`), `flags` (`String[]`), `noteToMaker`, `technicalFeatures`, `deflationJustification`, `alternateTrackingJustification`, `additionalJustification`, `duplicateCheckConfirmed` (`Boolean`), `duplicateJustification`, `ageOverrideJustification`, `airtableId` (`unique`), `createdAt`, `updatedAt`
- **`payout`:**
  - `tier` (`ProjectTier`: `tier1`–`tier4`, `@id`) & `rate` (`Decimal(6,2)` — rolls per hour)
  - Existing payouts snapshot awarded amounts in the ledger so rate updates only affect future approvals.

### 3. `journals` (`Journal`) & `journal_entries` (`JournalEntry`)

- **`journals`:** parent journal record (`id`, `projectId` unique, `userId`, timestamps).
- **`journal_entries`:** one row per logged session (`id`, `journalId`, `projectId`, `userId`, `loggedAt`, `lapseUrl` nullable, `timeLogged`, `title`, `content`, timestamps).

### 4. `shop_items`, `shop_item_prices`, `shop_snapshots` & `shop_orders`

- **`shop_items`:** `id`, `name`, `description`, `imageUrl`, `kind` _(kept flexible as `String?` — enum TBD)_, `isActive`, timestamps.
- **`shop_item_prices`:** composite `(shopItemId, region)` across Forge's 7 regions (`ShopRegion`: `us`, `eu`, `uk`, `in`, `ca`, `au`, `row`) with nullable `priceRolls` (`null` = not shippable / unavailable in that region).
- **`shop_snapshots`:** catalog version history (`id`, `version` unique, nullable `region`, `diff` JSON containing item IDs and field diffs, `updatedBy`, `updatedAt`).
- **`shop_orders`:** `id`, `userId`, `shopItemId`, `shopSnapshotId`, `region`, `quantity`, `totalRolls`, `status` (`pending` | `fulfilled` | `cancelled` | `rejected`), `shippingAddress` _(snapshot, restricted to `fulfillment` / `admin`)_, `trackingUrl`, `fulfillmentNotes` _(maker-provided, nullable)_, `internalNotes` _(staff-only, nullable)_, `decisionReason`, `handledByUserId`, `requestedAt`, `updatedAt`.

### 5. `roll_balances` (`RollBalance`) & `rolls_ledger` (`RollsLedger`)

Separates live spendable balance from append-only ledger transaction history:

- **`roll_balances`:** `userId` (`@id`), `balance`, `lastTransactionId` _(nullable unique FK → `rolls_ledger.id`)_, `updatedAt`. Locked with `SELECT ... FOR UPDATE` during checkout/payouts so concurrent spends cannot double-spend.
- **`rolls_ledger`:** append-only statement rows (`id`, `userId`, `type` (`project_payout` | `shop_order` | `shop_refund` | `admin_adjustment` | `rollback`), signed `amount`, `balanceAfter`, `reason`, `referenceType`, `referenceId`, `actorType`, `actorId` non-null, `createdAt`).

### 6. `audit_events` (`AuditEvent`)

Append-only mutation log (database writes only — no reads) using sparse diffs in non-nullable `details`:

- **Fields:** `id`, `actorType` (`user` | `staff` | `bot` | `system`), `actorId` _(non-null — user ID, `"wipey"`, `"claim-sweeper"`, etc.)_, `domain`, `action` (`domain.verb`), `targetType`, `targetId`, `projectId` _(optional)_, `affectedUserId` _(optional)_, `details` _(`Json`, required)_, `createdAt`.
- **Indexes:** B-tree indexes on `(createdAt DESC, id DESC)`, `(domain, createdAt DESC)`, `(action, createdAt DESC)`, `(actorType, actorId, createdAt DESC)`, `(targetType, targetId, createdAt DESC)`, `(projectId, createdAt DESC)`, and `(affectedUserId, createdAt DESC)` so `/admin/log` and `/admin/projects/[id]` timelines avoid scanning `jsonb`.
- **Immutability:** Protected by `audit_events_no_update_delete` in [`prisma/audit-immutability.sql`](../prisma/audit-immutability.sql).
