-- CreateEnum
CREATE TYPE "RsvpStatus" AS ENUM ('waiting', 'added');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('open', 'resolved');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('support', 'reviewer', 'fulfillment', 'admin', 'fraud', 'log', 'team');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('user', 'staff', 'bot', 'system');

-- CreateEnum
CREATE TYPE "ProjectKind" AS ENUM ('software', 'hardware');

-- CreateEnum
CREATE TYPE "ProjectTier" AS ENUM ('tier1', 'tier2', 'tier3', 'tier4');

-- CreateEnum
CREATE TYPE "ShipType" AS ENUM ('design', 'build');

-- CreateEnum
CREATE TYPE "ShipStatus" AS ENUM ('pending', 'approved', 'approved_with_hours_cut', 'sent_back', 'rejected');

-- CreateEnum
CREATE TYPE "ShopRegion" AS ENUM ('us', 'eu', 'uk', 'in', 'ca', 'au', 'row');

-- CreateEnum
CREATE TYPE "ShopOrderStatus" AS ENUM ('pending', 'fulfilled', 'cancelled', 'rejected');

-- CreateEnum
CREATE TYPE "RollsLedgerType" AS ENUM ('project_payout', 'shop_order', 'shop_refund', 'admin_adjustment', 'rollback');

-- CreateTable
CREATE TABLE "rsvps" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "status" "RsvpStatus" NOT NULL DEFAULT 'waiting',
    "slack_user_id" TEXT,
    "added_at" TIMESTAMP(3),
    "last_checked_at" TIMESTAMP(3),
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rsvps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" SERIAL NOT NULL,
    "slack_user_id" TEXT NOT NULL,
    "slack_display_name" TEXT NOT NULL,
    "slack_avatar_url" TEXT,
    "channel_id" TEXT NOT NULL,
    "thread_ts" TEXT NOT NULL,
    "public_response_ts" TEXT,
    "tickets_channel_id" TEXT NOT NULL,
    "tickets_message_ts" TEXT,
    "original_text" TEXT NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'open',
    "resolved_by_slack_id" TEXT,
    "resolved_by_name" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_members" (
    "slack_user_id" TEXT NOT NULL,
    "roles" "Role"[] DEFAULT ARRAY['support']::"Role"[],

    CONSTRAINT "team_members_pkey" PRIMARY KEY ("slack_user_id")
);

-- CreateTable
CREATE TABLE "slack_emojis" (
    "name" TEXT NOT NULL,
    "image_url" TEXT NOT NULL,
    "alias_of" TEXT,
    "expires_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "slack_emojis_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "hca_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "slack_id" TEXT,
    "slack_username" TEXT,
    "github_username" TEXT,
    "verification_status" TEXT,
    "ysws_eligible" BOOLEAN NOT NULL DEFAULT false,
    "hackatime_id" TEXT,
    "birthday" TIMESTAMP(3),
    "address_line_1" TEXT,
    "address_line_2" TEXT,
    "city" TEXT,
    "state_province" TEXT,
    "country" TEXT,
    "zip_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" SERIAL NOT NULL,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "project_id" INTEGER,
    "affected_user_id" INTEGER,
    "details" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "kind" "ProjectKind" NOT NULL,
    "tier" "ProjectTier",
    "cover_image_url" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "repo_url" TEXT,
    "demo_url" TEXT,
    "replaces_what" TEXT,
    "what_got_worse" TEXT,
    "got_worse_link" TEXT,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "internal_notes" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ships" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "ship_type" "ShipType",
    "status" "ShipStatus" NOT NULL DEFAULT 'pending',
    "demo_url" TEXT NOT NULL,
    "demo_type" TEXT,
    "screenshots" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "hackatime_projects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "used_ai" BOOLEAN NOT NULL DEFAULT false,
    "ai_usage_details" TEXT,
    "maker_notes" TEXT,
    "journal_link" TEXT,
    "bom_total" DECIMAL(10,2),
    "approved_hours" DECIMAL(8,2),
    "rolls_fulfilled" BOOLEAN NOT NULL DEFAULT false,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note_to_maker" TEXT,
    "technical_features" TEXT,
    "deflation_justification" TEXT,
    "alternate_tracking_justification" TEXT,
    "additional_justification" TEXT,
    "duplicate_check_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "duplicate_justification" TEXT,
    "age_override_justification" TEXT,
    "airtable_id" TEXT,
    "quick_checked_at" TIMESTAMP(3),
    "quick_checked_by_id" INTEGER,
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by_id" INTEGER,
    "claimed_hours" DECIMAL(8,2),
    "tier_at_review" "ProjectTier",
    "internal_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout" (
    "tier" "ProjectTier" NOT NULL,
    "rate" DECIMAL(6,2) NOT NULL,

    CONSTRAINT "payout_pkey" PRIMARY KEY ("tier")
);

-- CreateTable
CREATE TABLE "shop_items" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "image_url" TEXT NOT NULL,
    "kind" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop_item_prices" (
    "shop_item_id" INTEGER NOT NULL,
    "region" "ShopRegion" NOT NULL,
    "price_rolls" DECIMAL(10,2),

    CONSTRAINT "shop_item_prices_pkey" PRIMARY KEY ("shop_item_id","region")
);

-- CreateTable
CREATE TABLE "journals" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "journals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" SERIAL NOT NULL,
    "journal_id" INTEGER NOT NULL,
    "project_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "logged_at" TIMESTAMP(3) NOT NULL,
    "lapse_url" TEXT,
    "time_logged" DECIMAL(8,2) NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop_snapshots" (
    "id" SERIAL NOT NULL,
    "version" INTEGER NOT NULL,
    "region" "ShopRegion",
    "diff" JSONB NOT NULL,
    "updated_by" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop_orders" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "shop_item_id" INTEGER NOT NULL,
    "shop_snapshot_id" INTEGER NOT NULL,
    "region" "ShopRegion" NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "total_rolls" DECIMAL(10,2) NOT NULL,
    "status" "ShopOrderStatus" NOT NULL DEFAULT 'pending',
    "shipping_address" JSONB,
    "tracking_url" TEXT,
    "fulfillment_notes" TEXT,
    "internal_notes" TEXT,
    "decision_reason" TEXT,
    "handled_by_user_id" INTEGER,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roll_balances" (
    "user_id" INTEGER NOT NULL,
    "balance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "last_transaction_id" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roll_balances_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "rolls_ledger" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "type" "RollsLedgerType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "balance_after" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "reference_type" TEXT,
    "reference_id" TEXT,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rolls_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_claims" (
    "ship_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "claimed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_claims_pkey" PRIMARY KEY ("ship_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rsvps_email_key" ON "rsvps"("email");

-- CreateIndex
CREATE INDEX "rsvps_status_last_checked_at_idx" ON "rsvps"("status", "last_checked_at");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_thread_ts_key" ON "tickets"("thread_ts");

-- CreateIndex
CREATE INDEX "tickets_status_idx" ON "tickets"("status");

-- CreateIndex
CREATE INDEX "tickets_created_at_idx" ON "tickets"("created_at" DESC);

-- CreateIndex
CREATE INDEX "tickets_tickets_message_ts_idx" ON "tickets"("tickets_message_ts");

-- CreateIndex
CREATE INDEX "tickets_public_response_ts_idx" ON "tickets"("public_response_ts");

-- CreateIndex
CREATE INDEX "team_members_roles_idx" ON "team_members" USING GIN ("roles");

-- CreateIndex
CREATE INDEX "slack_emojis_alias_of_idx" ON "slack_emojis"("alias_of");

-- CreateIndex
CREATE INDEX "slack_emojis_expires_at_idx" ON "slack_emojis"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "users_hca_id_key" ON "users"("hca_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_slack_id_key" ON "users"("slack_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_hackatime_id_key" ON "users"("hackatime_id");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "audit_events_created_at_id_idx" ON "audit_events"("created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "audit_events_domain_created_at_idx" ON "audit_events"("domain", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_action_created_at_idx" ON "audit_events"("action", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_actor_type_actor_id_created_at_idx" ON "audit_events"("actor_type", "actor_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_target_type_target_id_created_at_idx" ON "audit_events"("target_type", "target_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_project_id_created_at_idx" ON "audit_events"("project_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_affected_user_id_created_at_idx" ON "audit_events"("affected_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "projects_user_id_idx" ON "projects"("user_id");

-- CreateIndex
CREATE INDEX "projects_kind_is_hidden_idx" ON "projects"("kind", "is_hidden");

-- CreateIndex
CREATE INDEX "projects_tier_idx" ON "projects"("tier");

-- CreateIndex
CREATE UNIQUE INDEX "ships_airtable_id_key" ON "ships"("airtable_id");

-- CreateIndex
CREATE INDEX "ships_project_id_created_at_idx" ON "ships"("project_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ships_status_created_at_idx" ON "ships"("status", "created_at");

-- CreateIndex
CREATE INDEX "ships_ship_type_status_idx" ON "ships"("ship_type", "status");

-- CreateIndex
CREATE INDEX "shop_items_is_active_idx" ON "shop_items"("is_active");

-- CreateIndex
CREATE INDEX "shop_item_prices_region_idx" ON "shop_item_prices"("region");

-- CreateIndex
CREATE UNIQUE INDEX "journals_project_id_key" ON "journals"("project_id");

-- CreateIndex
CREATE INDEX "journals_user_id_idx" ON "journals"("user_id");

-- CreateIndex
CREATE INDEX "journal_entries_journal_id_logged_at_idx" ON "journal_entries"("journal_id", "logged_at" DESC);

-- CreateIndex
CREATE INDEX "journal_entries_project_id_idx" ON "journal_entries"("project_id");

-- CreateIndex
CREATE INDEX "journal_entries_user_id_idx" ON "journal_entries"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "shop_snapshots_version_key" ON "shop_snapshots"("version");

-- CreateIndex
CREATE INDEX "shop_snapshots_region_idx" ON "shop_snapshots"("region");

-- CreateIndex
CREATE INDEX "shop_orders_user_id_requested_at_idx" ON "shop_orders"("user_id", "requested_at" DESC);

-- CreateIndex
CREATE INDEX "shop_orders_status_requested_at_idx" ON "shop_orders"("status", "requested_at");

-- CreateIndex
CREATE INDEX "shop_orders_shop_item_id_idx" ON "shop_orders"("shop_item_id");

-- CreateIndex
CREATE INDEX "shop_orders_shop_snapshot_id_idx" ON "shop_orders"("shop_snapshot_id");

-- CreateIndex
CREATE UNIQUE INDEX "roll_balances_last_transaction_id_key" ON "roll_balances"("last_transaction_id");

-- CreateIndex
CREATE INDEX "rolls_ledger_user_id_created_at_id_idx" ON "rolls_ledger"("user_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "rolls_ledger_type_created_at_idx" ON "rolls_ledger"("type", "created_at" DESC);

-- CreateIndex
CREATE INDEX "rolls_ledger_reference_type_reference_id_idx" ON "rolls_ledger"("reference_type", "reference_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "review_claims_user_id_idx" ON "review_claims"("user_id");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ships" ADD CONSTRAINT "ships_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ships" ADD CONSTRAINT "ships_quick_checked_by_id_fkey" FOREIGN KEY ("quick_checked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ships" ADD CONSTRAINT "ships_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_item_prices" ADD CONSTRAINT "shop_item_prices_shop_item_id_fkey" FOREIGN KEY ("shop_item_id") REFERENCES "shop_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journals" ADD CONSTRAINT "journals_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journals" ADD CONSTRAINT "journals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_shop_item_id_fkey" FOREIGN KEY ("shop_item_id") REFERENCES "shop_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_shop_snapshot_id_fkey" FOREIGN KEY ("shop_snapshot_id") REFERENCES "shop_snapshots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_handled_by_user_id_fkey" FOREIGN KEY ("handled_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roll_balances" ADD CONSTRAINT "roll_balances_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roll_balances" ADD CONSTRAINT "roll_balances_last_transaction_id_fkey" FOREIGN KEY ("last_transaction_id") REFERENCES "rolls_ledger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rolls_ledger" ADD CONSTRAINT "rolls_ledger_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_claims" ADD CONSTRAINT "review_claims_ship_id_fkey" FOREIGN KEY ("ship_id") REFERENCES "ships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_claims" ADD CONSTRAINT "review_claims_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
