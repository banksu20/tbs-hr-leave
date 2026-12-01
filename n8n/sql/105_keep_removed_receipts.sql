BEGIN;
CREATE TABLE IF NOT EXISTS tbs_trip_receipts_removed (LIKE tbs_trip_receipts INCLUDING DEFAULTS);
ALTER TABLE tbs_trip_receipts_removed ADD COLUMN IF NOT EXISTS removed_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS tbs_trip_receipts_removed_trip ON tbs_trip_receipts_removed(trip_id);
CREATE OR REPLACE FUNCTION tbs_keep_removed_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO tbs_trip_receipts_removed SELECT * FROM jsonb_populate_record(NULL::tbs_trip_receipts_removed,to_jsonb(OLD)||jsonb_build_object('removed_at',now()));
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS tbs_keep_removed_receipt ON tbs_trip_receipts;
CREATE TRIGGER tbs_keep_removed_receipt BEFORE DELETE ON tbs_trip_receipts FOR EACH ROW EXECUTE FUNCTION tbs_keep_removed_receipt();
COMMIT;
