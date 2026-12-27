-- Idempotent migration for Tier 4 pitches (#unenshittify-pitches) and pitch_reviewer role.
-- Run against an existing unenshittify PostgreSQL database before/instead of `prisma db push`.

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'pitch_reviewer';

DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PitchStatus') THEN
		CREATE TYPE "PitchStatus" AS ENUM ('pending', 'approved', 'rejected');
	END IF;
END $$;

DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ProjectKind') THEN
		CREATE TYPE "ProjectKind" AS ENUM ('software', 'hardware');
	END IF;
END $$;

CREATE TABLE IF NOT EXISTS pitches (
	id SERIAL PRIMARY KEY,
	slack_user_id TEXT NOT NULL,
	slack_display_name TEXT NOT NULL,
	slack_avatar_url TEXT NULL,
	channel_id TEXT NOT NULL,
	thread_ts TEXT NOT NULL UNIQUE,
	public_response_ts TEXT NULL,
	review_channel_id TEXT NULL,
	review_message_ts TEXT NULL,
	project_name TEXT NULL,
	kind "ProjectKind" NULL,
	replaces_what TEXT NULL,
	scope_summary TEXT NULL,
	estimate_and_plan TEXT NULL,
	extra_links TEXT NULL,
	original_text TEXT NOT NULL,
	status "PitchStatus" NOT NULL DEFAULT 'pending',
	rejection_reason TEXT NULL,
	decided_by_slack_id TEXT NULL,
	decided_by_name TEXT NULL,
	decided_at TIMESTAMPTZ NULL,
	project_id INTEGER NULL REFERENCES projects(id) ON DELETE SET NULL,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upgrade existing pitches tables created before the structured modal fields or project link were added.
ALTER TABLE pitches
	ADD COLUMN IF NOT EXISTS project_name TEXT NULL,
	ADD COLUMN IF NOT EXISTS kind "ProjectKind" NULL,
	ADD COLUMN IF NOT EXISTS replaces_what TEXT NULL,
	ADD COLUMN IF NOT EXISTS scope_summary TEXT NULL,
	ADD COLUMN IF NOT EXISTS estimate_and_plan TEXT NULL,
	ADD COLUMN IF NOT EXISTS extra_links TEXT NULL,
	ADD COLUMN IF NOT EXISTS project_id INTEGER NULL REFERENCES projects(id) ON DELETE SET NULL;

-- Allow multiple pitches over time for the same project (e.g. downgrade -> re-pitch upgrade).
ALTER TABLE pitches DROP CONSTRAINT IF EXISTS pitches_project_id_key;
DROP INDEX IF EXISTS pitches_project_id_key;
CREATE INDEX IF NOT EXISTS pitches_project_id_idx
	ON pitches (project_id);

CREATE INDEX IF NOT EXISTS pitches_status_created_at_id_idx
	ON pitches (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS pitches_slack_user_id_idx
	ON pitches (slack_user_id);
CREATE INDEX IF NOT EXISTS pitches_review_message_ts_idx
	ON pitches (review_message_ts);
CREATE INDEX IF NOT EXISTS pitches_public_response_ts_idx
	ON pitches (public_response_ts);
