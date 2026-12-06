-- Enforce append-only immutability on audit_events (and rolls_ledger).
-- Run after `prisma db push` against PostgreSQL.

CREATE OR REPLACE FUNCTION prevent_immutable_row_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	RAISE EXCEPTION '% is append-only and cannot be %d', TG_TABLE_NAME, lower(TG_OP);
END;
$$;

DROP TRIGGER IF EXISTS audit_events_no_update_delete ON audit_events;
CREATE TRIGGER audit_events_no_update_delete
	BEFORE UPDATE OR DELETE ON audit_events
	FOR EACH ROW
	EXECUTE FUNCTION prevent_immutable_row_change();

DROP TRIGGER IF EXISTS rolls_ledger_no_update_delete ON rolls_ledger;
CREATE TRIGGER rolls_ledger_no_update_delete
	BEFORE UPDATE OR DELETE ON rolls_ledger
	FOR EACH ROW
	EXECUTE FUNCTION prevent_immutable_row_change();
