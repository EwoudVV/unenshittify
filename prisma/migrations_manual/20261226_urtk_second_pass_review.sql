-- Idempotent migration for URTK 2nd-pass QA reviewer attribution and review logbook.
-- Run against an existing unenshittify PostgreSQL database before/instead of `prisma db push`.

DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ShipReviewStage') THEN
		CREATE TYPE "ShipReviewStage" AS ENUM ('first_pass', 'second_pass');
	END IF;
END $$;

DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_schema = 'public' AND table_name = 'ships' AND column_name = 'quick_checked_at'
	) AND NOT EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_schema = 'public' AND table_name = 'ships' AND column_name = 'second_pass_reviewed_at'
	) THEN
		ALTER TABLE ships RENAME COLUMN quick_checked_at TO second_pass_reviewed_at;
	END IF;

	IF EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_schema = 'public' AND table_name = 'ships' AND column_name = 'quick_checked_by_id'
	) AND NOT EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_schema = 'public' AND table_name = 'ships' AND column_name = 'second_pass_reviewed_by_id'
	) THEN
		ALTER TABLE ships RENAME COLUMN quick_checked_by_id TO second_pass_reviewed_by_id;
	END IF;
END $$;

ALTER TABLE ships
	ADD COLUMN IF NOT EXISTS second_pass_reviewed_at TIMESTAMPTZ NULL,
	ADD COLUMN IF NOT EXISTS second_pass_reviewed_by_id INTEGER NULL REFERENCES users(id),
	ADD COLUMN IF NOT EXISTS project_version INTEGER NOT NULL DEFAULT 1,
	ADD COLUMN IF NOT EXISTS review_stage "ShipReviewStage" NULL;

CREATE INDEX IF NOT EXISTS ships_second_pass_reviewed_at_idx ON ships (second_pass_reviewed_at);

CREATE TABLE IF NOT EXISTS ship_review_events (
	id SERIAL PRIMARY KEY,
	ship_id INTEGER NOT NULL REFERENCES ships(id) ON DELETE CASCADE,
	project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
	project_version INTEGER NOT NULL,
	stage "ShipReviewStage" NOT NULL,
	outcome "ShipStatus" NOT NULL,
	reviewer_id INTEGER NOT NULL REFERENCES users(id),
	logged_hours NUMERIC(8, 2) NULL,
	approved_hours NUMERIC(8, 2) NULL,
	note_to_maker TEXT NOT NULL DEFAULT '',
	justification TEXT NULL,
	deflation_justification TEXT NULL,
	technical_features TEXT NULL,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ship_review_events_project_id_created_at_id_idx
	ON ship_review_events (project_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS ship_review_events_ship_id_created_at_id_idx
	ON ship_review_events (ship_id, created_at DESC, id DESC);
